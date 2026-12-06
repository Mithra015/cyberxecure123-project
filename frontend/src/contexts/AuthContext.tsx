import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api, clearSession, getStoredToken, getStoredUser, storeSession } from '../lib/api'
import { errorMessage } from '../lib/utils'
import type { Role, User } from '../types/api'

interface AuthContextValue {
  user: User | null
  token: string | null
  initializing: boolean
  login: (username: string, password: string) => Promise<User>
  register: (body: {
    username: string
    email: string
    full_name: string
    password: string
  }) => Promise<User>
  logout: () => void
  refreshUser: () => Promise<void>
  updateUser: (user: User) => void
  canWrite: boolean
  isAdmin: boolean
  hasRole: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken())
  const [user, setUser] = useState<User | null>(() => getStoredUser())
  const [initializing, setInitializing] = useState<boolean>(() => Boolean(getStoredToken()))
  const validated = useRef(false)

  const logout = useCallback(() => {
    clearSession()
    setToken(null)
    setUser(null)
  }, [])

  const updateUser = useCallback((nextUser: User) => {
    setUser(nextUser)
    const current = getStoredToken()
    if (current) storeSession(current, nextUser)
  }, [])

  useEffect(() => {
    const handler = () => logout()
    window.addEventListener('cyberguard:session-expired', handler)
    return () => window.removeEventListener('cyberguard:session-expired', handler)
  }, [logout])

  useEffect(() => {
    if (!token) {
      setInitializing(false)
      validated.current = true
      return
    }
    if (validated.current && user) {
      setInitializing(false)
      return
    }
    let cancelled = false
    setInitializing(true)
    api
      .me()
      .then((profile) => {
        if (cancelled) return
        setUser(profile)
        storeSession(token, profile)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.message.includes('reach')) {
          // Keep the cached session when the backend is temporarily unreachable.
          setUser(getStoredUser())
        } else {
          logout()
        }
      })
      .finally(() => {
        if (!cancelled) {
          setInitializing(false)
          validated.current = true
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const login = useCallback(async (username: string, password: string) => {
    const response = await api.login(username, password)
    storeSession(response.access_token, response.user)
    setToken(response.access_token)
    setUser(response.user)
    validated.current = true
    return response.user
  }, [])

  const register = useCallback(
    async (body: { username: string; email: string; full_name: string; password: string }) => {
      const response = await api.register(body)
      storeSession(response.access_token, response.user)
      setToken(response.access_token)
      setUser(response.user)
      validated.current = true
      return response.user
    },
    [],
  )

  const refreshUser = useCallback(async () => {
    try {
      const profile = await api.me()
      setUser(profile)
      const current = getStoredToken()
      if (current) storeSession(current, profile)
    } catch (error) {
      throw new Error(errorMessage(error))
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      initializing,
      login,
      register,
      logout,
      refreshUser,
      updateUser,
      canWrite: user ? user.role === 'admin' || user.role === 'analyst' : false,
      isAdmin: user?.role === 'admin',
      hasRole: (...roles: Role[]) => Boolean(user && roles.includes(user.role)),
    }),
    [user, token, initializing, login, register, logout, refreshUser, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
