import React, { createContext, useContext, useState, ReactNode } from 'react'

interface Notification {
  id: string
  message: string
  type: 'success' | 'error' | 'info'
}

interface NotificationContextType {
  notifications: Notification[]
  addNotification: (message: string, type: 'success' | 'error' | 'info') => void
  removeNotification: (id: string) => void
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined)

export const useNotification = () => {
  const context = useContext(NotificationContext)
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider')
  }
  return context
}

export const NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<Notification[]>([])

  const addNotification = (message: string, type: 'success' | 'error' | 'info') => {
    const id = Date.now().toString()
    setNotifications(prev => [...prev, { id, message, type }])
    // Auto remove after 5 seconds
    setTimeout(() => removeNotification(id), 5000)
  }

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }

  return (
    <NotificationContext.Provider value={{ notifications, addNotification, removeNotification }}>
      {children}
      <NotificationContainer />
    </NotificationContext.Provider>
  )
}

const NotificationContainer: React.FC = () => {
  const { notifications, removeNotification } = useNotification()

  return (
    <div style={{ position: 'fixed', top: 16, right: 16, zIndex: 9999 }}>
      {notifications.map(notification => (
        <div
          key={notification.id}
          style={{
            background: notification.type === 'success' ? 'var(--success-bg)' : notification.type === 'error' ? 'var(--danger-bg)' : 'var(--info-bg)',
            color: notification.type === 'success' ? 'var(--success-text)' : notification.type === 'error' ? 'var(--danger-text)' : 'var(--info-text)',
            padding: '10px 14px',
            borderRadius: 8,
            boxShadow: '0 6px 20px rgba(2,6,23,0.08)',
            fontSize: 13,
            position: 'relative',
            marginBottom: 8,
            maxWidth: 300,
          }}
        >
          {notification.message}
          <button
            onClick={() => removeNotification(notification.id)}
            style={{
              position: 'absolute',
              right: 8,
              top: 6,
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              fontSize: 14,
              lineHeight: '14px',
            }}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}