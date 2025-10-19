import Head from 'next/head'
import React, { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function ReviewerHome() {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [evaluations, setEvaluations] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchAssigned = async () => {
      setLoading(true)
      try {
        // load evaluations assigned to this reviewer
        const res = await fetch(`${API}/api/evaluations/assigned/`)
        if (!res.ok) throw new Error(`Failed to load evaluations (${res.status})`)
        const data = await res.json()
        setEvaluations(data)
      } catch (e: any) {
        setError(e.message || 'Failed to load evaluations')
      } finally {
        setLoading(false)
      }
    }
    fetchAssigned()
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

  const handleChangeAccount = () => { alert('Change account (mock)'); setMenuOpen(false) }
  const handleUpdateProfile = () => { setMenuOpen(false); router.push('/update-profile') }
  const handleDeleteAccount = () => { if (confirm('Delete account?')) { alert('Account deleted (mock)'); setMenuOpen(false) } }

  const handleMarkComplete = async (id: number) => {
    try {
      const res = await fetch(`${API}/api/evaluations/${id}/complete/`, { method: 'POST' })
      if (!res.ok) throw new Error('Failed to mark complete')
      setEvaluations(evaluations.map(ev => ev.id === id ? { ...ev, status: 'completed' } : ev))
      alert('Marked as completed')
    } catch (e: any) {
      alert(e.message || 'Action failed')
    }
  }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: '#f6f8fa' }}>
      <Head>
        <title>Evalify - Reviewer Home</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/home/reviewer')}> 
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ width: 90, height: 45, background: '#ffffff22', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Evalify</div>
          </div>
        </div>

        <div style={headerStyles.center}>
          <input placeholder="Search or jump to..." style={headerStyles.search} />
        </div>

        <div style={headerStyles.right}>
          <div style={{ position: 'relative' }} ref={notifRef}>
            <button style={headerStyles.iconBtn} onClick={(e) => { e.stopPropagation(); setShowNotifications(s => { const next = !s; if (next) setMenuOpen(false); return next }) }} aria-label="Notifications">🔔</button>
            {showNotifications && (
              <div style={notificationStyles.panel} role="dialog" aria-label="Notifications">
                <div style={notificationStyles.header}>Notifications</div>
                <div style={notificationStyles.body}><div style={{ color: '#718096' }}>No notifications yet.</div></div>
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }} ref={menuRef}>
            <div style={headerStyles.avatar} onClick={(e) => { e.stopPropagation(); setMenuOpen(s => { const next = !s; if (next) setShowNotifications(false); return next }) }}>R</div>
            {menuOpen && (
              <div style={profileMenuStyles.menu} role="menu">
                <button style={profileMenuStyles.item} onClick={() => { setMenuOpen(false); router.push('/update-profile') }}>Update profile info</button>
                <hr style={{ margin: '6px 0' }} />
                <button style={profileMenuStyles.item} onClick={() => { setMenuOpen(false); router.push('/?logged_out=1') }}>Logout</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
          <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Assigned evaluations</div>
            <ul style={{ paddingLeft: 16 }}>
              {evaluations.slice(0,5).map(ev => (
                <li key={ev.id} style={{ marginBottom: 8 }}>{ev.project_title} — {ev.artifact_title}</li>
              ))}
            </ul>
          </nav>

          <div style={{ height: 20 }} />

          <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Quick actions</div>
            <ul style={{ paddingLeft: 16 }}>
              <li><Link href="/home/reviewer">Refresh</Link></li>
              <li><Link href="/projects">All projects</Link></li>
            </ul>
          </nav>
        </aside>

        <section style={mainStyles.content}>
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>Evaluations assigned to you</h2>
          </div>

          <div style={{ marginTop: 16 }}>
            {loading && <div>Loading evaluations...</div>}
            {error && <div style={{ color: 'red' }}>{error}</div>}
            {!loading && !error && evaluations.map(ev => (
              <div key={ev.id} style={contentStyles.repoCard}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{ev.project_title} · {ev.artifact_title}</div>
                    <div style={{ color: '#57606a', marginTop: 6 }}>Submitted by {ev.participant_name} • Status: {ev.status}</div>
                    {ev.summary && <div style={{ marginTop: 8, color: '#2d3748' }}>{ev.summary}</div>}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ color: '#57006a' }}>
                      <Link href={`/projects/${ev.project_id}`}><button style={{ padding: '6px 10px', marginBottom: 8 }}>Open project</button></Link>
                      <div>
                        {ev.status !== 'completed' ? (
                          <button onClick={() => handleMarkComplete(ev.id)} style={{ padding: '8px 12px', background: '#2da44e', color: 'white', border: 'none', borderRadius: 6 }}>Mark complete</button>
                        ) : (
                          <span style={{ color: '#38a169', fontWeight: 700 }}>Completed</span>
                        )}
                      </div>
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
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(2,6,23,0.12)',
    zIndex: 50,
  } as React.CSSProperties,
  header: { padding: '10px 12px', borderBottom: '1px solid #e6eef6', fontWeight: 700 } as React.CSSProperties,
  body: { padding: 12, minHeight: 120 } as React.CSSProperties,
}
