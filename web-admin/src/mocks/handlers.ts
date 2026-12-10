import { delay, http, HttpResponse } from 'msw'
import type { CommCommand, Role } from '../api/types.ts'
import {
  audit,
  dashboard,
  db,
  DEMO_ACCOUNTS,
  findLocker,
  HOURLY_RATE,
  lockerView,
  MOCK_BROKER,
  MOCK_SUBSCRIPTIONS,
  QUOTE_MIN_MINUTES,
  recordCommand,
  recordDoor,
  rentalFee,
  stationTraffic,
  stationView,
  tickHeartbeats,
} from './data.ts'

const SESSION_KEY = 'smartlocker-mock-session'
const MIN = 60_000

function sessionUser(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

function roleOf(username: string): Role {
  return DEMO_ACCOUNTS[username]?.role ?? db.users.find((u) => u.username === username)?.role ?? 'USER'
}

const unauthorized = () => HttpResponse.json({ message: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.' }, { status: 401 })
const forbidden = () => HttpResponse.json({ message: 'Tài khoản của bạn không có quyền làm thao tác này.' }, { status: 403 })
const notFound = (what: string) => HttpResponse.json({ message: `Không tìm thấy ${what}.` }, { status: 404 })
const conflict = (message: string) => HttpResponse.json({ message }, { status: 409 })

/** Trả về username nếu có quyền, hoặc Response lỗi */
function authorize(roles?: Role[]): string | Response {
  const user = sessionUser()
  if (!user) return unauthorized()
  if (roles && !roles.includes(roleOf(user))) return forbidden()
  return user
}

const cmdId = () => crypto.randomUUID()

export const handlers = [
  http.get('/api/auth/csrf', () => HttpResponse.json({ headerName: 'X-XSRF-TOKEN' })),

  http.post('/api/auth/login', async ({ request }) => {
    await delay(250)
    const { username, password } = (await request.json()) as { username?: string; password?: string }
    const account = username ? DEMO_ACCOUNTS[username] : undefined
    if (!account || account.password !== password) {
      audit(username ?? '?', 'LOGIN', username ?? '?', 'DENIED', { reason: 'Sai thông tin đăng nhập' })
      return HttpResponse.json({ message: 'Tên đăng nhập hoặc mật khẩu không đúng.' }, { status: 401 })
    }
    if (db.users.find((u) => u.username === username)?.status === 'LOCKED') {
      return HttpResponse.json({ message: 'Tài khoản đã bị khóa. Liên hệ quản trị viên.' }, { status: 401 })
    }
    sessionStorage.setItem(SESSION_KEY, username!)
    audit(username!, 'LOGIN', username!, 'OK')
    return HttpResponse.json({ username, role: account.role })
  }),

  http.post('/api/auth/logout', () => {
    sessionStorage.removeItem(SESSION_KEY)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get('/api/auth/me', () => {
    const user = sessionUser()
    if (!user) return unauthorized()
    return HttpResponse.json({ username: user, role: roleOf(user) })
  }),

  http.get('/api/staff/dashboard', () => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    return HttpResponse.json(dashboard())
  }),

  http.get('/api/stations', () => {
    const auth = authorize()
    if (typeof auth !== 'string') return auth
    return HttpResponse.json(db.stations.map(stationView))
  }),

  http.get('/api/stations/:id/lockers', ({ params }) => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    const lockers = db.lockers.filter((l) => l.stationId === params.id)
    if (lockers.length === 0) return notFound('cụm tủ')
    return HttpResponse.json(lockers.map((l) => lockerView(l)))
  }),

  http.get('/api/staff/rentals', () => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    const rows = db.rentals
      .map(({ qrToken: _qrToken, ...r }) => ({
        ...r,
        paymentStatus: db.payments.find((p) => p.code === r.transferCode)?.status ?? 'PENDING',
      }))
      .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())
    return HttpResponse.json(rows)
  }),

  http.post('/api/staff/stations/:id/lockers/:no/emergency-open', async ({ params, request }) => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    const locker = findLocker(String(params.id), String(params.no))
    if (!locker) return notFound('ngăn tủ')
    const { reason } = (await request.json()) as { reason?: string }
    if (!reason || reason.trim().length < 8) {
      return HttpResponse.json({ message: 'Nhập lý do mở khẩn cấp (ít nhất 8 ký tự).' }, { status: 400 })
    }
    const id = recordCommand(locker.stationId, 'OPEN', locker.no, 'EMERGENCY', () =>
      recordDoor(locker.stationId, locker.no, 'OPEN'),
    )
    locker.door = 'OPEN'
    audit(auth, 'EMERGENCY_OPEN', `${locker.stationId}/${locker.no}`, 'OK', { cmdId: id, reason })
    window.setTimeout(() => {
      locker.door = 'CLOSED'
      locker.mismatch = undefined
      recordDoor(locker.stationId, locker.no, 'CLOSED')
      audit('SYSTEM', 'DOOR_CLOSED', `${locker.stationId}/${locker.no}`, 'OK', { cmdId: id })
    }, 6000)
    return HttpResponse.json({ cmdId: id, status: 'SENT' })
  }),

  http.post('/api/staff/stations/:id/lockers/:no/offline-pin', ({ params }) => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    const locker = findLocker(String(params.id), String(params.no))
    if (!locker) return notFound('ngăn tủ')
    if (!locker.rentalId) return conflict('Ngăn đang trống, không có phiên thuê để cấp PIN.')
    const pin = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b % 10).join('')
    audit(auth, 'OFFLINE_PIN_ISSUED', `${locker.stationId}/${locker.no}`, 'OK', { rentalId: locker.rentalId })
    return HttpResponse.json({ pin, validUntil: new Date(Date.now() + 2 * MIN).toISOString() })
  }),

  http.get('/api/staff/comm/status', () => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    return HttpResponse.json({
      mqttEnabled: true,
      connected: true,
      brokerUri: MOCK_BROKER,
      clientId: 'smartlocker-backend',
      subscriptions: MOCK_SUBSCRIPTIONS,
    })
  }),

  http.get('/api/staff/comm/:id/messages', ({ params }) => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    if (!db.stations.some((s) => s.id === params.id)) return notFound('cụm tủ')
    tickHeartbeats()
    return HttpResponse.json(stationTraffic(String(params.id)))
  }),

  http.post('/api/staff/comm/:id/commands', async ({ params, request }) => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    const station = db.stations.find((s) => s.id === params.id)
    if (!station) return notFound('cụm tủ')
    await delay(150)
    const { action, lockerNo, reason } = (await request.json()) as CommCommand
    const actionId = `COMM-${Math.random().toString(36).slice(2, 10)}`

    if (action === 'PING') {
      return HttpResponse.json({ cmdId: recordCommand(station.id, 'PING', undefined, actionId), status: 'SENT' })
    }
    if (action === 'OPEN') {
      const locker = lockerNo ? findLocker(station.id, lockerNo) : undefined
      if (!locker) return notFound('ngăn tủ')
      if (!reason || reason.trim().length < 8) {
        return HttpResponse.json({ message: 'Nhập lý do mở ngăn (ít nhất 8 ký tự).' }, { status: 400 })
      }
      const id = recordCommand(station.id, 'OPEN', locker.no, actionId, () => {
        locker.door = 'OPEN'
        recordDoor(station.id, locker.no, 'OPEN')
        window.setTimeout(() => {
          locker.door = 'CLOSED'
          recordDoor(station.id, locker.no, 'CLOSED')
        }, 5000)
      })
      audit(auth, 'COMM_OPEN', `${station.id}/${locker.no}`, 'OK', { cmdId: id, reason: reason.trim() })
      return HttpResponse.json({ cmdId: id, status: 'SENT' })
    }
    return HttpResponse.json({ message: 'Lệnh không hợp lệ. Chỉ hỗ trợ PING và OPEN.' }, { status: 400 })
  }),

  http.get('/api/admin/payments', () => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    const rows = [...db.payments].sort(
      (a, b) => new Date(b.paidAt ?? b.createdAt).getTime() - new Date(a.paidAt ?? a.createdAt).getTime(),
    )
    return HttpResponse.json(rows)
  }),

  http.post('/api/admin/payments/:code/confirm', ({ params }) => {
    const auth = authorize(['STAFF', 'ADMIN'])
    if (typeof auth !== 'string') return auth
    const payment = db.payments.find((p) => p.code === params.code)
    if (!payment) return notFound('giao dịch')
    if (payment.status !== 'PENDING') return conflict('Giao dịch này không còn ở trạng thái chờ.')
    markPaid(payment.code, auth)
    return HttpResponse.json(payment)
  }),

  http.get('/api/admin/audit-logs', () => {
    const auth = authorize(['ADMIN'])
    if (typeof auth !== 'string') return auth
    return HttpResponse.json(db.audit)
  }),

  http.get('/api/admin/users', () => {
    const auth = authorize(['ADMIN'])
    if (typeof auth !== 'string') return auth
    return HttpResponse.json(db.users)
  }),

  http.patch('/api/admin/users/:username', async ({ params, request }) => {
    const auth = authorize(['ADMIN'])
    if (typeof auth !== 'string') return auth
    const user = db.users.find((u) => u.username === params.username)
    if (!user) return notFound('tài khoản')
    if (user.username === auth) return conflict('Không thể tự khóa tài khoản đang đăng nhập.')
    const { status } = (await request.json()) as { status: 'ACTIVE' | 'LOCKED' }
    user.status = status
    audit(auth, status === 'LOCKED' ? 'USER_LOCKED' : 'USER_UNLOCKED', user.username, 'OK')
    return HttpResponse.json(user)
  }),

  http.get('/api/pricing/quote', ({ request }) => {
    const auth = authorize()
    if (typeof auth !== 'string') return auth
    const minutes = Number(new URL(request.url).searchParams.get('minutes') ?? 0)
    return HttpResponse.json({
      hourlyRate: HOURLY_RATE,
      k: 1,
      billableMinutes: Math.max(minutes, QUOTE_MIN_MINUTES),
      rentalFee: rentalFee(minutes),
    })
  }),

  http.post('/api/rentals', async ({ request }) => {
    const auth = authorize(['USER'])
    if (typeof auth !== 'string') return auth
    await delay(300)
    const { stationId, minutes } = (await request.json()) as { stationId: string; minutes: number }
    const locker = db.lockers.find((l) => l.stationId === stationId && !l.rentalId && !l.mismatch)
    if (!locker) return conflict('Cụm tủ này đã hết ngăn trống. Chọn cụm tủ khác.')
    const seq = ++db.seq
    const now = Date.now()
    const amount = rentalFee(minutes)
    const rental = {
      id: `R-${seq}`,
      renter: auth,
      stationId,
      lockerNo: locker.no,
      minutes,
      startsAt: new Date(now).toISOString(),
      endsAt: new Date(now + minutes * MIN).toISOString(),
      amount,
      transferCode: `SLK${seq}`,
      qrToken: `SLQR-${seq}-${Math.random().toString(36).slice(2, 10)}`,
      status: 'AWAITING_PAYMENT' as const,
    }
    const payment = {
      code: rental.transferCode,
      rentalId: rental.id,
      renter: auth,
      stationId,
      lockerNo: locker.no,
      amount,
      status: 'PENDING' as const,
      createdAt: rental.startsAt,
    }
    db.rentals.push(rental)
    db.payments.push(payment)
    locker.rentalId = rental.id
    locker.renter = auth
    locker.endsAt = now + minutes * MIN
    audit(auth, 'RENTAL_CREATED', `${stationId}/${locker.no}`, 'OK', { rentalId: rental.id, amount: String(amount) })
    return HttpResponse.json({ rental, payment })
  }),

  http.post('/api/payments/:code/simulate-paid', ({ params }) => {
    const auth = authorize(['USER'])
    if (typeof auth !== 'string') return auth
    const payment = db.payments.find((p) => p.code === params.code && p.renter === auth)
    if (!payment) return notFound('giao dịch')
    if (payment.status === 'PENDING') markPaid(payment.code, 'SYSTEM')
    return HttpResponse.json(payment)
  }),

  http.get('/api/rentals/me', () => {
    const auth = authorize(['USER'])
    if (typeof auth !== 'string') return auth
    const mine = db.rentals
      .filter((r) => r.renter === auth)
      .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())
    return HttpResponse.json(mine)
  }),

  http.get('/api/rentals/:id', ({ params }) => {
    const auth = authorize()
    if (typeof auth !== 'string') return auth
    const rental = db.rentals.find((r) => r.id === params.id)
    if (!rental || (rental.renter !== auth && roleOf(auth) === 'USER')) return notFound('phiên thuê')
    return HttpResponse.json(rental)
  }),

  http.post('/api/rentals/:id/:action', ({ params }) => {
    const auth = authorize(['USER'])
    if (typeof auth !== 'string') return auth
    const rental = db.rentals.find((r) => r.id === params.id && r.renter === auth)
    if (!rental) return notFound('phiên thuê')
    const locker = findLocker(rental.stationId, rental.lockerNo)
    if (!locker) return notFound('ngăn tủ')

    if (params.action === 'open') {
      if (rental.status === 'AWAITING_PAYMENT') return conflict('Hãy thanh toán trước khi mở ngăn.')
      if (rental.status === 'COMPLETED') return conflict('Phiên thuê đã kết thúc.')
      const id = recordCommand(locker.stationId, 'OPEN', locker.no, rental.id, () =>
        recordDoor(locker.stationId, locker.no, 'OPEN'),
      )
      rental.status = 'ACTIVE'
      locker.door = 'OPEN'
      audit(auth, 'OPEN_REQUEST', `${locker.stationId}/${locker.no}`, 'OK', { cmdId: id, rentalId: rental.id })
      window.setTimeout(() => {
        locker.door = 'CLOSED'
        recordDoor(locker.stationId, locker.no, 'CLOSED')
      }, 5000)
      return HttpResponse.json({ cmdId: id, status: 'SENT' })
    }
    const id = cmdId()

    if (params.action === 'return') {
      if (locker.door === 'OPEN') return conflict('Đóng cửa ngăn trước khi trả tủ.')
      rental.status = 'COMPLETED'
      locker.rentalId = undefined
      locker.renter = undefined
      locker.endsAt = undefined
      audit(auth, 'RENTAL_RETURNED', `${locker.stationId}/${locker.no}`, 'OK', { rentalId: rental.id })
      return HttpResponse.json({ cmdId: id, status: 'SENT' })
    }
    return notFound('thao tác')
  }),
]

function markPaid(code: string, actor: string) {
  const payment = db.payments.find((p) => p.code === code)
  if (!payment) return
  payment.status = 'PAID'
  payment.paidAt = new Date().toISOString()
  const rental = db.rentals.find((r) => r.id === payment.rentalId)
  if (rental && rental.status === 'AWAITING_PAYMENT') rental.status = 'RESERVED'
  audit(actor, 'PAYMENT_RECEIVED', code, 'OK', { amount: String(payment.amount), method: 'VietQR' })
}
