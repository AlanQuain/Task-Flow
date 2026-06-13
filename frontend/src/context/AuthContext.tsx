import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { api, clearToken, getToken, setToken } from '../api'
import type { Role, User } from '../types'

interface AuthContextValue {
  user: User | null
  initializing: boolean
  login: (account: string, password: string) => Promise<void>
  register: (
    username: string,
    email: string,
    password: string,
    role: Role
  ) => Promise<{ pending: boolean; message: string }>
  refreshUser: () => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    let cancelled = false
    if (!getToken()) {
      setInitializing(false)
      return
    }
    api
      .me()
      .then((u) => {
        if (!cancelled) setUser(u)
      })
      .catch(() => {
        if (!cancelled) clearToken()
      })
      .finally(() => {
        if (!cancelled) setInitializing(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('taskflow:auth-expired', onExpired)
    return () => window.removeEventListener('taskflow:auth-expired', onExpired)
  }, [])

  const login = useCallback(async (account: string, password: string) => {
    const res = await api.login(account, password)
    setToken(res.access_token)
    setUser(res.user)
  }, [])

  const register = useCallback(
    async (username: string, email: string, password: string, role: Role) => {
      const res = await api.register({ username, email, password, role })
      if (res.pending || !res.access_token || !res.user) {
        // 需审批：不登录，返回提示给调用方展示
        return { pending: true, message: res.message }
      }
      setToken(res.access_token)
      setUser(res.user)
      return { pending: false, message: res.message }
    },
    []
  )

  const refreshUser = useCallback(async () => {
    const u = await api.me()
    setUser(u)
  }, [])

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, initializing, login, register, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return ctx
}
