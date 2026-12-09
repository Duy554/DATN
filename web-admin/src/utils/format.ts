const vndFormat = new Intl.NumberFormat('vi-VN')

export function vnd(amount: number): string {
  return `${vndFormat.format(amount)} ₫`
}

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

/** "8 giây trước", "3 phút trước" */
export function ago(iso: string, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return `${seconds} giây trước`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} phút trước`
  return `${Math.round(minutes / 60)} giờ trước`
}

/** Thời gian còn lại tới endsAt: "còn 42 phút" hoặc "quá hạn 12 phút" */
export function remaining(endsAt: string, now: number = Date.now()): string {
  const minutes = Math.round((new Date(endsAt).getTime() - now) / 60000)
  if (minutes < 0) return `quá hạn ${-minutes} phút`
  if (minutes < 60) return `còn ${minutes} phút`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `còn ${h} giờ ${m.toString().padStart(2, '0')}`
}

/** Đồng hồ đếm ngược hh:mm:ss */
export function countdown(endsAt: string, now: number = Date.now()): string {
  const total = Math.max(0, Math.floor((new Date(endsAt).getTime() - now) / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map((n) => n.toString().padStart(2, '0')).join(':')
}

/** Giờ có giây, dùng cho nhật ký bản tin: 14:05:09 */
export function clockSec(iso: string): string {
  return new Date(iso).toLocaleTimeString('vi-VN', { hour12: false })
}
