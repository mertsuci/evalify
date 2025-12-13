import React, { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useRouter } from 'next/router'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const ME_ENDPOINT = '/api/auth/users/me/'
const DELETE_USER_ENDPOINT = '/api/auth/users/me/delete/'

const getToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

const extractErrorMessage = async (res: Response) => {
  try {
    const data = await res.json()
    if (typeof data === 'string') return data
    if (data?.detail) return data.detail
    const parts: string[] = []
    Object.entries(data || {}).forEach(([k, v]) => {
      if (Array.isArray(v)) parts.push(`${k}: ${v.join(', ')}`)
      else if (typeof v === 'string') parts.push(`${k}: ${v}`)
    })
    return parts.join(' | ') || `(${res.status})`
  } catch {
    try { return await res.text() } catch { return `(${res.status})` }
  }
}

type Props = {
  onSaved?: () => void
  onCancel?: () => void
}

export default function UpdateProfilePanel({ onSaved, onCancel }: Props) {
  const router = useRouter()
  const { user, updateUser } = useAuth()

  const [first_name, setFirstName] = useState('')
  const [last_name, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [organization, setOrganization] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // populate from context or fetch /me if context missing
  useEffect(() => {
    if (user) {
      setFirstName(user.first_name ?? '')
      setLastName(user.last_name ?? '')
      setEmail(user.email ?? '')
      setOrganization(user.organization ?? '')
      return
    }

    const token = getToken()
    if (!token) return

    ;(async () => {
      setLoading(true)
      try {
        const res = await fetch(`${API}${ME_ENDPOINT}`, {
          headers: { 'X-User-Id': token }
        })
        if (res.ok) {
          const data = await res.json()
          updateUser?.({
            first_name: data.first_name,
            last_name: data.last_name,
            email: data.email,
            organization: data.organization,
            role: data.role,
          })
          setFirstName(data.first_name ?? '')
          setLastName(data.last_name ?? '')
          setEmail(data.email ?? '')
          setOrganization(data.organization ?? '')
        } else {
          const msg = await extractErrorMessage(res)
          setError(msg)
        }
      } catch (e: any) {
        setError(e?.message || 'Failed to load profile')
      } finally {
        setLoading(false)
      }
    })()
  }, [user, updateUser])

  const handleSave = async () => {
    const token = getToken()
    if (!token) { alert('Not authenticated'); return }
    setSaving(true)
    setError(null)

    const payload = {
      email,
      first_name: first_name,
      last_name: last_name,
      organization,
    }

    try {
      const res = await fetch(`${API}${ME_ENDPOINT}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token,
        },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const updated = await res.json().catch(() => payload)
        updateUser?.({
          first_name: updated.first_name ?? first_name,
          last_name: updated.last_name ?? last_name,
          email: updated.email ?? email,
          organization: updated.organization ?? organization,
        })
        alert('Profile updated successfully.')
        onSaved?.()
        return
      }

      const msg = await extractErrorMessage(res)
      setError(msg)
      alert('Update failed: ' + msg)
    } catch (e: any) {
      setError(e?.message || 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete your account? This action cannot be undone.')) return
    const token = getToken()
    if (!token) { alert('Not authenticated'); return }
    try {
      const res = await fetch(`${API}${DELETE_USER_ENDPOINT}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'X-User-Id': token },
        body: JSON.stringify({ email }),
      })
      if (res.ok || res.status === 204) {
        try {
          localStorage.removeItem('userId'); localStorage.removeItem('refreshToken'); localStorage.removeItem('userEmail')
        } catch {}
        alert('Your account has been deleted successfully.');
        // navigate home
        window.location.href = '/'
      } else {
        const msg = await extractErrorMessage(res)
        alert('Delete failed: ' + msg)
      }
    } catch (e: any) {
      alert('Delete failed: ' + (e?.message || 'unknown'))
    }
  }

  if (loading) return <div>Loading profile…</div>

  return (
    <div>
      {error && <div style={{ color: 'var(--danger-text)', background: 'var(--danger-bg)', padding: 8, borderRadius: 6 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <div style={{ flex: 1 }}>
          <label>First name</label>
          <input value={first_name} onChange={(e) => setFirstName(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
        </div>
        <div style={{ flex: 1 }}>
          <label>Last name</label>
          <input value={last_name} onChange={(e) => setLastName(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
      </div>

      <div style={{ marginTop: 12 }}>
        <label>Organization</label>
        <input value={organization} onChange={(e) => setOrganization(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
        <button onClick={handleSave} disabled={saving} style={{ padding: '10px 14px', background: 'var(--primary-dark)', color: 'white', border: 'none', borderRadius: 6 }}>{saving ? 'Saving…' : 'Save'}</button>
        <button onClick={() => onCancel?.()} style={{ padding: '10px 14px',color: 'white', borderRadius: 6 }}>Cancel</button>
        <button onClick={handleDelete} style={{ padding: '10px 14px', borderRadius: 6, color: 'var(--danger-text)', border: '1px solid var(--danger-border)' }}>Delete account</button>
      </div>
    </div>
  )
}
