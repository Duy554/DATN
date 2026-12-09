import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../../auth/useAuth.ts'
import { USE_MOCK } from '../../config.ts'

/** Khung giao diện kiểu điện thoại cho người thuê tủ (thay test driver PowerShell khi demo). */
export function UserLayout() {
  const { me, logout } = useAuth()
  return (
    <div className="user-shell">
      <div className="phone-frame">
        <header className="user-head">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            Smart Locker
          </div>
          <button type="button" className="link-btn" onClick={() => void logout()}>
            Đăng xuất ({me?.username})
          </button>
        </header>
        <nav className="user-tabs" aria-label="Người thuê">
          <NavLink to="/u" end className="user-tab">
            Tìm tủ
          </NavLink>
          <NavLink to="/u/history" className="user-tab">
            Lịch sử
          </NavLink>
        </nav>
        {USE_MOCK && <div className="mock-banner small">Dữ liệu giả, không có giao dịch thật.</div>}
        <div className="user-body">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
