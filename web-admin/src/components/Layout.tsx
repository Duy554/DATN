import { NavLink, Outlet } from 'react-router'
import type { Role } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import { USE_MOCK } from '../config.ts'

interface NavItem {
  to: string
  label: string
  roles: Role[]
}

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Tổng quan', roles: ['STAFF', 'ADMIN'] },
  { to: '/monitor', label: 'Giám sát', roles: ['STAFF', 'ADMIN'] },
  { to: '/payments', label: 'Thanh toán', roles: ['STAFF', 'ADMIN'] },
  { to: '/admin/users', label: 'Người dùng', roles: ['ADMIN'] },
  { to: '/admin/audit', label: 'Nhật ký kiểm toán', roles: ['ADMIN'] },
]

export function Layout() {
  const { me, logout } = useAuth()
  if (!me) return null
  const items = NAV.filter((item) => item.roles.includes(me.role))

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Smart Locker
        </div>
        <nav className="nav" aria-label="Điều hướng chính">
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} className="nav-link">
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="who">
          <div className="who-name">{me.username}</div>
          <span className={`pill ${me.role === 'ADMIN' ? 'p-acc' : 'p-idle'}`}>{me.role}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void logout()}>
            Đăng xuất
          </button>
        </div>
      </aside>
      <main className="main">
        {USE_MOCK && (
          <div className="mock-banner">
            Bản xem trước dùng dữ liệu giả. Không có thiết bị, backend hay giao dịch thật phía sau.
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
