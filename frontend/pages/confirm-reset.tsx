import Head from 'next/head'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Image from 'next/image'
import logo from '../Images/Logo.png'

export default function ConfirmResetPage() {
  const router = useRouter()
  const { email: qEmail, username: qUsername } = router.query
  const [username, setUsername] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [usernameLocked, setUsernameLocked] = useState(false)

  useEffect(() => {
    // when router query is ready, prefill username from query params if available
    if (!router.isReady) return
    if (typeof qUsername === 'string' && qUsername.trim()) {
      setUsername(qUsername)
      setUsernameLocked(true)
      return
    }
    if (typeof qEmail === 'string' && qEmail.includes('@')) {
      const derived = qEmail.split('@')[0]
      setUsername(derived)
      setUsernameLocked(true)
    }
  }, [router.isReady, qEmail, qUsername])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!code.trim()) return setError('Please enter the confirmation code.')
    if (!username.trim()) return setError('Please enter your username.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    if (password !== password2) return setError('Passwords do not match.')

    setLoading(true)
    (async () => {
      try {
        const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
        const res = await fetch(`${base}/api/auth/password-reset/confirm/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, code, new_password: password })
        })
        if (res.ok) {
          alert('Password has been reset. You can now sign in.')
          router.push('/')
        } else {
          const d = await res.json().catch(() => null)
          setError(d?.detail || `Reset failed (${res.status})`)
        }
      } catch (e: any) {
        setError(e?.message || 'Reset failed')
      } finally {
        setLoading(false)
      }
    })()
  }

  return (
    <div style={styles.fullPageContainer}>
      <Head>
        <title>Evalify - Confirm Reset</title>
      </Head>

      <main style={styles.mainContainer}>
        <div style={styles.card}>
          <div style={{ textAlign: 'center', marginBottom: 8 }}>
            <Image src={logo} alt="Evalify" width={140} height={70} />
          </div>

          <h2 style={{ marginTop: 0 }}>Enter confirmation code</h2>
          <p style={{ color: '#718096' }}>We sent a confirmation code to <strong>{qEmail || 'your email'}</strong>. Enter it below along with your username and new password.</p>

          <form onSubmit={handleSubmit} style={{ width: '100%' }}>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>Confirmation code</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} style={styles.input} placeholder="123456" />

            <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>Username</label>
            <input value={username} onChange={(e) => setUsername(e.target.value)} style={styles.input} placeholder="your-username" disabled={usernameLocked} />
            {usernameLocked && <div style={{ fontSize: 12, color: '#718096', marginBottom: 8 }}>Username is pre-filled and cannot be changed on this page.</div>}

            <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>New password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={styles.input} placeholder="New password" />

            <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>Confirm new password</label>
            <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} style={styles.input} placeholder="Repeat new password" />

            {error && <div style={{ color: '#c53030', marginBottom: 8 }}>{error}</div>}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={loading} style={{ ...buttonStyles.primary, flex: 1 }}>{loading ? 'Submitting...' : 'Submit'}</button>
              <button type="button" onClick={() => router.push('/')} style={{ ...buttonStyles.secondary, flex: 1 }}>Cancel</button>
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
    backgroundColor: '#eef1f6',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  mainContainer: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: 'white',
    padding: '30px',
    borderRadius: 12,
    boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
    width: '100%',
    maxWidth: 420,
  },
  input: {
    width: '100%',
    padding: 12,
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    marginBottom: 12,
    boxSizing: 'border-box',
  },
}

const buttonStyles = {
  primary: {
    width: '100%',
    padding: '12px',
    backgroundColor: '#3182ce',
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
    color: '#3182ce',
    border: '1px solid #3182ce',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '600',
    marginTop: '8px',
  } as React.CSSProperties,
}
