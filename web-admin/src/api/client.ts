import axios, { isAxiosError } from 'axios'
import { API_BASE } from '../config.ts'

/**
 * Cookie phiên JSESSIONID đi kèm mọi request; axios tự đọc cookie XSRF-TOKEN và gửi header
 * X-XSRF-TOKEN cho request cùng origin (Vite proxy ở local, Vercel rewrites khi deploy).
 */
export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
})

export function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const status = error.response?.status
    const serverMessage = (error.response?.data as { message?: string } | undefined)?.message
    if (serverMessage) return serverMessage
    if (!error.response) return 'Không kết nối được backend. Kiểm tra backend đã chạy chưa.'
    if (status === 401) return 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.'
    if (status === 403) return 'Tài khoản của bạn không có quyền làm thao tác này.'
    if (status === 404) {
      return 'Backend chưa có API này. Chạy bản dữ liệu giả (VITE_USE_MOCK=true) để xem giao diện.'
    }
    return `Backend trả lỗi ${status}.`
  }
  return 'Đã có lỗi không xác định.'
}
