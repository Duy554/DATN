import type { DoorState, Locker, LockerState } from '../../api/types.ts'

/**
 * Bộ mô phỏng phần cứng của cụm tủ 3 ngăn, chạy hoàn toàn trên trình duyệt để thử thao tác trên
 * mô hình 3D. Không gửi lệnh tới tủ thật. Hành vi bám theo thiết kế trong draft:
 * - Mở khóa: relay cấp điện ~1,5 s cho solenoid; cửa chỉ được coi là mở khi micro-switch báo OPEN.
 * - PIN ngoại tuyến kiểm tra ngay trên ESP32, giới hạn số lần nhập sai (mục 1.3.2).
 * - Cửa mở khi không có lệnh hợp lệ → trạng thái "Nhầm lẫn".
 * - Khởi động lại / mất mạng: chốt khóa giữ nguyên, không tự mở (mục 1.4.3b).
 */

export const SIM_LOCKERS = ['A1', 'A2', 'A3'] as const
export type SimLockerNo = (typeof SIM_LOCKERS)[number]

/** PIN thử cho bản mô phỏng (hệ thống thật dùng PIN TOTP 8 số, bước 120 giây). */
export const DEMO_PINS: Record<SimLockerNo, string> = { A1: '1234', A2: '2580', A3: '1357' }

export const KEYPAD_LAYOUT = [
  ['1', '2', '3', 'A'],
  ['4', '5', '6', 'B'],
  ['7', '8', '9', 'C'],
  ['*', '0', '#', 'D'],
] as const

export const I2C_DEVICES = [
  '0x20 · PCF8574 (bàn phím A1)',
  '0x21 · PCF8574 (bàn phím A2)',
  '0x22 · PCF8574 (bàn phím A3)',
  '0x68 · DS3231 (đồng hồ RTC)',
  '0x70 · TCA9548A (phân kênh I²C)',
  '0x3C · SSD1306 ×3 (sau TCA9548A)',
]

const MAX_WRONG = 3
const LOCKOUT_MS = 15_000
const RELAY_MS = 1500
const BOOT_MS = 3000

export interface OledView {
  lines: string[]
  qr?: boolean
  seed?: number
}

export interface SimLocker {
  no: SimLockerNo
  business: LockerState
  /** Cửa bị mở trái phép trong lúc thử → giữ trạng thái Nhầm lẫn tới khi mở khóa hợp lệ */
  tampered: boolean
  doorOpen: boolean
  relayOn: boolean
  pin: string
  wrongCount: number
  lockedUntil: number
  weightKg: number
  oledMode: 'status' | 'qr'
  flashLines: string[] | null
  flashUntil: number
  lastKey: string | null
}

export interface SimEvent {
  id: number
  at: number
  text: string
  tone: 'info' | 'ok' | 'warn' | 'bad'
}

export interface SimSnapshot {
  lockers: Record<SimLockerNo, SimLocker>
  online: boolean
  bootingUntil: number
  tcaChannel: number | null
  tcaUntil: number
  i2cScan: string[] | null
  busActiveUntil: number
  buzzerUntil: number
  heartbeatAt: number
  muted: boolean
  events: SimEvent[]
}

function initialLocker(no: SimLockerNo): SimLocker {
  return {
    no,
    business: 'FREE',
    tampered: false,
    doorOpen: false,
    relayOn: false,
    pin: '',
    wrongCount: 0,
    lockedUntil: 0,
    weightKg: 0,
    oledMode: 'status',
    flashLines: null,
    flashUntil: 0,
    lastKey: null,
  }
}

function initialState(muted = false): SimSnapshot {
  return {
    lockers: { A1: initialLocker('A1'), A2: initialLocker('A2'), A3: initialLocker('A3') },
    online: true,
    bootingUntil: 0,
    tcaChannel: null,
    tcaUntil: 0,
    i2cScan: null,
    busActiveUntil: 0,
    buzzerUntil: 0,
    heartbeatAt: Date.now(),
    muted,
    events: [],
  }
}

const kg = (value: number) => `${value.toFixed(2).replace('.', ',')} kg`

export class LockerSim {
  private state: SimSnapshot = initialState()
  private listeners = new Set<() => void>()
  private serverDoor: Partial<Record<SimLockerNo, DoorState>> = {}
  private serverBusiness: Partial<Record<SimLockerNo, LockerState>> = {}
  private serverOnline: boolean | null = null
  private weightsSeeded = false
  private timers = new Set<number>()
  private audio: AudioContext | null = null
  private eventSeq = 0
  private lastSync: { lockers: Locker[]; online: boolean } | null = null

  getSnapshot = (): SimSnapshot => this.state

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  // ---------- nội bộ ----------
  private update(mutate: (draft: SimSnapshot) => void) {
    const draft = structuredClone(this.state)
    mutate(draft)
    this.state = draft
    this.listeners.forEach((l) => l())
  }

  private later(ms: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.timers.delete(id)
      fn()
    }, ms)
    this.timers.add(id)
  }

  private log(d: SimSnapshot, text: string, tone: SimEvent['tone'] = 'info') {
    d.events = [{ id: ++this.eventSeq, at: Date.now(), text, tone }, ...d.events].slice(0, 8)
  }

  private flash(d: SimSnapshot, no: SimLockerNo, lines: string[], ms = 2200) {
    d.lockers[no].flashLines = lines
    d.lockers[no].flashUntil = Date.now() + ms
  }

  private busy(d: SimSnapshot, ms = 500) {
    d.busActiveUntil = Date.now() + ms
  }

  private isBooting() {
    return Date.now() < this.state.bootingUntil
  }

  // ---------- đồng bộ với dữ liệu từ backend / dữ liệu giả ----------
  syncFromServer(lockers: Locker[], online: boolean) {
    this.lastSync = { lockers, online }
    const draft = structuredClone(this.state)
    let changed = false
    for (const no of SIM_LOCKERS) {
      const server = lockers.find((l) => l.no === no)
      if (!server) continue
      const L = draft.lockers[no]
      this.serverBusiness[no] = server.state
      const business = L.tampered ? 'MISMATCH' : server.state
      if (L.business !== business) {
        L.business = business
        changed = true
      }
      if (this.serverDoor[no] !== server.door) {
        this.serverDoor[no] = server.door
        if (server.door !== 'UNKNOWN' && L.doorOpen !== (server.door === 'OPEN')) {
          L.doorOpen = server.door === 'OPEN'
          changed = true
        }
      }
      if (!this.weightsSeeded && server.state !== 'FREE') {
        L.weightKg = no === 'A2' ? 1.4 : 0.8
        changed = true
      }
    }
    this.weightsSeeded = true
    if (this.serverOnline !== online) {
      this.serverOnline = online
      if (draft.online !== online) {
        draft.online = online
        changed = true
      }
    }
    if (changed) {
      this.state = draft
      this.listeners.forEach((l) => l())
    }
  }

  // ---------- nội dung màn OLED ----------
  oledView(no: SimLockerNo, now = Date.now()): OledView {
    const s = this.state
    const L = s.lockers[no]
    if (now < s.bootingUntil) return { lines: ['SMART LOCKER', 'Khoi dong...', 'ESP32 RevD2'] }
    if (L.flashLines && now < L.flashUntil) return { lines: L.flashLines }
    if (now < L.lockedUntil) {
      return {
        lines: [`${no}  TAM KHOA`, `Thu lai sau ${Math.ceil((L.lockedUntil - now) / 1000)}s`, 'Sai PIN qua 3 lan'],
      }
    }
    if (L.pin) return { lines: [`${no}  NHAP PIN`, '* '.repeat(L.pin.length).trim(), '#:Xac nhan  *:Xoa'] }
    if (L.doorOpen) return { lines: [`${no}  CUA DANG MO`, 'Gui / lay do xong', 'hay dong cua lai'] }
    if (!s.online) return { lines: [`${no}  OFFLINE`, 'Mat ket noi mang', 'Nhap PIN du phong'] }
    if (L.oledMode === 'qr') {
      return { lines: [`${no}  QUET QR`, 'Ma doi', 'moi 60s'], qr: true, seed: no.charCodeAt(1) * 97 + Math.floor(now / 60000) }
    }
    switch (L.business) {
      case 'FREE':
        return { lines: [`${no}  TRONG`, 'Dat tu tren app', 'roi quet ma QR'] }
      case 'RESERVED':
        return { lines: [`${no}  DA DAT`, 'Quet QR hoac', 'nhap PIN de mo'] }
      case 'DUE_SOON':
        return { lines: [`${no}  SAP HET GIO`, 'Vui long lay do', 'truoc khi het han'] }
      case 'MISMATCH':
        return { lines: [`${no}  CANH BAO`, 'Cua / do vat', 'khong khop phien'] }
    }
  }

  // ---------- thao tác ----------
  unlock(no: SimLockerNo, source: string) {
    if (this.isBooting()) {
      this.update((d) => this.log(d, 'ESP32 đang khởi động, chưa nhận lệnh mở khóa', 'warn'))
      this.beep('err')
      return
    }
    this.update((d) => {
      const L = d.lockers[no]
      L.relayOn = true
      if (L.tampered) {
        L.tampered = false
        L.business = this.serverBusiness[no] ?? 'FREE'
        this.log(d, `${no}: đã mở khóa hợp lệ để kiểm tra, xóa cảnh báo Nhầm lẫn`, 'ok')
      }
      this.flash(d, no, [`${no}  MO KHOA`, 'Relay dang cap dien', 'Keo cua ra'], 1600)
      this.busy(d)
      this.log(d, `${no}: ${source} → relay bật, chốt solenoid rút vào`, 'ok')
    })
    this.beep('ok')
    this.later(350, () =>
      this.update((d) => {
        if (!d.lockers[no].doorOpen) {
          d.lockers[no].doorOpen = true
          this.log(d, `${no}: micro-switch báo cửa OPEN`)
        }
      }),
    )
    this.later(RELAY_MS, () =>
      this.update((d) => {
        d.lockers[no].relayOn = false
        this.log(d, `${no}: relay tắt sau 1,5 s, chốt bật ra lại`)
      }),
    )
  }

  closeDoor(no: SimLockerNo) {
    if (!this.state.lockers[no].doorOpen) return
    this.update((d) => {
      d.lockers[no].doorOpen = false
      this.log(d, `${no}: đóng cửa → micro-switch báo CLOSED`)
    })
    this.beep('key')
  }

  toggleDoor(no: SimLockerNo) {
    if (this.state.lockers[no].doorOpen) this.closeDoor(no)
    else this.unlock(no, 'Bấm vào cửa')
  }

  forceOpen(no: SimLockerNo) {
    if (this.state.lockers[no].doorOpen) {
      this.update((d) => this.log(d, `${no}: cửa đang mở sẵn, đóng lại rồi thử`, 'warn'))
      return
    }
    this.update((d) => {
      const L = d.lockers[no]
      L.doorOpen = true
      L.tampered = true
      L.business = 'MISMATCH'
      this.flash(d, no, [`${no}  CANH BAO`, 'Cua mo trai phep', 'Da bao nhan vien'], 3000)
      this.busy(d)
      this.log(d, `${no}: cửa mở khi không có lệnh hợp lệ → Nhầm lẫn, gửi cảnh báo lên backend`, 'bad')
    })
    this.beep('err')
  }

  pressKey(no: SimLockerNo, key: string) {
    if (this.isBooting()) return
    const L = this.state.lockers[no]
    if (Date.now() < L.lockedUntil) {
      this.beep('err')
      return
    }
    this.beep('key')
    if (key === '#') {
      this.submitPin(no)
      return
    }
    this.update((d) => {
      const x = d.lockers[no]
      x.lastKey = key
      x.flashLines = null
      if (key === '*') x.pin = ''
      else if (x.pin.length < 8) x.pin += key
      this.busy(d, 250)
    })
  }

  private submitPin(no: SimLockerNo) {
    const L = this.state.lockers[no]
    if (!L.pin) return
    if (L.pin === DEMO_PINS[no]) {
      this.update((d) => {
        const x = d.lockers[no]
        x.pin = ''
        x.wrongCount = 0
        x.lastKey = '#'
        this.log(d, `${no}: PIN đúng, ESP32 kiểm tra tại chỗ (chạy được cả khi mất mạng)`, 'ok')
      })
      this.unlock(no, 'PIN đúng')
      return
    }
    const wrong = L.wrongCount + 1
    this.update((d) => {
      const x = d.lockers[no]
      x.pin = ''
      x.lastKey = '#'
      if (wrong >= MAX_WRONG) {
        x.wrongCount = 0
        x.lockedUntil = Date.now() + LOCKOUT_MS
        this.log(d, `${no}: sai PIN ${MAX_WRONG} lần → tạm khóa bàn phím 15 giây`, 'bad')
      } else {
        x.wrongCount = wrong
        this.flash(d, no, [`${no}  SAI MA PIN`, `Con ${MAX_WRONG - wrong} lan thu`, ''])
        this.log(d, `${no}: sai PIN (lần ${wrong}/${MAX_WRONG})`, 'warn')
      }
    })
    this.beep('err')
  }

  setOledMode(no: SimLockerNo, mode: SimLocker['oledMode']) {
    this.update((d) => {
      d.lockers[no].oledMode = mode
      d.lockers[no].flashLines = null
      this.busy(d)
      this.log(d, `TCA9548A kênh ${SIM_LOCKERS.indexOf(no)} → OLED ${no} hiện ${mode === 'qr' ? 'mã QR' : 'trạng thái'}`)
    })
  }

  setWeight(no: SimLockerNo, value: number) {
    if (!this.state.lockers[no].doorOpen) {
      this.update((d) => {
        this.flash(d, no, [`${no}  DANG KHOA`, 'Mo cua truoc khi', 'dat / lay do'])
        this.log(d, `${no}: cửa đang đóng, mở khóa trước khi đặt / lấy đồ`, 'warn')
      })
      this.beep('err')
      return
    }
    this.update((d) => {
      d.lockers[no].weightKg = value
      this.log(
        d,
        value > 0
          ? `Load cell ${no}: ${kg(value)} (HX711 đọc ADC 24 bit)`
          : `Load cell ${no}: 0,00 kg, ngăn trống (cần thêm bằng chứng trước khi giải phóng)`,
        'info',
      )
    })
  }

  setOnline(online: boolean) {
    this.update((d) => {
      d.online = online
      this.busy(d)
      this.log(
        d,
        online
          ? 'Wi-Fi kết nối lại → MQTT đăng ký lại topic, gửi trạng thái cửa hiện tại'
          : 'Mất Wi-Fi → Broker phát LWT "offline"; tủ vẫn nhận PIN dự phòng',
        online ? 'ok' : 'warn',
      )
    })
  }

  reboot() {
    this.update((d) => {
      d.bootingUntil = Date.now() + BOOT_MS
      for (const no of SIM_LOCKERS) {
        d.lockers[no].relayOn = false
        d.lockers[no].pin = ''
      }
      this.log(d, 'Khởi động lại ESP32: chốt khóa giữ nguyên, không tự mở', 'warn')
    })
    this.later(BOOT_MS, () =>
      this.update((d) => {
        this.busy(d, 800)
        this.log(d, 'Khởi động xong, đồng bộ trạng thái cửa với backend', 'ok')
      }),
    )
  }

  selectTca(channel: number) {
    this.update((d) => {
      d.tcaChannel = channel
      d.tcaUntil = Date.now() + 1500
      this.busy(d)
      this.log(d, `TCA9548A chọn kênh CH${channel} → chỉ OLED ${SIM_LOCKERS[channel]} nhận dữ liệu`)
    })
  }

  scanI2c() {
    this.update((d) => {
      d.i2cScan = I2C_DEVICES
      this.busy(d, 1400)
      this.log(d, `Quét bus I²C: tìm thấy ${I2C_DEVICES.length} địa chỉ`, 'ok')
    })
  }

  powerCut() {
    const time = new Date().toLocaleTimeString('vi-VN')
    this.update((d) => this.log(d, `Ngắt nguồn 12 V: DS3231 vẫn giữ giờ ${time} nhờ pin CR2032`, 'warn'))
  }

  heartbeat() {
    this.update((d) => {
      d.heartbeatAt = Date.now()
      this.busy(d, 300)
      this.log(d, d.online ? 'ESP32 gửi heartbeat lên tu/kiem_tra/TU-01' : 'Không gửi được heartbeat: đang mất Wi-Fi', d.online ? 'info' : 'warn')
    })
  }

  setMuted(muted: boolean) {
    this.update((d) => {
      d.muted = muted
    })
  }

  /** Bấm lần nữa vào linh kiện đang chọn trên mô hình 3D */
  interact(kind: string, instance?: string) {
    const no = SIM_LOCKERS.find((n) => n === instance)
    switch (kind) {
      case 'door':
      case 'switch':
        if (no) this.toggleDoor(no)
        return
      case 'lock':
      case 'relay':
        if (no) this.unlock(no, 'Cấp điện relay')
        return
      case 'oled':
        if (no) this.setOledMode(no, this.state.lockers[no].oledMode === 'qr' ? 'status' : 'qr')
        return
      case 'loadcell':
        if (no) this.setWeight(no, this.state.lockers[no].weightKg > 0 ? 0 : 1.2)
        return
      case 'esp32':
        this.heartbeat()
        return
      case 'tca':
        this.selectTca(((this.state.tcaChannel ?? -1) + 1) % 3)
        return
      case 'rtc':
        this.powerCut()
        return
      case 'buzzer':
        this.beep('ok')
        return
      case 'bus':
        this.scanI2c()
        return
    }
  }

  beep(kind: 'ok' | 'err' | 'key') {
    this.update((d) => {
      d.buzzerUntil = Date.now() + (kind === 'err' ? 450 : kind === 'ok' ? 320 : 90)
    })
    if (this.state.muted) return
    try {
      this.audio ??= new AudioContext()
      const ctx = this.audio
      const t = ctx.currentTime
      const tones: [number, number, number][] =
        kind === 'ok' ? [[1800, 0, 0.08], [2400, 0.11, 0.1]] : kind === 'err' ? [[420, 0, 0.35]] : [[2600, 0, 0.03]]
      for (const [freq, start, dur] of tones) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'square'
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.0001, t + start)
        gain.gain.exponentialRampToValueAtTime(0.05, t + start + 0.01)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + start + dur)
        osc.connect(gain).connect(ctx.destination)
        osc.start(t + start)
        osc.stop(t + start + dur + 0.02)
      }
    } catch {
      // Trình duyệt chặn âm thanh: chỉ hiện vòng sáng ở còi
    }
  }

  reset() {
    this.timers.forEach((id) => window.clearTimeout(id))
    this.timers.clear()
    this.state = initialState(this.state.muted)
    this.serverDoor = {}
    this.serverBusiness = {}
    this.serverOnline = null
    this.weightsSeeded = false
    this.listeners.forEach((l) => l())
    if (this.lastSync) this.syncFromServer(this.lastSync.lockers, this.lastSync.online)
  }

  dispose() {
    this.timers.forEach((id) => window.clearTimeout(id))
    this.timers.clear()
    void this.audio?.close()
    this.audio = null
  }
}
