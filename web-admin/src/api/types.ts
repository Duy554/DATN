export type Role = 'USER' | 'STAFF' | 'ADMIN'

export interface Me {
  username: string
  role: Role
}

/** Trạng thái ngăn tủ trên màn hình Giám sát: Trống / Đã đặt / Sắp đến hạn / Nhầm lẫn */
export type LockerState = 'FREE' | 'RESERVED' | 'DUE_SOON' | 'MISMATCH'

/** Trạng thái vật lý của cửa theo Bảng 3.5 */
export type DoorState = 'OPEN' | 'CLOSED' | 'UNKNOWN'

export interface Station {
  id: string
  name: string
  online: boolean
  lastHeartbeatAt: string
  freeCount: number
  totalCount: number
  hourlyRate: number
  distanceM?: number
}

export interface Locker {
  no: string
  state: LockerState
  door: DoorState
  rentalId?: string
  renter?: string
  endsAt?: string
  /** Lý do khi state = MISMATCH, ví dụ "Cửa mở khi không có lệnh hợp lệ" */
  issue?: string
}

export interface DeviceEvent {
  kind: string
  lockerUnitId: string
  payload: string
  receivedAt: string
}

export interface Alert {
  at: string
  text: string
  severity: 'warn' | 'critical'
}

export interface DashboardSummary {
  rentedCount: number
  totalCount: number
  revenueToday: number
  paidCount: number
  openAlerts: number
  alerts: Alert[]
  prototype: {
    stationId: string
    name: string
    online: boolean
    lastHeartbeatAt: string
    lockers: Locker[]
  }
}

export interface AuditRecord {
  id: string
  at: string
  actor: string
  action: string
  target: string
  result: 'OK' | 'DENIED' | 'FAILED' | 'LWT'
  metadata: Record<string, string>
}

export interface Quote {
  hourlyRate: number
  k: number
  billableMinutes: number
  rentalFee: number
}

export type RentalStatus = 'AWAITING_PAYMENT' | 'RESERVED' | 'ACTIVE' | 'COMPLETED'

export interface Rental {
  id: string
  stationId: string
  lockerNo: string
  minutes: number
  startsAt: string
  endsAt: string
  amount: number
  transferCode: string
  qrToken: string
  status: RentalStatus
}

export type PaymentStatus = 'PENDING' | 'PAID' | 'REFUNDED'

/**
 * Phiên thuê nhìn từ phía STAFF/ADMIN: kèm người thuê và trạng thái khoản thanh toán.
 * Không có qrToken: mã mở tủ chỉ dành cho người thuê.
 */
export interface StaffRental extends Omit<Rental, 'qrToken'> {
  renter: string
  paymentStatus: PaymentStatus
}

export interface PaymentRecord {
  code: string
  rentalId: string
  renter: string
  stationId: string
  lockerNo: string
  amount: number
  status: PaymentStatus
  createdAt: string
  paidAt?: string
}

export interface CreateRentalResult {
  rental: Rental
  payment: PaymentRecord
}

export interface UserAccount {
  username: string
  role: Role
  status: 'ACTIVE' | 'LOCKED'
  createdAt: string
  rentalCount: number
}

export interface CommandResult {
  cmdId: string
  status: 'SENT' | 'REJECTED'
  message?: string
}

export interface OfflinePin {
  pin: string
  validUntil: string
}

/** Chiều của một bản tin MQTT trên tab Truyền thông */
export type TrafficDirection = 'IN' | 'OUT' | 'SYSTEM'

export interface TrafficMessage {
  id: number
  direction: TrafficDirection
  /** null với bản tin hệ thống (kết nối / mất kết nối broker) */
  topic: string | null
  payload: string
  at: string
}

export interface CommStatus {
  mqttEnabled: boolean
  connected: boolean
  brokerUri: string
  clientId: string
  subscriptions: string[]
}

/** PING: kiểm tra đường truyền; OPEN: mở một ngăn (bắt buộc lý do, ghi kiểm toán) */
export type CommAction = 'PING' | 'OPEN'

export interface CommCommand {
  action: CommAction
  lockerNo?: string
  reason?: string
}
