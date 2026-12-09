import { createContext } from 'react'
import type { Me } from '../api/types.ts'

export interface AuthState {
  me: Me | null
  loading: boolean
  login: (username: string, password: string) => Promise<Me>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)
