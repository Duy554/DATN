import type { DoorState, LockerState } from '../api/types.ts'

export const LOCKER_STATES: LockerState[] = ['FREE', 'RESERVED', 'DUE_SOON', 'MISMATCH']

export const STATE_LABEL: Record<LockerState, string> = {
  FREE: 'Trống',
  RESERVED: 'Đã đặt',
  DUE_SOON: 'Sắp đến hạn',
  MISMATCH: 'Nhầm lẫn',
}

export const STATE_HINT: Record<LockerState, string> = {
  FREE: 'Sẵn sàng cho thuê',
  RESERVED: 'Đang có phiên thuê',
  DUE_SOON: 'Còn dưới 15 phút hoặc đã quá hạn',
  MISMATCH: 'Cửa / đồ vật không khớp phiên thuê, cần kiểm tra',
}

export const DOOR_LABEL: Record<DoorState, string> = {
  OPEN: 'Đang mở',
  CLOSED: 'Đã đóng',
  UNKNOWN: 'Không xác định',
}
