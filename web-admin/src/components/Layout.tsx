import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import type { Role } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import { USE_MOCK } from '../config.ts'
import { Icon, type IconName } from './Icon.tsx'

interface NavItem {
  to: string
  label: string
  icon: IconName
  roles: Role[]
}

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Tổng quan', icon: 'dashboard', roles: ['STAFF', 'ADMIN'] },
  { to: '/monitor', label: 'Giám sát', icon: 'monitor', roles: ['STAFF', 'ADMIN'] },
  { to: '/rentals', label: 'Tra cứu phiên thuê', icon: 'rentals', roles: ['STAFF', 'ADMIN'] },
  { to: '/payments', label: 'Thanh toán', icon: 'payments', roles: ['STAFF', 'ADMIN'] },
  { to: '/comm', label: 'Truyền thông', icon: 'comm', roles: ['STAFF', 'ADMIN'] },
  { to: '/admin/users', label: 'Người dùng', icon: 'users', roles: ['ADMIN'] },
  { to: '/admin/audit', label: 'Nhật ký kiểm toán', icon: 'audit', roles: ['ADMIN'] },
]

const SIDEBAR_KEY = 'smartlocker-sidebar'
const BANNER_KEY = 'smartlocker-mock-banner'

function readPref(key: string, storage: () => Storage): string | null {
  try {
    return storage().getItem(key)
  } catch {
    return null
  }
}

function writePref(key: string, value: string, storage: () => Storage) {
  try {
    storage().setItem(key, value)
  } catch {
    // trình duyệt chặn lưu trữ: bỏ qua, chỉ không nhớ được lựa chọn
  }
}

export function Layout() {
  const { me, logout } = useAuth()
  const [collapsed, setCollapsed] = useState(() => readPref(SIDEBAR_KEY, () => localStorage) === 'collapsed')
  const [bannerHidden, setBannerHidden] = useState(() => readPref(BANNER_KEY, () => sessionStorage) === 'hidden')

  useEffect(() => {
    writePref(SIDEBAR_KEY, collapsed ? 'collapsed' : 'expanded', () => localStorage)
  }, [collapsed])

  if (!me) return null
  const items = NAV.filter((item) => item.roles.includes(me.role))

  return (
    <div className={collapsed ? 'shell collapsed' : 'shell'}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span className="label">Smart Locker</span>
          </div>
          <button
            type="button"
            className="icon-btn collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            <Icon name="chevron-left" size={18} />
          </button>
        </div>
        <nav className="nav" aria-label="Điều hướng chính">
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} className="nav-link" title={collapsed ? item.label : undefined}>
              <Icon name={item.icon} />
              <span className="label">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="who">
          <span className="avatar" aria-hidden="true">
            {me.username.slice(0, 1).toUpperCase()}
          </span>
          <div className="who-text label">
            <div className="who-name">{me.username}</div>
            <span className={`pill ${me.role === 'ADMIN' ? 'p-acc' : 'p-idle'}`}>{me.role}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => void logout()}
            aria-label="Đăng xuất"
            title="Đăng xuất"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>
      <main className="main">
        {USE_MOCK && !bannerHidden && (
          <div className="mock-banner">
            <span>Bản xem trước dùng dữ liệu giả. Không có thiết bị, backend hay giao dịch thật phía sau.</span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Ẩn thông báo"
              onClick={() => {
                setBannerHidden(true)
                writePref(BANNER_KEY, 'hidden', () => sessionStorage)
              }}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
