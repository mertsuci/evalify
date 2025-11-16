import React, { useState } from 'react'
import { useStudies } from '../contexts/StudiesContext'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
}

type Props = {
  onCancel?: () => void
  onCreated?: (created: any) => void
}

export default function CreateStudyPanel({ onCancel, onCreated }: Props) {
  const { setStudies } = useStudies()
  const { addNotification } = useNotification()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  const handleCreate = async () => {
    if (saving) return
    if (!title.trim()) { addNotification('Please provide a title', 'error'); return }
    const token = getAuthToken()
    if (!token) { addNotification('You must be logged in', 'error'); return }
    setSaving(true)
    
    try {
      const res = await fetch(`${API}/api/projects/`, {
        method: 'POST',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          title: title,
          description: description
        }),
      })
      if (!res.ok) {
        let m = `Create failed (${res.status})`
        try { const d = await res.json(); m = d.detail || JSON.stringify(d) } catch {}
        addNotification(m, 'error')
        setSaving(false)
        return
      }
      const created = await res.json().catch(() => null)
      // update global studies list (optimistic): fetch fresh list if setStudies expects full array
      try {
        // Prepend created study to existing studies safely
        setStudies(prev => [created, ...prev])
      } catch {}
      onCreated?.(created)
      setTitle('')
      setDescription('')
      addNotification('Study created successfully', 'success')
    } catch (e: any) {
      addNotification('Network error while creating study', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Title</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }} />
      </div>

      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Short Description</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }} />
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
  <button type="button" onClick={handleCreate} disabled={saving} style={{ padding: '8px 12px', background: '#B0003A', color: 'white', border: 'none', borderRadius: 8 }}>{saving ? 'Creating…' : 'Create Study'}</button>
  <button type="button" onClick={() => onCancel?.()} style={{ padding: '8px 12px', borderRadius: 8 }}>Cancel</button>
      </div>
    </div>
  )
}
