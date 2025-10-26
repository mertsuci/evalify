
import Head from 'next/head'
import NextImage from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import { useStudies } from '../../contexts/StudiesContext'
import { useAuth } from '../../contexts/AuthContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'welcome' | 'studies' | 'account' | 'profile' | 'study';

export default function ParticipantHome() {
  const router = useRouter()
  const { user } = useAuth()
  const { studies, setStudies, setArtifactsForStudy } = useStudies()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('welcome')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ welcome: true, studies: false, account: false })

  const toggleSection = (key: string) => setExpanded(s => ({ ...s, [key]: !s[key] }))
  const [openedStudy, setOpenedStudy] = useState<any | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [projectArtifacts, setProjectArtifacts] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  // Tema yüklemesi ve toggle fonksiyonu
  useEffect(() => {
    try {
      const saved = localStorage.getItem('theme') as 'light' | 'dark' | null
      if (saved) {
        setTheme(saved)
        document.documentElement.setAttribute('data-theme', saved)
      }
    } catch {}
  }, [])

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light'
    setTheme(newTheme)
    document.documentElement.setAttribute('data-theme', newTheme)
    try {
      localStorage.setItem('theme', newTheme)
    } catch {}
  }

  // Helper to read auth token
  const getAuthToken = () => {
    try { return localStorage.getItem('authToken') || '' } catch { return '' }
  }

  useEffect(() => {
    // Studies'i yükle
    const fetchStudies = async () => {
      setLoading(true)
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/projects/?role=participant`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) throw new Error(`Failed to load studies (${res.status})`)
        const data = await res.json()
        setStudies(data)
      } catch (e: any) {
        setError(e.message || 'Failed to load studies')
      } finally {
        setLoading(false)
      }
    }
    fetchStudies()
  }, [])

  // Fetch project artifacts from backend
  useEffect(() => {
    const fetchArtifacts = async () => {
      try {
        const token = getAuthToken();
        const res = await fetch(`${API}/api/projects/artifacts/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error('Failed to load project artifacts');
        const data = await res.json();
        if (data && Array.isArray(data.studies)) {
          setProjectArtifacts(data.studies);
        }
      } catch (e) {
        // Keep artifacts empty on error
        setProjectArtifacts([]);
      }
    };
    fetchArtifacts();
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

  // Study detayına geçiş
  const openStudyPanel = async (study: any) => {
    setOpenedStudy(study)
    setSelectedPanel('study')
    // Artifactleri yükle (isteğe bağlı, eğer contextte yoksa)
    if (!study.artifacts) {
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/projects/${study.id}/artifacts/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (res.ok) {
          const data = await res.json()
          setArtifactsForStudy(study.id, data.artifacts)
        }
      } catch {}
    }
  }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Participant Home</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => { setSelectedPanel('welcome'); setOpenedStudy(null); }}>
          <NextImage src={logo} alt="Evalify" width={90} height={45} />
        </div>
        <div style={headerStyles.right}>
          <button
            onClick={toggleTheme}
            style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: 'var(--panel-bg)', color: 'var(--text)', cursor: 'pointer', marginRight: 12 }}
            aria-label="Toggle theme"
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
          <button
            onClick={() => setShowNotifications(s => !s)}
            style={headerStyles.iconBtn}
            aria-label="Notifications"
            ref={notifRef as any}
          >🔔</button>
          {showNotifications && (
            <div style={notificationStyles.panel} role="dialog" aria-label="Notifications">
              <div style={notificationStyles.header}>Notifications</div>
              <div style={notificationStyles.body}><div style={{ color: 'var(--muted)' }}>No notifications yet.</div></div>
            </div>
          )}
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
                    <nav style={sideStyles.navCard}>
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(selectedPanel === 'welcome' ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => { toggleSection('welcome'); setSelectedPanel('welcome') }}
            >
              <span>Welcome & Statistics</span>
              <span>{expanded['welcome'] ? '▾' : '▸'}</span>
            </div>

            <div style={{ height: 12 }} />

            {/* Studies accordion */}
            <div
              style={{ ...sideStyles.sectionTitle, ...(selectedPanel === 'studies' ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}) }}
              onClick={() => { toggleSection('studies'); setSelectedPanel('studies') }}
            >
              <span>Studies</span>
              <span>{expanded['studies'] ? '▾' : '▸'}</span>
            </div>
            {expanded['studies'] && (
              <ul style={{ paddingLeft: 16, marginTop: 8 }}>
                {studies && studies.length > 0 ? studies.map((s: any) => (
                  <li key={s.id} style={{ marginBottom: 8, cursor: 'pointer', color: 'var(--link)' }} onClick={() => openStudyPanel(s)}>{s.title}</li>
                )) : <li style={{ color: 'var(--muted)' }}>You haven't joined any studies yet</li>}
              </ul>
            )}
            <div style={{ height: 12 }} />
            {/* Account Paneli */}
            <div
              style={{ ...sideStyles.sectionTitle, ...(selectedPanel === 'account' ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}) }}
              onClick={() => { toggleSection('account'); setSelectedPanel('account') }}
            >
              <span>Account</span>
              <span>{expanded['account'] ? '▾' : '▸'}</span>
            </div>
            {expanded['account'] && (
              <div style={{ marginLeft: 8, marginTop: 8 }}>
                <button style={{ ...sideStyles.subItem, width: '100%', color: 'var(--contrast-text)' }} onClick={() => setSelectedPanel('profile')}>Update Profile</button>
                <button
                  style={{ ...sideStyles.subItem, width: '100%', background: 'var(--danger)', color: 'white', marginTop: 8 }}
                  onClick={() => {
                    try {
                      localStorage.removeItem('authToken');
                      localStorage.removeItem('refreshToken');
                      localStorage.removeItem('userEmail');
                    } catch {}
                    window.location.href = '/?logged_out=1';
                  }}
                >Logout</button>
              </div>
            )}
          </nav>
        </aside>

        <section style={mainStyles.content}>
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>
              {selectedPanel === 'welcome' ? 'Welcome!' :
                selectedPanel === 'studies' ? 'My Studies' :
                selectedPanel === 'account' ? 'Account' :
                openedStudy?.title}
            </h2>
          </div>

          <div style={{ marginTop: 16 }}>
            {loading && <div>Loading studies...</div>}
            {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}

            {selectedPanel === 'welcome' && (
              <div style={contentStyles.panelCard}>
                <h3>Welcome{user?.first_name ? `, ${user.first_name}` : user?.email ? `, ${user.email}` : ''}!</h3>
                <p>Welcome back to Evalify. Here's a quick overview of your workspace.</p>
                <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                  <div style={{ padding: 12, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{studies?.length || 0}</div>
                    <div style={{ color: 'var(--muted)' }}>Studies</div>
                  </div>
                  <div style={{ padding: 12, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{projectArtifacts.reduce((total, study) => total + (Array.isArray(study.artifacts) ? study.artifacts.length : 0), 0)}</div>
                    <div style={{ color: 'var(--muted)' }}>Artifacts</div>
                  </div>
                </div>
              </div>
            )}

            {selectedPanel === 'studies' && (
              <div style={contentStyles.panelCard}>
                <h3>My Studies</h3>
                <ul>
                  {studies && studies.length > 0 ? studies.map((s: any) => (
                    <li key={s.id} style={{ marginBottom: 12, cursor: 'pointer', color: 'var(--link)' }} onClick={() => openStudyPanel(s)}>
                      {s.title}
                    </li>
                  )) : <li style={{ color: 'var(--muted)' }}>You haven't joined any studies yet</li>}
                </ul>
              </div>
            )}

            {selectedPanel === 'account' && (
              <div style={contentStyles.panelCard}>
                <h3>Account</h3>
                {/* Account options are in the sidebar */}
              </div>
            )}

            {selectedPanel === 'profile' && (
              <div style={contentStyles.panelCard}>
                <h3>Update Profile Information</h3>
                <UpdateProfileForm
                  onCancel={() => setSelectedPanel('account')}
                  onSaved={() => setSelectedPanel('account')}
                />
              </div>
            )}

            {selectedPanel === 'study' && openedStudy && (
              <div style={contentStyles.panelCard}>
                <button style={{ float: 'right', background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }} onClick={() => { setSelectedPanel('studies'); setOpenedStudy(null); }}>Close</button>
                <h2>{openedStudy.title}</h2>
                <p>{openedStudy.description || 'No description.'}</p>
                <h4>Artifacts</h4>
                {openedStudy.artifacts && openedStudy.artifacts.length > 0 ? (
                  <ul>
                    {openedStudy.artifacts.map((a: any) => (
                      <li key={a.id} style={{ marginBottom: 12 }}>
                        <span style={{ fontWeight: 600 }}>{a.title || a.name || a.id}</span>
                        <button style={{ marginLeft: 12, background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }} onClick={() => window.open(a.url, '_blank')}>View</button>
                        <button style={{ marginLeft: 8, background: '#2da44e', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}>Evaluate</button>
                      </li>
                    ))}
                  </ul>
                ) : <div style={{ color: 'var(--muted)' }}>No artifacts in this study.</div>}
              </div>
            )}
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
    background: 'var(--menu-bg)',
    color: 'var(--menu-text)',
  } as React.CSSProperties,
  left: { display: 'flex', alignItems: 'center' } as React.CSSProperties,
  right: { display: 'flex', gap: 12, alignItems: 'center' } as React.CSSProperties,
  iconBtn: { background: 'transparent', border: 'none', color: 'var(--menu-text)', fontSize: 18, cursor: 'pointer' } as React.CSSProperties,
}

const mainStyles = {
  container: { display: 'flex', gap: 20, padding: 20 } as React.CSSProperties,
  sidebar: { width: 260 } as React.CSSProperties,
  content: { flex: 1 } as React.CSSProperties,
}

const sideStyles = {
  navCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)' } as React.CSSProperties,
  sectionTitle: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', cursor: 'pointer', borderRadius: 6, background: 'var(--bg)' } as React.CSSProperties,
  subItem: { padding: '8px 10px', borderRadius: 6, background: 'var(--panel-bg)', border: '1px solid var(--border)', textAlign: 'left', cursor: 'pointer' } as React.CSSProperties,
}

const contentStyles = {
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as React.CSSProperties,
  panelCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)', marginBottom: 12 } as React.CSSProperties,
}

const notificationStyles = {
  panel: {
    position: 'absolute',
    right: 20,
    top: 64,
    width: 320,
    background: 'var(--panel-bg)',
    borderRadius: 8,
    boxShadow: 'var(--card-shadow)',
    zIndex: 50,
  } as React.CSSProperties,
  header: { padding: '10px 12px', borderBottom: '1px solid var(--border)', fontWeight: 700 } as React.CSSProperties,
  body: { padding: 12, minHeight: 120 } as React.CSSProperties,
}
