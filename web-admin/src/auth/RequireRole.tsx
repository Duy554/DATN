import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { Role } from '../api/types.ts'
import { homeFor, useAuth } from './useAuth.ts'

/**
 * Ẩn màn hình theo vai trò. Đây chỉ là lớp giao diện: backend vẫn kiểm tra quyền với từng request
 * (mục 3.3.3).
 */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { me, loading } = useAuth()
  const location = useLocation()

  if (loading) return <div className="page-state">Đang kiểm tra phiên đăng nhập…</div>
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!roles.includes(me.role)) return <Navigate to={homeFor(me.role)} replace />
  return <>{children}</>
}

export function HomeRedirect() {
  const { me, loading } = useAuth()
  if (loading) return null
  return <Navigate to={me ? homeFor(me.role) : '/login'} replace />
}
