import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../contexts/AuthContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const getToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

const extractErrorMessage = async (res: Response) => {
  try {
    const data = await res.json();
    if (typeof data === 'string') return data;
    if (data?.detail) return data.detail;
    const parts: string[] = [];
    Object.entries(data || {}).forEach(([k, v]) => {
      if (Array.isArray(v)) parts.push(`${k}: ${v.join(', ')}`);
      else if (typeof v === 'string') parts.push(`${k}: ${v}`);
    });
    return parts.join(' | ') || `(${res.status})`;
  } catch {
    try { return await res.text() } catch { return `(${res.status})` }
  }
}

type Props = {
  onCancel?: () => void;
  onSaved?: (user: any) => void;
}

export default function UpdateProfileForm({ onCancel, onSaved }: Props) {
  const router = useRouter()
  const { user, updateUser, clearUser } = useAuth()
  // studies context clear in case we need to remove session data after account deletion
  // lazily import to avoid circular issues
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { clear: clearStudies } = require('../contexts/StudiesContext').useStudies ? require('../contexts/StudiesContext').useStudies() : { clear: () => {} }

  const [first_name, setFirstName] = useState('')
  const [last_name, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [organization, setOrganization] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    setFirstName(user.first_name ?? '')
    setLastName(user.last_name ?? '')
    setEmail(user.email ?? '')
    setOrganization(user.organization ?? '')
  }, [user])

  const handleSave = async () => {
    const token = getToken();
    if (!token) {
      alert('You must be logged in to update your profile.')
      return
    }
    setSaving(true)
    setError(null)

    const payload = {
      email: email,
      first_name: first_name,
      last_name: last_name,
      organization,
    }

    try {
      const res = await fetch(`${API}/api/auth/users/me/`, {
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
          first_name:   updated.first_name ?? first_name,
          last_name:    updated.last_name  ?? last_name,
          email:        updated.email      ?? email,
          organization: updated.organization ?? organization,
        })
        onSaved?.(updated)
        alert('Profile updated successfully.')
        return
      }

      const msg = await extractErrorMessage(res)
      setError(`Update failed: ${msg}`)
      alert(`Update failed: ${msg}`)
    } catch (e: any) {
      const msg = e?.message || 'unknown'
      setError(`Update failed: ${msg}`)
      alert(`Update failed: ${msg}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete your account? This action cannot be undone.')) return;
    const token = getToken();
    if (!token) { alert('Not authenticated.'); return }

    try {
      // Try the common delete endpoint first, then fallback to the other path if needed.
      const endpoints = [`${API}/api/auth/users/me/delete/`, `${API}/api/auth/users/me/`]
      let success = false
      let lastRes: Response | null = null
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              'X-User-Id': token,
            },
            body: JSON.stringify({ email }),
          })
          lastRes = res
          if (res.ok || res.status === 204) { success = true; break }
          // if 404 try next
          if (res.status === 404) continue
        } catch (err) {
          // network error for this endpoint, try next
          lastRes = null
          continue
        }
      }

      if (success) {
        try {
          localStorage.removeItem('userId');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('userEmail');
        } catch {}
        // clear auth context and studies/session data
        try { clearUser?.() } catch {}
        try { clearStudies?.() } catch {}
        alert('Your account has been deleted successfully.')
        // redirect to login page
        router.replace('/');
        return
      }

      const msg = lastRes ? await extractErrorMessage(lastRes) : 'Unknown error'
      alert('Delete failed: ' + msg)
    } catch (e: any) {
      alert('Delete failed: ' + (e?.message || 'unknown'))
    }
  }

  return (
    <div>
      {error && <div style={{ color: 'var(--danger-text)', background: 'var(--danger-bg)', padding: 10, borderRadius: 8, marginTop: 12 }}>{error}</div>}

      <div style={{ marginTop: 12 }}>
        <label>First name</label>
        <input value={first_name} onChange={(e) => setFirstName(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} autoComplete="given-name" />
      </div>

      <div style={{ marginTop: 12 }}>
        <label>Last name</label>
        <input value={last_name} onChange={(e) => setLastName(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} autoComplete="family-name" />
      </div>

      <div style={{ marginTop: 12 }}>
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} autoComplete="email" />
      </div>

      <div style={{ marginTop: 12 }}>
        <label>Organization</label>
        <input value={organization} onChange={(e) => setOrganization(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} autoComplete="organization" />
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
        <button onClick={handleSave} disabled={saving} style={{ padding: '10px 14px', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 6 }}>{saving ? 'Saving…' : 'Save'}</button>
        <button onClick={() => onCancel?.()} style={{ padding: '10px 14px', borderRadius: 6, background: 'var(--panel-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}>Cancel</button>
        <button onClick={handleDelete} style={{ padding: '10px 14px', borderRadius: 6, color: 'var(--danger)', background: 'transparent', border: '1px solid var(--danger-border)' }}>Delete account</button>
      </div>
    </div>
  )
}
