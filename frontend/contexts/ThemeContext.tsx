import React, { createContext, useContext, useState, useEffect } from 'react'

type Theme = 'light' | 'dark'

type ThemeContextType = {
  theme: Theme
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export const ThemeProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  // Get initial theme synchronously
  const getInitialTheme = (): Theme => {
    if (typeof window === 'undefined') return 'light' // SSR default
    try {
      const saved = localStorage.getItem('theme') as Theme | null
      return saved || 'light'
    } catch {
      return 'light'
    }
  }

  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    // Set the data-theme attribute immediately
    document.documentElement.setAttribute('data-theme', theme)
    
    // Save to localStorage if it changed
    try {
      localStorage.setItem('theme', theme)
    } catch {}
  }, [theme])

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light'
    setTheme(newTheme)
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider')
  return ctx
}