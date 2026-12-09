/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" để chạy bằng dữ liệu giả (MSW), không cần backend */
  readonly VITE_USE_MOCK?: string
  /** Để trống khi dùng proxy (Vite dev / Vercel rewrites) */
  readonly VITE_API_BASE?: string
  /** wss://<domain-backend>/ws khi frontend và backend khác domain */
  readonly VITE_WS_URL?: string
  /** Tài khoản nhận tiền cho mã VietQR */
  readonly VITE_BANK_BIN?: string
  readonly VITE_BANK_NAME?: string
  readonly VITE_BANK_ACCOUNT?: string
  readonly VITE_BANK_ACCOUNT_NAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
