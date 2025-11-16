import Head from 'next/head'
import React, { useState } from 'react'
import { useRouter } from 'next/router'
import Image from 'next/image'
import logo from '../Images/Logo.png'
import { useNotification } from '../contexts/NotificationContext'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const { addNotification } = useNotification()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    // Mock send
    setTimeout(() => {
      setLoading(false)
      addNotification('Password reset email sent. Check your email for the reset link.', 'success')
      //TODO: Implement password reset request logic
      // redirect to confirmation page where user can enter code and new password
      router.push(`/confirm-reset?email=${encodeURIComponent(email)}`)
    }, 1000)
  }

  return (
    <div style={styles.fullPageContainer}>
      <Head>
        <title>Evalify - Forgot Password</title>
      </Head>

      <main style={styles.mainContainer}>
        <div style={styles.card}>
          <div style={{ textAlign: 'center', marginBottom: 8 }}>
            <Image src={logo} alt="Evalify" width={140} height={70} />
          </div>
          <h2 style={{ marginTop: 0 }}>Reset your password</h2>
          <p style={{ color: '#718096' }}>Enter your email address and we'll send a password reset link.</p>

          <form onSubmit={handleSubmit} style={{ width: '100%' }}>
            <label htmlFor="email" style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>Email address</label>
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
  forgotLink: {
    display: 'block',
    marginTop: 8,
    background: 'transparent',
    border: 'none',
    color: '#3182ce',
    cursor: 'pointer',
    textAlign: 'center',
  } as React.CSSProperties,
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