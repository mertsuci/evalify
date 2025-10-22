import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'


export default function ResearcherHome() {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [projects, setProjects] = useState<Array<any>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchProjects = async () => {
      setLoading(true)
      try {
        const res = await fetch(`${API}/api/projects/`)
        if (!res.ok) throw new Error(`Failed to load projects (${res.status})`)
        const data = await res.json()
        setProjects(data)
      } catch (e: any) {
        setError(e.message || 'Failed to load projects')
      } finally {
        setLoading(false)
      }
    }
    fetchProjects()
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
  // === helper constants & functions (put near the top) ===
const DELETE_USER_ACCOUNT_ENDPOINT = '/api/auth/users/me/'; 
// or '/api/auth/users/me/delete/' if your backend uses that route

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
};

const clearAuth = () => {
  try { localStorage.removeItem('authToken') } catch {}
  try { localStorage.removeItem('refreshToken') } catch {}
  try { localStorage.removeItem('userEmail') } catch {}
};

// === main delete handler ===
const handleDeleteAccount = async () => {
  if (!confirm('Are you sure you want to delete your account? This action cannot be undone.')) return;

  setMenuOpen(false); // close dropdown for cleaner UX

  try {
    const token = getAuthToken();
    const res = await fetch(`${API}${DELETE_USER_ACCOUNT_ENDPOINT}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      // credentials: 'include', // uncomment if backend uses session cookies
    });

    if (res.status === 204 || res.status === 200) {
      clearAuth();
      alert('Your account has been successfully deleted.');
      router.replace('/?account_deleted=1');
      return;
    }

    // fallback error handling
    let msg = `Failed to delete account (${res.status})`;
    try {
      const data = await res.json();
      msg = data.detail || JSON.stringify(data);
    } catch {
      try { msg = await res.text() } catch {}
    }

    setError(msg);
  } catch {
    setError('Network error while deleting account.');
  }
};


  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: '#f6f8fa' }}>
      <Head>
        <title>Evalify - Researcher Home</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/researcher/home')}> 
            <Image src={logo} alt="Evalify" width={90} height={45} />
          <div style={{ marginLeft: 12 }}>
          </div>
        </div>

        <div style={headerStyles.center}>
          <input placeholder="Search or jump to..." style={headerStyles.search} />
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
            <div style={headerStyles.avatar} onClick={(e) => { e.stopPropagation(); setMenuOpen(s => { const next = !s; if (next) setShowNotifications(false); return next }) }}>B</div>
            {menuOpen && (
              <div style={profileMenuStyles.menu} role="menu">
                <button style={profileMenuStyles.item} onClick={handleChangeAccount}>Change account</button>
                <button style={profileMenuStyles.item} onClick={() => { setMenuOpen(false); router.push('/update-profile') }}>Update profile info</button>
                <hr style={{ margin: '6px 0' }} />
                <button style={profileMenuStyles.item} onClick={() => { setMenuOpen(false); router.push('/?logged_out=1') }}>Logout</button>
                <button style={{ ...profileMenuStyles.item, color: '#c53030' }} onClick={handleDeleteAccount}>Delete account</button>
              </div>
            )}
          </div>
          <div>
            <button onClick={() => setDrawerOpen(s => !s)} style={{ ...headerStyles.newBtn, marginLeft: 8 }}>Studies</button>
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
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Analysis</div>
            <ul style={{ paddingLeft: 16 }}>
              <li>Artifact Statitcs</li>
              <li>Participants</li>
              <li>Evaluation Tests</li>
            </ul>
          </nav>
        </aside>

        <section style={mainStyles.content}>
          {/* Right side drawer overlay */}
          <div style={{ position: 'fixed', right: drawerOpen ? 0 : -320, top: 0, height: '100%', width: 320, background: '#fff', boxShadow: '0 0 30px rgba(2,6,23,0.2)', transition: 'right 220ms ease', zIndex: 60 }}>
            <div style={{ padding: 16, borderBottom: '1px solid #eef2f7', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700 }}>Studies</div>
              <button onClick={() => setDrawerOpen(false)} style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: 16 }}>
              <Link href="/researcher/create-study"><a><button style={{ width: '100%', padding: '10px 12px', background: '#0b66ff', color: 'white', borderRadius: 8, border: 'none', marginBottom: 12 }}>Create Study</button></a></Link>
              <Link href="/researcher/manage-study"><a><button style={{ width: '100%', padding: '10px 12px', background: '#e6eef6', color: '#0b66ff', borderRadius: 8, border: '1px solid #dbeafe' }}>Manage Study</button></a></Link>
            </div>
          </div>
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>Projects</h2>
            <div>
              <button style={contentStyles.filterBtn}>All</button>
              <button style={contentStyles.filterBtn}>Public</button>
              <button style={contentStyles.filterBtn}>Private</button>
            </div>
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
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(2,6,23,0.12)',
    padding: 8,
    minWidth: 180,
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

