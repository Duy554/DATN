export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

export const API_BASE = import.meta.env.VITE_API_BASE ?? ''

/** Địa chỉ STOMP WebSocket. Mặc định cùng host (Vite dev proxy); trên Vercel đặt VITE_WS_URL. */
export function wsUrl(): string {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws`
}

/**
 * Tài khoản nhận tiền cho mã VietQR. Mặc định là tài khoản demo không có thật;
 * đặt VITE_BANK_* trong .env để dùng tài khoản của nhóm.
 */
export const BANK = {
  bin: import.meta.env.VITE_BANK_BIN ?? '970436',
  bankName: import.meta.env.VITE_BANK_NAME ?? 'Vietcombank',
  account: import.meta.env.VITE_BANK_ACCOUNT ?? '0000000000',
  accountName: import.meta.env.VITE_BANK_ACCOUNT_NAME ?? 'SMART LOCKER DEMO',
  isDemo: !import.meta.env.VITE_BANK_ACCOUNT,
}
