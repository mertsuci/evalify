import Head from 'next/head'
import React, { useState } from 'react'
import { useRouter } from 'next/router'

const ROLES = [
  { value: 'participant', label: 'Participant' },
  { value: 'researcher', label: 'Researcher' },
  { value: 'reviewer', label: 'Reviewer' },
  { value: 'project_manager', label: 'Project Manager' },
]
const BACKEND_ROLE_FIELD = 'role' as const
// Simple mock register to simulate API
const mockRegister = (data: any) => {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      // simulate success when email doesn't include 'fail'
      if (data.email.includes('fail')) {
        reject({ message: 'Registration failed due to server error' })
      } else {
        resolve({ message: 'Registered successfully' })
      }
    }, 800)
  })
}

export default function RegisterPage() {
  const router = useRouter()
  const [first_name, setFirstName] = useState('')
  const [last_name, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm_password, setConfirmPassword] = useState('')
  const [role, setRole] = useState('')
  const [organization, setOrganization] = useState('')
  // role removed per request
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const validate = () => {
    if (!first_name.trim() || !last_name.trim()) {
      setError('Please provide your first and last name.')
      return false
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setError('Please enter a valid email address.')
      return false
    }
    // Remove password length check since we'll use default
    if (password && password !== confirm_password) {
      setError('Passwords do not match.')
      return false
    }
    if (!role) {
      setError('Please select a role.')
      return false
    }
    return true
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setError('')
    if (!validate()) return

    // Set default password if either field is empty
    const submittedPassword = password || '12345678'
    const submittedConfirmPassword = confirm_password || '12345678'

    setLoading(true)
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

      const payload: Record<string, any> = {
        first_name,
        last_name,
        email,
        password: submittedPassword,
        confirm_password: submittedConfirmPassword,
        organization,
        [BACKEND_ROLE_FIELD]: role,
      }

      const res = await fetch(`${base}/api/auth/register/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Cookie tabanlı oturum/CSRF kullanıyorsan aktif et:
        // credentials: 'include',
        body: JSON.stringify(payload),
      })

      // Başarı: bazı backend'ler 201, bazıları 204 döndürebilir
      if (res.status === 201 || res.status === 204) {
        router.push({ pathname: '/', query: { registered: '1' } })
        return
      }

      // Hata: JSON olmayabilir, sırayla dene
      let errorText = `Registration failed (${res.status})`
      try {
        const data = await res.json()
        errorText = data.detail || JSON.stringify(data)
      } catch {
        try { errorText = await res.text() } catch {}
      }

      if (res.status === 400) {
        setError(errorText)
      } else if (res.status === 409) {
        setError(errorText || 'Email already registered')
      } else {
        setError(errorText || 'Server error')
      }

    } catch (err: any) {
      setError(err?.message || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }


  return (
    <div style={styles.fullPageContainer} className="auth-page">
      <Head>
        <title>Evalify - Register</title>
      </Head>

      <main style={styles.mainContainer}>
        <div style={styles.card}>
          <h1 style={styles.header}>Create an account</h1>
          <p style={styles.subHeader}>Fill in your details to register.</p>

          <form onSubmit={handleSubmit} style={styles.form}>
            <div style={styles.row}>
              <div style={{ flex: 1, marginRight: 8 }}>
                <label style={styles.label}>First name</label>
                <input value={first_name} onChange={(e) => setFirstName(e.target.value)} style={styles.input} required />
              </div>
              <div style={{ flex: 1, marginLeft: 8 }}>
                <label style={styles.label}>Last name</label>
                <input value={last_name} onChange={(e) => setLastName(e.target.value)} style={styles.input} required />
              </div>
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={styles.input} required />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={styles.input} />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Confirm Password</label>
              <input type="password" value={confirm_password} onChange={(e) => setConfirmPassword(e.target.value)} style={styles.input} />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Role</label>
              <select value={role} onChange={(e) => setRole(e.target.value)} style={styles.input} required>
                <option value="">-- Select Role --</option>
                {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Organization (optional)</label>
              <input value={organization} onChange={(e) => setOrganization(e.target.value)} style={styles.input} />
            </div>

            {/* role removed */}

            {error && <p style={styles.error}>{error}</p>}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={loading} style={buttonStyles.primary}>
                {loading ? 'Creating account...' : 'Create account'}
              </button>
              <button type="button" disabled={loading} onClick={() => router.push('/')} style={buttonStyles.secondary}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

// Reuse basic styles from login page
const styles: { [k: string]: React.CSSProperties } = {
  fullPageContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'var(--bg)',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  mainContainer: { width: '100%', maxWidth: 900, padding: 16 },
  card: {
    backgroundColor: 'var(--panel-bg)',
    padding: '32px',
    borderRadius: 12,
    boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
    maxWidth: '640px',
    margin: '40px auto',
  },
  header: { color: 'var(--text)', fontSize: 22, margin: 0, fontWeight: 800 },
  subHeader: { color: 'var(--muted)', marginBottom: 18 },
  form: { marginTop: 12 },
  row: { display: 'flex', gap: 8, marginBottom: 12 },
  inputGroup: { marginBottom: 12 },
  label: { display: 'block', marginBottom: 6, fontWeight: 600, color: 'var(--text)' },
  input: { background: 'var(--panel-bg)', color: 'var(--text)', width: '100%', padding: 10, borderRadius: 8, border: '1px solid var(--border)' },
  error: { color: 'var(--danger-text)', backgroundColor: 'var(--danger-bg)', padding: 10, borderRadius: 8, marginBottom: 12 },
}

const buttonStyles = {
  primary: {
    width: '100%',
    padding: '12px',
    backgroundColor: 'var(--primary)',
    color: 'white',
    border: 'none',
    borderRadius: 8,
    fontWeight: 700,
    cursor: 'pointer',
    marginTop: 8,
  } as React.CSSProperties,
  secondary: {
    padding: '12px',
    backgroundColor: 'transparent',
    color: 'var(--primary)',
    border: '1px solid var(--primary)',
    borderRadius: 8,
    fontWeight: 700,
    cursor: 'pointer',
    marginTop: 8,
  } as React.CSSProperties,
}
