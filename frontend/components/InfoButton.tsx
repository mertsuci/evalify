import React, { useState, useRef, useEffect } from 'react'

interface InfoButtonProps {
  title?: string;
  content: string | React.ReactNode;
  position?: 'left' | 'right' | 'center';
}

export default function InfoButton({ title = 'Information', content, position = 'right' }: InfoButtonProps) {
  const [showInfo, setShowInfo] = useState(false)
  const infoRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (infoRef.current && !infoRef.current.contains(event.target as Node)) {
        setShowInfo(false)
      }
    }

    if (showInfo) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showInfo])

  const getPopupPosition = () => {
    switch (position) {
      case 'left':
        return { right: '100%', marginRight: '8px' }
      case 'center':
        return { left: '50%', transform: 'translateX(-50%)' }
      case 'right':
      default:
        return { left: '100%', marginLeft: '8px' }
    }
  }

  return (
    <div ref={infoRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        onClick={() => setShowInfo(!showInfo)}
        style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          border: '2px solid var(--border)',
          background: 'var(--bg)',
          color: 'var(--text)',
          fontSize: 14,
          fontWeight: 700,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'all 0.2s ease',
          boxShadow: showInfo ? '0 0 0 3px rgba(59, 130, 246, 0.1)' : 'none',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--primary-bg)'
          e.currentTarget.style.borderColor = 'var(--primary)'
          e.currentTarget.style.color = 'var(--primary)'
        }}
        onMouseLeave={(e) => {
          if (!showInfo) {
            e.currentTarget.style.background = 'var(--bg)'
            e.currentTarget.style.borderColor = 'var(--border)'
            e.currentTarget.style.color = 'var(--text)'
          }
        }}
        title="Click for information"
      >
        ?
      </button>

      {showInfo && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            ...getPopupPosition(),
            background: 'var(--panel-bg)',
            border: '2px solid var(--primary)',
            borderRadius: 12,
            padding: 20,
            minWidth: 300,
            maxWidth: 400,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
            zIndex: 1000,
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
            <h4 style={{ 
              margin: 0, 
              fontSize: 16, 
              fontWeight: 700,
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              <span style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14,
              }}>ℹ️</span>
              {title}
            </h4>
            <button
              onClick={() => setShowInfo(false)}
              style={{
                background: 'none',
                border: 'none',
                fontSize: 20,
                cursor: 'pointer',
                color: 'var(--text)',
                opacity: 0.6,
                padding: 0,
                width: 24,
                height: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '50%',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.opacity = '1'
                e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.opacity = '0.6'
                e.currentTarget.style.background = 'none'
              }}
            >
              ×
            </button>
          </div>
          <div style={{ 
            fontSize: 14, 
            lineHeight: 1.6, 
            color: 'var(--text)',
          }}>
            {content}
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(-4px) ${position === 'center' ? 'translateX(-50%)' : ''};
          }
          to {
            opacity: 1;
            transform: translateY(0) ${position === 'center' ? 'translateX(-50%)' : ''};
          }
        }
      `}</style>
    </div>
  )
}
