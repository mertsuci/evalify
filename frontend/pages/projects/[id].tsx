import Head from 'next/head'
import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/router'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function ProjectDetail() {
  const router = useRouter()
  const { id } = router.query
  const [project, setProject] = useState<any | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [selectedArtifact, setSelectedArtifact] = useState<any | null>(null)
  const [artifactContent, setArtifactContent] = useState('')

  useEffect(() => {
    if (!id) return
    const fetchProject = async () => {
      setLoading(true)
      try {
        const res = await fetch(`${API}/api/projects/${id}/`)
        if (!res.ok) throw new Error(`Failed to load project (${res.status})`)
        const data = await res.json()
        setProject(data)
        setSelectedArtifact(data.artifacts && data.artifacts[0])
        setArtifactContent(data.artifacts && data.artifacts[0] && data.artifacts[0].content)
      } catch (e: any) {
        setError(e.message || 'Failed to load project')
      } finally {
        setLoading(false)
      }
    }
    fetchProject()
  }, [id])

  const handleInvite = async () => {
    if (!inviteEmail) return alert('Enter email to invite')
    try {
      const res = await fetch(`${API}/api/projects/${id}/invite/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: inviteEmail })
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.detail || `Invite failed (${res.status})`)
      }
      alert(`Invitation sent to ${inviteEmail}`)
      setInviteEmail('')
      // refresh participants
      const updated = await fetch(`${API}/api/projects/${id}/`)
      if (updated.ok) setProject(await updated.json())
    } catch (e: any) {
      alert(e.message || 'Invite failed')
    }
  }

  const handleArtifactSave = async () => {
    if (!selectedArtifact) return
    try {
      const res = await fetch(`${API}/api/projects/${id}/artifacts/${selectedArtifact.id}/save/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: artifactContent })
      })
      if (!res.ok) throw new Error('Save failed')
      alert('Artifact saved')
      // refresh project data
      const updated = await fetch(`${API}/api/projects/${id}/`)
      if (updated.ok) setProject(await updated.json())
    } catch (e: any) {
      alert(e.message || 'Save failed')
    }
  }

  if (loading) return <div style={{ padding: 20 }}>Loading project...</div>
  if (error) return <div style={{ padding: 20, color: 'red' }}>{error}</div>
  if (!project) return <div style={{ padding: 20 }}>No project found</div>

  return (
    <div style={{ padding: 20, fontFamily: 'Inter, system-ui, sans-serif' }}>
      <Head><title>Project: {project.title}</title></Head>
      <button onClick={() => router.back()} style={{ marginBottom: 12 }}>Back</button>
      <h1>{project.title}</h1>
      <p style={{ color: 'var(--muted)' }}>{project.description}</p>

      <div style={{ display: 'flex', gap: 20 }}>
        <aside style={{ width: 240 }}>
          <div style={{ marginBottom: 12 }}>
            <strong>Participants</strong>
            <div style={{ color: 'var(--muted)' }}>{project.participants.length} participants</div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <strong>Invite participant</strong>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="email@example.com" style={{ flex: 1, padding: 8 }} />
              <button onClick={handleInvite}>Invite</button>
            </div>
          </div>

          <div>
            <strong>Artifacts</strong>
            <ul>
              {project.artifacts.map((a: any) => (
                <li key={a.id} style={{ cursor: 'pointer', color: a.id === selectedArtifact?.id ? 'var(--primary)' : undefined }} onClick={() => { setSelectedArtifact(a); setArtifactContent(a.content) }}>{a.title}</li>
              ))}
            </ul>
          </div>
        </aside>

        <section style={{ flex: 1 }}>
          <h3>{selectedArtifact?.title}</h3>
          <textarea value={artifactContent} onChange={(e) => setArtifactContent(e.target.value)} style={{ width: '100%', minHeight: 240, padding: 12 }} />
          <div style={{ marginTop: 8 }}>
            <button onClick={handleArtifactSave} style={{ marginRight: 8 }}>Save</button>
            <button onClick={() => { setArtifactContent(selectedArtifact.content); }}>Revert</button>
          </div>
        </section>
      </div>
    </div>
  )
}
