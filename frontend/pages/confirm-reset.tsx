import Head from 'next/head'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Image from 'next/image'
import logo from '../Images/Logo.png'
import { useNotification } from '../contexts/NotificationContext'

export default function ConfirmResetPage() {
  const router = useRouter()
  const { token: qToken } = router.query
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const { addNotification } = useNotification()

  useEffect(() => {
    // when router query is ready, prefill token from query params
    if (!router.isReady) return
    if (typeof qToken === 'string' && qToken.trim()) {
      setToken(qToken)
    }
  }, [router.isReady, qToken])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!token.trim()) return setError('Invalid reset link.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    if (password !== password2) return setError('Passwords do not match.')

    setLoading(true)
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/auth/password-reset/confirm/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token, new_password: password }),
      })
      const data = await response.json()
      if (response.ok) {
        setSuccess(true)
        setTimeout(() => router.push('/'), 2000)
      } else {
        setError(data.detail || 'Failed to reset password')
      }
    } catch (error) {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
      addNotification('Password has been reset (mock). You can now sign in.', 'success')
      router.push('/')
    }
  }

  return (
    <div style={styles.fullPageContainer} className="auth-page">
      <Head>
        <title>Evalify - Confirm Reset</title>
      </Head>

      {success && (
        <div style={infoBoxStyles.container} role="status" aria-live="polite">
          <div style={infoBoxStyles.box}>
            Password has been reset successfully. You can now sign in.
            <button onClick={() => setSuccess(false)} style={infoBoxStyles.closeButton} aria-label="Dismiss">×</button>
          </div>
        </div>
      )}

      <main style={styles.mainContainer}>
        <div style={styles.card}>
          <div style={{ textAlign: 'center', marginBottom: 8 }}>
            <Image src={logo} alt="Evalify" width={140} height={70} />
          </div>

          <h2 style={{ marginTop: 0, color: 'var(--text)' }}>Reset your password</h2>
          <p style={{ color: 'var(--muted)' }}>Enter your new password below.</p>

          <form onSubmit={handleSubmit} style={{ width: '100%' }}>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 600, color: 'var(--text)' }}>New password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={styles.input} placeholder="New password" required />

            <label style={{ display: 'block', marginBottom: 8, fontWeight: 600, color: 'var(--text)' }}>Confirm new password</label>
            <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} style={styles.input} placeholder="Repeat new password" required />

            {error && <div style={{ color: 'var(--danger)', marginBottom: 8 }}>{error}</div>}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={loading} style={{ ...buttonStyles.primary, flex: 1 }}>{loading ? 'Resetting...' : 'Reset Password'}</button>
              <button type="button" onClick={() => router.push('/')} style={{ ...buttonStyles.secondary, color: 'white', flex: 1 }}>Cancel</button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

const styles: { [k: string]: React.CSSProperties } = {
  fullPageContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'var(--bg)',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  mainContainer: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: 'var(--panel-bg)',
    padding: '30px',
    borderRadius: 12,
    boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
    width: '100%',
    maxWidth: 420,
  },
  input: {
    width: '100%',
    padding: 12,
    border: '1px solid var(--border)',
    borderRadius: 8,
    marginBottom: 12,
    boxSizing: 'border-box',
    background: 'var(--panel-bg)',
    color: 'var(--text)',
  },
}

const buttonStyles = {
  primary: {
    width: '100%',
    padding: '12px',
    backgroundColor: 'var(--primary)',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '16px',
    fontWeight: '600',
    marginTop: '10px',
  } as React.CSSProperties,
  secondary: {
    width: '100%',
    padding: '10px',
    backgroundColor: 'transparent',
    color: 'var(--primary)',
    border: '1px solid var(--primary)',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '600',
    marginTop: '8px',
  } as React.CSSProperties,
}

const infoBoxStyles = {
  container: {
    position: 'fixed',
    top: 16,
    right: 16,
    zIndex: 9999,
  } as React.CSSProperties,
  box: {
    background: 'var(--info-bg)',
    color: 'var(--text)',
    padding: '10px 14px',
    borderRadius: 8,
    boxShadow: '0 6px 20px rgba(2,6,23,0.08)',
    fontSize: 13,
    position: 'relative',
  } as React.CSSProperties,
  closeButton: {
    position: 'absolute',
    right: 8,
    top: 6,
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    fontSize: 14,
    lineHeight: '14px',
  } as React.CSSProperties,
}
