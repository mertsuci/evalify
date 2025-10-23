import React, { useState } from 'react'
import { useStudies } from '../contexts/StudiesContext'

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
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)

  const handlePickFiles = (filesList: FileList | null) => {
    if (!filesList) return
    setFiles(prev => [...prev, ...Array.from(filesList)])
  }

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const picked = Array.from(e.dataTransfer.files || [])
    if (picked.length) setFiles(prev => [...prev, ...picked])
  }

  const handleCreate = async () => {
    if (saving) return
    if (!title.trim()) { alert('Please provide a title'); return }
    const token = getAuthToken()
    if (!token) { alert('You must be logged in'); return }
    setSaving(true)
    
    const fd = new FormData()
    fd.append('title', title)
    fd.append('description', description)
    
    // Add each file with metadata
    files.forEach((file, index) => {
      fd.append(`artifacts`, file)
      fd.append(`artifact_metadata`, JSON.stringify({
        title: file.name,
        file_size: file.size,
        mime_type: file.type,
        type: 'source_code', // You might want to detect this based on file extension
        description: `Uploaded as part of study: ${title}`
      }))
    })

    try {
      const res = await fetch(`${API}/api/projects/`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) {
        let m = `Create failed (${res.status})`
        try { const d = await res.json(); m = d.detail || JSON.stringify(d) } catch {}
        alert(m)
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
      setFiles([])
      alert('Study created successfully')
    } catch (e: any) {
      alert('Network error while creating study')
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

      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Import Artifacts</label>
        <div onDragOver={(e) => e.preventDefault()} onDrop={handleDropFiles} onClick={() => document.getElementById('create-artifact-upload')?.click()} style={{ border: '2px dashed var(--menu-bg)', borderRadius: 8, padding: 24, textAlign: 'center', background: 'var(--menu-bg)', cursor: 'pointer' }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>📁</div>
          <div style={{ color: '#57606a', marginBottom: 8 }}>Drag and drop files here or click to browse</div>
          <input id="create-artifact-upload" type="file" multiple style={{ display: 'none' }} onChange={(e) => handlePickFiles(e.target.files)} />
        </div>
        {files.length > 0 && (
          <ul style={{ marginTop: 8, fontSize: 13, color: '#57606a' }}>
            {files.map((f, i) => <li key={i}>{f.name}</li>)}
          </ul>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
  <button type="button" onClick={handleCreate} disabled={saving} style={{ padding: '8px 12px', background: '#B0003A', color: 'white', border: 'none', borderRadius: 8 }}>{saving ? 'Creating…' : 'Create Study'}</button>
  <button type="button" onClick={() => onCancel?.()} style={{ padding: '8px 12px', borderRadius: 8 }}>Cancel</button>
      </div>
    </div>
  )
}
