import Head from 'next/head'
import React, { useState } from 'react'
import { useRouter } from 'next/router'
import Image from 'next/image'
import logo from '../Images/Logo_black.png'
import { useNotification } from '../contexts/NotificationContext'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const { addNotification } = useNotification()
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
    try {
      console.log('Sending request to:', `${apiUrl}/api/auth/password-reset/request/`)
      const response = await fetch(`${apiUrl}/api/auth/password-reset/request/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        mode: 'cors',
        body: JSON.stringify({ email }),
      })
      console.log('Response status:', response.status)
      const data = await response.json()
      console.log('Response data:', data)
      if (response.ok) {
        setSuccess(true)
        setTimeout(() => router.push('/'), 2000)
      } else {
        alert(data.detail || 'Failed to send reset email')
      }
    } catch (error) {
      console.error('Network error:', error)
      alert(`Network error: ${error}`)
    } finally {
      setLoading(false)
      addNotification('Password reset email sent. Check your email for the reset link.', 'success')
      //TODO: Implement password reset request logic
      // redirect to confirmation page where user can enter code and new password
      router.push(`/confirm-reset?email=${encodeURIComponent(email)}`)
    }
  }

  return (
    <div style={styles.fullPageContainer} className="auth-page">
      <Head>
        <title>Evalify - Forgot Password</title>
      </Head>

      {success && (
        <div style={infoBoxStyles.container} role="status" aria-live="polite">
          <div style={infoBoxStyles.box}>
            Password reset email sent. Check your email for the reset link.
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
          <p style={{ color: 'var(--text)' }}>Enter your email address and we'll send a password reset link.</p>

          <form onSubmit={handleSubmit} style={{ width: '100%' }}>
            <label htmlFor="email" style={{ display: 'block', marginBottom: 8, fontWeight: 600, color: 'var(--text)' }}>Email address</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              placeholder="you@example.com"
              style={styles.input}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
              <button type="submit" disabled={loading} style={{ ...buttonStyles.primary, width: '80%', padding: '14px' }}>
                {loading ? 'Sending...' : 'Send reset link'}
              </button>

              <button type="button" onClick={() => router.push('/')} style={{ ...buttonStyles.secondary, width: '80%' }}>
                Back
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

// reuse styles similar to index.tsx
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
  forgotLink: {
    display: 'block',
    marginTop: 8,
    background: 'transparent',
    border: 'none',
    color: 'var(--primary)',
    cursor: 'pointer',
    textAlign: 'center',
  } as React.CSSProperties,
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