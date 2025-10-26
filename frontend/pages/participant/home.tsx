import Head from 'next/head'
import Image from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function ParticipantHome() {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [projects, setProjects] = useState<Array<any>>([])
  const [invitations, setInvitations] = useState<Array<any>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Helper to read auth token & email from localStorage (best-effort)
  const getAuthToken = () => {
    try { return localStorage.getItem('authToken') || '' } catch { return '' }
  }
  const getUserEmail = () => {
    try { return localStorage.getItem('userEmail') || '' } catch { return '' }
  }

  useEffect(() => {
    // Fire-and-forget: notify backend that participant has opened their account/home
    (async () => {
      try {
        const token = getAuthToken();
        const email = getUserEmail();
        await fetch(`${API}/api/notifications/participant-login/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ email }),
        }).catch(() => {});
      } catch {}
    })();

    const fetchProjects = async () => {
      setLoading(true)
      try {
        const res = await fetch(`${API}/api/projects/?role=participant`)
        if (!res.ok) throw new Error(`Failed to load projects (${res.status})`)
        const data = await res.json()
        setProjects(data)
      } catch (e: any) {
        setError(e.message || 'Failed to load projects')
      } finally {
        setLoading(false)
      }
    }

    const fetchInvitations = async () => {
      try {
        const res = await fetch(`${API}/api/invitations/?status=pending`)
        if (!res.ok) throw new Error('Failed to load invitations')
        const data = await res.json()
        setInvitations(data)
      } catch (e) {
        // ignore for now, keep empty
      }
    }

    fetchProjects()
    fetchInvitations()
  }, [])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node
      const insideMenu = menuRef.current && menuRef.current.contains(target)
      const insideNotif = notifRef.current && notifRef.current.contains(target)
      if (!insideMenu && !insideNotif) {
        setMenuOpen(false)
        setShowNotifications(false)
      }
    }
    document.addEventListener('click', onDoc)
    return () => document.removeEventListener('click', onDoc)
  }, [])

  const handleAccept = async (invId: number) => {
    try {
      const res = await fetch(`${API}/api/invitations/${invId}/accept/`, { method: 'POST' })
      if (!res.ok) throw new Error('Accept failed')
      setInvitations(invitations.filter(i => i.id !== invId))
      // refresh projects
      const updated = await fetch(`${API}/api/projects/?role=participant`)
      if (updated.ok) setProjects(await updated.json())
    } catch (e: any) {
      alert(e.message || 'Accept failed')
    }
  }

  const handleReject = async (invId: number) => {
    try {
      const res = await fetch(`${API}/api/invitations/${invId}/reject/`, { method: 'POST' })
      if (!res.ok) throw new Error('Reject failed')
      setInvitations(invitations.filter(i => i.id !== invId))
    } catch (e: any) {
      alert(e.message || 'Reject failed')
    }
  }

  const handleChangeAccount = () => { alert('Change account (mock)'); setMenuOpen(false) }
  const handleUpdateProfile = () => { setMenuOpen(false); router.push('/update-profile') }
  const handleDeleteAccount = () => { if (confirm('Delete account?')) { alert('Account deleted (mock)'); setMenuOpen(false) } }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: '#f6f8fa' }}>
      <Head>
        <title>Evalify - Participant Home</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/participant/home')}>
            <img src={(Image as any).src || (Image as unknown as string)} alt="Evalify" width={90} height={45} />
            <div style={{ marginLeft: 12 }} />
        </div>


        <div style={headerStyles.right}>
          <div style={{ position: 'relative' }} ref={notifRef}>
            <button
              style={headerStyles.iconBtn}
              onClick={(e) => { e.stopPropagation(); setShowNotifications(s => { const next = !s; if (next) setMenuOpen(false); return next }) }}
              aria-label="Notifications"
            >🔔</button>
            {showNotifications && (
              <div style={notificationStyles.panel} role="dialog" aria-label="Notifications">
                <div style={notificationStyles.header}>Notifications</div>
                <div style={notificationStyles.body}><div style={{ color: '#718096' }}>No notifications yet.</div></div>
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }} ref={menuRef}>
            <div style={headerStyles.avatar} onClick={(e) => { e.stopPropagation(); setMenuOpen(s => { const next = !s; if (next) setShowNotifications(false); return next }) }}>P</div>
            {menuOpen && (
              <div style={profileMenuStyles.menu} role="menu">
                <button style={profileMenuStyles.item} onClick={handleChangeAccount}>Change account</button>
                <button style={profileMenuStyles.item} onClick={() => { setMenuOpen(false); router.push('/update-profile') }}>Update profile info</button>
                <hr style={{ margin: '6px 0' }} />
                <div style={{ padding: '8px 10px', borderBottom: '1px solid #000', fontWeight: 700, color: '#000' }}>Invitations</div>
                {invitations.length === 0 && <div style={{ padding: '8px 10px', color: '#000' }}>No new invitations</div>}
                {invitations.map(inv => (
                  <div key={inv.id} style={{ display: 'flex', gap: 8, padding: '8px 10px', alignItems: 'center' }}>
                    <div style={{ flex: 1 }}><strong>{inv.project_title}</strong><div style={{ fontSize: 12, color: '#718096' }}>{inv.inviter_email}</div></div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => handleAccept(inv.id)} style={{ padding: '6px 8px', background: '#2da44e', color: 'white', border: 'none', borderRadius: 6 }}>Accept</button>
                      <button onClick={() => handleReject(inv.id)} style={{ padding: '6px 8px', borderRadius: 6 }}>Reject</button>
                    </div>
                  </div>
                ))}

                <hr style={{ margin: '6px 0' }} />
                <button style={profileMenuStyles.item} onClick={() => { setMenuOpen(false); router.push('/?logged_out=1') }}>Logout</button>
                <button style={{ ...profileMenuStyles.item, color: '#c53030' }} onClick={handleDeleteAccount}>Delete account</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
          <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Your Projects</div>
            <ul style={{ paddingLeft: 16 }}>
              {projects.map((r: any) => <li key={r.id} style={{ marginBottom: 8 }}>{r.title}</li>)}
            </ul>
          </nav>

          <div style={{ height: 20 }} />

            <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 10, color: '#000' }}>Invitations</div>
            <div style={{ marginTop: 8 }}>
              {invitations.length === 0 && <div style={{ color: '#000' }}>No new invitations</div>}
              {invitations.map(inv => (
                <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{inv.project_title}</div>
                    <div style={{ color: '#718096', fontSize: 13 }}>{inv.inviter_email}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => handleAccept(inv.id)} style={{ padding: '6px 8px', background: '#2da44e', color: 'white', border: 'none', borderRadius: 6 }}>Accept</button>
                    <button onClick={() => handleReject(inv.id)} style={{ padding: '6px 8px', borderRadius: 6 }}>Reject</button>
                  </div>
                </div>
              ))}
            </div>
          </nav>
        </aside>

        <section style={mainStyles.content}>
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>Projects you belong to</h2>
          </div>

          <div style={{ marginTop: 16 }}>
            {loading && <div>Loading projects...</div>}
            {error && <div style={{ color: 'red' }}>{error}</div>}
            {!loading && !error && projects.map((p: any) => (
              <div key={p.id} style={contentStyles.repoCard}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <a style={{ fontWeight: 700, color: '#0969da' }} href="#">{p.title}</a>
                    <div style={{ color: '#57606a', marginTop: 6 }}>{p.artifacts_count} artifacts • {p.participants_count} participants</div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ color: '#57006a' }}>
                      <Link href={`/projects/${p.id}`}><button style={{ padding: '6px 10px' }}>Open</button></Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

const headerStyles = {
  root: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 18px',
    background: '#b1d8ffff',
    color: 'white',
  } as React.CSSProperties,
  left: { display: 'flex', alignItems: 'center' } as React.CSSProperties,
  center: { flex: 1, display: 'flex', justifyContent: 'center' } as React.CSSProperties,
  right: { display: 'flex', gap: 12, alignItems: 'center' } as React.CSSProperties,
  search: { width: 480, padding: 8, borderRadius: 6, border: 'none' } as React.CSSProperties,
  newBtn: { background: '#2da44e', color: 'white', padding: '6px 10px', borderRadius: 6, border: 'none' } as React.CSSProperties,
  avatar: { width: 32, height: 32, borderRadius: 6, background: '#ffffff22', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties,
  iconBtn: { background: 'transparent', border: 'none', color: 'white', fontSize: 18, cursor: 'pointer' } as React.CSSProperties,
}

const mainStyles = {
  container: { display: 'flex', gap: 20, padding: 20 } as React.CSSProperties,
  sidebar: { width: 260 } as React.CSSProperties,
  content: { flex: 1 } as React.CSSProperties,
}

const sideStyles = {
  navCard: { background: 'white', padding: 16, borderRadius: 8, boxShadow: '0 6px 20px rgba(2,6,23,0.06)' } as React.CSSProperties,
}

const contentStyles = {
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as React.CSSProperties,
  filterBtn: { marginLeft: 8, padding: '6px 10px', borderRadius: 6, border: '1px solid #d0d7de', background: 'white' } as React.CSSProperties,
  repoCard: { background: 'white', padding: 16, borderRadius: 8, marginBottom: 12, boxShadow: '0 6px 20px rgba(2,6,23,0.04)' } as React.CSSProperties,
}

const profileMenuStyles = {
  menu: {
    position: 'absolute',
    right: 0,
    top: 40,
    background: 'white',
    color: '#000',
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(2,6,23,0.12)',
    padding: 8,
    minWidth: 280,
    zIndex: 40,
  } as React.CSSProperties,
  item: {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    padding: '8px 10px',
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
  } as React.CSSProperties,
}

const notificationStyles = {
  panel: {
    position: 'absolute',
    right: 20,
    top: 64,
    width: 320,
    background: 'white',
    color: '#000',
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(2,6,23,0.12)',
    zIndex: 50,
  } as React.CSSProperties,
  header: { padding: '10px 12px', borderBottom: '1px solid #e6eef6', fontWeight: 700 } as React.CSSProperties,
  body: { padding: 12, minHeight: 120 } as React.CSSProperties,
}
