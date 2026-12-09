/**
 * Dữ liệu giả cho bản xem trước (GitHub Pages). Chỉ chạy trong trình duyệt, không có thật.
 * Tài khoản demo: admin / 1 (ADMIN), user / 1 (USER).
 */
import type {
  Alert,
  AuditRecord,
  DashboardSummary,
  DoorState,
  Locker,
  PaymentRecord,
  Rental,
  Role,
  Station,
  UserAccount,
} from '../api/types.ts'

const MIN = 60_000
const t0 = Date.now()
const iso = (t: number) => new Date(t).toISOString()
const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const todayAt = (h: number, m: number) => startOfToday + (h * 60 + m) * MIN

export const DEMO_ACCOUNTS: Record<string, { password: string; role: Role }> = {
  admin: { password: '1', role: 'ADMIN' },
  user: { password: '1', role: 'USER' },
}

export const HOURLY_RATE = 10_000
export const QUOTE_MIN_MINUTES = 20

/** Giống PricingService ở backend: tối thiểu 20 phút, làm tròn half-up một lần. */
export function rentalFee(minutes: number, rate = HOURLY_RATE): number {
  return Math.round((rate * Math.max(minutes, QUOTE_MIN_MINUTES)) / 60)
}

interface MockStation {
  id: string
  name: string
  online: boolean
  distanceM: number
}

interface MockLocker {
  stationId: string
  no: string
  door: DoorState
  rentalId?: string
  renter?: string
  endsAt?: number
  mismatch?: string
}

export interface MockRental extends Rental {
  renter: string
}

export const db = {
  seq: 1102,
  stations: [
    { id: 'TU-01', name: 'Nguyên mẫu · Phòng lab', online: true, distanceM: 120 },
    { id: 'TU-02', name: 'Thư viện', online: true, distanceM: 350 },
  ] as MockStation[],
  lockers: [
    { stationId: 'TU-01', no: 'A1', door: 'CLOSED' },
    { stationId: 'TU-01', no: 'A2', door: 'CLOSED', rentalId: 'R-1101', renter: 'user', endsAt: t0 + 70 * MIN },
    { stationId: 'TU-01', no: 'A3', door: 'CLOSED', rentalId: 'R-1099', renter: 'khach02', endsAt: t0 + 9 * MIN },
    { stationId: 'TU-02', no: 'A1', door: 'CLOSED' },
    { stationId: 'TU-02', no: 'A2', door: 'CLOSED', rentalId: 'R-1100', renter: 'khach03', endsAt: t0 + 115 * MIN },
    { stationId: 'TU-02', no: 'A3', door: 'CLOSED' },
    {
      stationId: 'TU-02',
      no: 'A4',
      door: 'UNKNOWN',
      mismatch: 'Cửa mở khi không có lệnh hợp lệ, chờ STAFF kiểm tra',
    },
    { stationId: 'TU-02', no: 'A5', door: 'CLOSED', rentalId: 'R-1096', renter: 'khach05', endsAt: t0 - 4 * MIN },
    { stationId: 'TU-02', no: 'A6', door: 'CLOSED', rentalId: 'R-1098', renter: 'khach04', endsAt: t0 + 60 * MIN },
  ] as MockLocker[],
  rentals: [] as MockRental[],
  payments: [] as PaymentRecord[],
  audit: [] as AuditRecord[],
  users: [
    { username: 'admin', role: 'ADMIN', status: 'ACTIVE', createdAt: iso(t0 - 40 * 24 * 60 * MIN), rentalCount: 0 },
    { username: 'user', role: 'USER', status: 'ACTIVE', createdAt: iso(t0 - 20 * 24 * 60 * MIN), rentalCount: 3 },
    { username: 'khach02', role: 'USER', status: 'ACTIVE', createdAt: iso(t0 - 12 * 24 * 60 * MIN), rentalCount: 5 },
    { username: 'khach03', role: 'USER', status: 'ACTIVE', createdAt: iso(t0 - 9 * 24 * 60 * MIN), rentalCount: 2 },
    { username: 'khach04', role: 'USER', status: 'ACTIVE', createdAt: iso(t0 - 3 * 24 * 60 * MIN), rentalCount: 1 },
    { username: 'khach05', role: 'USER', status: 'LOCKED', createdAt: iso(t0 - 30 * 24 * 60 * MIN), rentalCount: 7 },
  ] as UserAccount[],
}

function seedRental(
  seq: number,
  renter: string,
  stationId: string,
  lockerNo: string,
  startsAt: number,
  minutes: number,
  status: Rental['status'],
  payment: PaymentRecord['status'],
) {
  const amount = rentalFee(minutes)
  const code = `SLK${seq}`
  db.rentals.push({
    id: `R-${seq}`,
    renter,
    stationId,
    lockerNo,
    minutes,
    startsAt: iso(startsAt),
    endsAt: iso(startsAt + minutes * MIN),
    amount,
    transferCode: code,
    qrToken: `SLQR-${seq}-${Math.random().toString(36).slice(2, 10)}`,
    status,
  })
  db.payments.push({
    code,
    rentalId: `R-${seq}`,
    renter,
    stationId,
    lockerNo,
    amount,
    status: payment,
    createdAt: iso(startsAt - 2 * MIN),
    paidAt: payment === 'PAID' || payment === 'REFUNDED' ? iso(startsAt - MIN) : undefined,
  })
}

// Các phiên đã xong trong ngày (doanh thu hôm nay)
const history: [string, string, string, number, number][] = [
  ['khach02', 'TU-02', 'A1', 7 * 60 + 40, 60],
  ['khach03', 'TU-01', 'A1', 8 * 60 + 15, 90],
  ['user', 'TU-01', 'A2', 9 * 60 + 5, 30],
  ['khach02', 'TU-02', 'A3', 9 * 60 + 50, 120],
  ['khach04', 'TU-01', 'A3', 10 * 60 + 30, 20],
  ['user', 'TU-02', 'A1', 11 * 60, 180],
  ['khach03', 'TU-02', 'A3', 12 * 60 + 10, 90],
  ['khach05', 'TU-01', 'A1', 13 * 60 + 20, 150],
]
history.forEach(([renter, station, no, minuteOfDay, minutes], i) => {
  const start = Math.min(todayAt(0, minuteOfDay), t0 - (minutes + 30) * MIN)
  seedRental(1080 + i, renter, station, no, start, minutes, 'COMPLETED', i === 3 ? 'REFUNDED' : 'PAID')
})
// Các phiên đang chạy, khớp với trạng thái ngăn ở trên
seedRental(1096, 'khach05', 'TU-02', 'A5', t0 - 64 * MIN, 60, 'ACTIVE', 'PAID')
seedRental(1098, 'khach04', 'TU-02', 'A6', t0, 60, 'AWAITING_PAYMENT', 'PENDING')
seedRental(1099, 'khach02', 'TU-01', 'A3', t0 - 111 * MIN, 120, 'ACTIVE', 'PAID')
seedRental(1100, 'khach03', 'TU-02', 'A2', t0 - 5 * MIN, 120, 'RESERVED', 'PAID')
seedRental(1101, 'user', 'TU-01', 'A2', t0 - 20 * MIN, 90, 'ACTIVE', 'PAID')

let auditSeq = 1
export function audit(
  actor: string,
  action: string,
  target: string,
  result: AuditRecord['result'],
  metadata: Record<string, string> = {},
  at = Date.now(),
) {
  db.audit.unshift({ id: `AU-${auditSeq++}`, at: iso(at), actor, action, target, result, metadata })
}
audit('khach02', 'RENTAL_CREATED', 'TU-01/A3', 'OK', { rentalId: 'R-1099' }, t0 - 113 * MIN)
audit('SYSTEM', 'PAYMENT_RECEIVED', 'SLK1099', 'OK', { amount: '20000', method: 'VietQR' }, t0 - 112 * MIN)
audit('khach02', 'OPEN_REQUEST', 'TU-01/A3', 'OK', { cmdId: '5e1c0a9b', door: 'OPEN → CLOSED' }, t0 - 110 * MIN)
audit('khach05', 'OPEN_REQUEST', 'TU-02/A1', 'DENIED', { reason: 'Không có phiên thuê ở ngăn này' }, t0 - 70 * MIN)
audit('SYSTEM', 'RENTAL_OVERDUE', 'R-1096', 'OK', { overdueMinutes: '4' }, t0 - 4 * MIN)
audit('SYSTEM', 'DOOR_MISMATCH', 'TU-02/A4', 'FAILED', { door: 'UNKNOWN', note: 'Micro-switch báo mở, không có lệnh' }, t0 - 3 * MIN)
audit('admin', 'LOGIN', 'admin', 'OK', { ip: '192.0.2.10' }, t0 - 2 * MIN)

export function lockerView(l: MockLocker, now = Date.now()): Locker {
  const state = l.mismatch
    ? 'MISMATCH'
    : !l.rentalId
      ? 'FREE'
      : (l.endsAt ?? 0) - now <= 15 * MIN
        ? 'DUE_SOON'
        : 'RESERVED'
  return {
    no: l.no,
    state,
    door: l.door,
    rentalId: l.rentalId,
    renter: l.renter,
    endsAt: l.endsAt ? iso(l.endsAt) : undefined,
    issue: l.mismatch,
  }
}

function heartbeat(stationId: string, now: number) {
  const seconds = stationId === 'TU-01' ? 4 + (Math.floor(now / 1000) % 9) : 6 + (Math.floor(now / 1000) % 15)
  return iso(now - seconds * 1000)
}

export function stationView(s: MockStation): Station {
  const now = Date.now()
  const lockers = db.lockers.filter((l) => l.stationId === s.id)
  return {
    id: s.id,
    name: s.name,
    online: s.online,
    lastHeartbeatAt: heartbeat(s.id, now),
    freeCount: lockers.filter((l) => !l.rentalId && !l.mismatch).length,
    totalCount: lockers.length,
    hourlyRate: HOURLY_RATE,
    distanceM: s.distanceM,
  }
}

export function findLocker(stationId: string, no: string) {
  return db.lockers.find((l) => l.stationId === stationId && l.no === no)
}

export function dashboard(): DashboardSummary {
  const now = Date.now()
  const views = db.lockers.map((l) => ({ stationId: l.stationId, ...lockerView(l, now) }))
  const alerts: Alert[] = []
  views.forEach((v) => {
    if (v.state === 'MISMATCH') {
      alerts.push({ at: iso(now - 3 * MIN), severity: 'critical', text: `${v.stationId}/${v.no} nhầm lẫn: ${v.issue}` })
    } else if (v.state === 'DUE_SOON' && v.endsAt) {
      const left = Math.round((new Date(v.endsAt).getTime() - now) / MIN)
      alerts.push({
        at: iso(now - MIN),
        severity: left < 0 ? 'critical' : 'warn',
        text: left < 0 ? `${v.stationId}/${v.no} quá hạn ${-left} phút` : `${v.stationId}/${v.no} sắp đến hạn (còn ${left} phút)`,
      })
    }
  })
  db.stations.filter((s) => !s.online).forEach((s) => {
    alerts.push({ at: iso(now), severity: 'critical', text: `${s.id} mất kết nối (LWT)` })
  })
  const paidToday = db.payments.filter(
    (p) => p.status === 'PAID' && p.paidAt && new Date(p.paidAt).getTime() >= startOfToday,
  )
  const proto = db.stations[0]
  return {
    rentedCount: db.lockers.filter((l) => l.rentalId).length,
    totalCount: db.lockers.length,
    revenueToday: paidToday.reduce((sum, p) => sum + p.amount, 0),
    paidCount: paidToday.length,
    openAlerts: alerts.length,
    alerts,
    prototype: {
      stationId: proto.id,
      name: proto.name,
      online: proto.online,
      lastHeartbeatAt: heartbeat(proto.id, now),
      lockers: views.filter((v) => v.stationId === proto.id),
    },
  }
}
