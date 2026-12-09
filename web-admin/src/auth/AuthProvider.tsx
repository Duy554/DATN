import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client.ts'
import type { Me } from '../api/types.ts'
import { AuthContext } from './context.ts'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  useEffect(() => {
    let active = true
    api
      .get<Me>('/api/auth/me')
      .then((res) => active && setMe(res.data))
      .catch(() => active && setMe(null))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    // Lấy cookie XSRF-TOKEN trước, nếu thiếu thì POST login bị 403 (Hình 4.11)
    await api.get('/api/auth/csrf')
    const { data } = await api.post<Me>('/api/auth/login', { username, password })
    setMe(data)
    return data
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout')
    } finally {
      setMe(null)
      queryClient.clear()
    }
  }, [queryClient])

  const value = useMemo(() => ({ me, loading, login, logout }), [me, loading, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
