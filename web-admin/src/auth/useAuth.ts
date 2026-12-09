import { useContext } from 'react'
import { AuthContext, type AuthState } from './context.ts'
import type { Role } from '../api/types.ts'

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth phải được dùng bên trong AuthProvider')
  return ctx
}

export function homeFor(role: Role): string {
  return role === 'USER' ? '/u' : '/dashboard'
}
