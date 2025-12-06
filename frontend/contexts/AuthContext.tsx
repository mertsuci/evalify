import React, { createContext, useContext, useState, useMemo, useEffect } from 'react'

type AuthUser = {
  first_name: string
  last_name: string
  role: string
  email: string
  organization: string
  password?: string  // ⚠ sadece geçici olarak tut, localStorage'a yazma
} | null

type AuthContextType = {
  user: AuthUser
  setUser: (u: AuthUser) => void
  updateUser: (partial: Partial<AuthUser>) => void
  clearUser: () => void
  isAuthenticated: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [user, setUser] = useState<AuthUser>(null)

  useEffect(() => {
    const userId = localStorage.getItem('userId')
    if (userId) {
      const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
      fetch(`${API}/api/auth/users/me/`, {
        headers: { 'X-User-Id': userId }
      })
      .then(res => {
        if (res.ok) return res.json()
        throw new Error('Failed to fetch user')
      })
      .then(userData => {
         setUser(userData)
      })
      .catch(() => {
        localStorage.removeItem('userId')
        setUser(null)
      })
    }
  }, [])

  const updateUser = (partial: Partial<AuthUser>) => {
    setUser((prev) => prev ? { ...prev, ...partial } : (partial as AuthUser))
  }

  const value = useMemo(
    () => ({
      user,
      setUser,
      updateUser,
      clearUser: () => setUser(null),
      isAuthenticated: !!user,
    }),
    [user]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
