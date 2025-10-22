import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { useAuth } from '../../contexts/AuthContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import { useStudies } from '../../contexts/StudiesContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'


export default function ResearcherHome() {
  const router = useRouter()
  const { user } = useAuth()
  const { studies, setStudies, setArtifactsForStudy } = useStudies()
  const [selectedPanel, setSelectedPanel] = useState<'welcome'|'projects'|'create'|'manage'|'profile'|'delete'|'account'|'configure'>('welcome')
  const [menuOpen, setMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [projects, setProjects] = useState<Array<any>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createTitle, setCreateTitle] = useState('')
  const [createDesc, setCreateDesc] = useState('')
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])

  useEffect(() => {
    // Prefer context-provided studies from login; fallback to fetching.
    if (studies && studies.length > 0) {
      setProjects(studies as any)
      return
    }
    const fetchProjects = async () => {
      setLoading(true)
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/projects/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) throw new Error(`Failed to load projects (${res.status})`)
        const data = await res.json()
        setProjects(data)
        // Seed context if empty
        if (!studies || studies.length === 0) setStudies(data)
      } catch (e: any) {
        setError(e.message || 'Failed to load projects')
      } finally {
        setLoading(false)
      }
    }
    fetchProjects()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studies])

  // sidebar accordion state: which section keys are expanded
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ studies: true, account: false, welcome: false })

  const toggleSection = (key: string) => setExpanded(s => ({ ...s, [key]: !s[key] }))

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

  // Helpers for sidebar active styling
  const isActive = (panel: typeof selectedPanel) => selectedPanel === panel
  const subItemStyle = (panel: typeof selectedPanel): React.CSSProperties => ({
    ...sideStyles.subItem,
    ...(isActive(panel) ? { background: '#B0003A', color: 'white', borderColor: '#B0003A' } : {}),
  })

  // Create Study submit handler
  const handleCreateStudy = async () => {
    const token = getAuthToken()
    if (!token) { alert('You must be logged in to create a study.'); return }
    if (!createTitle.trim()) { alert('Please enter a title.'); return }
    const fd = new FormData()
    fd.append('title', createTitle)
    fd.append('description', createDesc)
    selectedFiles.forEach((f) => {
      fd.append('artifacts', f)
      fd.append('artifacts[]', f)
    })

    try {
      const res = await fetch(`${API}/api/projects/`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) {
        let msg = `Failed to create study (${res.status})`
        try { const d = await res.json(); msg = d.detail || JSON.stringify(d) } catch {}
        alert(msg)
        return
      }
      const created = await res.json().catch(() => null)
      const updated = [created, ...projects]
      setProjects(updated)
      try { setStudies(updated) } catch {}
      setCreateTitle('')
      setCreateDesc('')
      setSelectedFiles([])
      setSelectedPanel('manage')
      alert('Study created successfully.')
    } catch (e: any) {
      alert('Network error while creating study.')
    }
  }

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files || [])
    if (files.length) setSelectedFiles(prev => [...prev, ...files])
  }

  const handlePickFiles = (filesList: FileList | null) => {
    if (!filesList) return
    const files = Array.from(filesList)
    if (files.length) setSelectedFiles(prev => [...prev, ...files])
  }

  const loadArtifactsForStudy = async (studyId: any) => {
    const token = getAuthToken()
    try {
      const res = await fetch(`${API}/api/projects/${studyId}/artifacts/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) return
      const arts = await res.json()
      setArtifactsForStudy(studyId, arts)
    } catch {}
  }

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
              onClick={(e) => { e.stopPropagation(); setShowNotifications(s => !s) }}
              aria-label="Notifications"
            >🔔</button>
            {showNotifications && (
              <div style={notificationStyles.panel} role="dialog" aria-label="Notifications">
                <div style={notificationStyles.header}>Notifications</div>
                <div style={notificationStyles.body}><div style={{ color: '#718096' }}>No notifications yet.</div></div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
          <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 12 }}>Menu</div>

            {/* Welcome & Statistics as a top-level clickable section */}
            <div>
              <div
                style={{
                  ...sideStyles.sectionTitle,
                  ...(isActive('welcome') ? { background: '#B0003A', color: 'white' } : {}),
                }}
                onClick={() => { toggleSection('welcome'); setSelectedPanel('welcome') }}
              >
                <span>Welcome & Statistics</span>
                <span>{expanded['welcome'] ? '▾' : '▸'}</span>
              </div>
            </div>

            <div style={{ height: 12 }} />

            {/* Studies accordion */}
            <div>
              <div style={sideStyles.sectionTitle} onClick={() => toggleSection('studies')}>
                <span>Studies</span>
                <span>{expanded['studies'] ? '▾' : '▸'}</span>
              </div>
              {expanded['studies'] && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button onClick={() => setSelectedPanel('create')} style={subItemStyle('create')}>Create Study</button>
                  <button onClick={() => setSelectedPanel('manage')} style={subItemStyle('manage')}>Manage Study</button>
                  <button onClick={() => setSelectedPanel('configure')} style={subItemStyle('configure')}>Configure Artifact Evaluation Tasks</button>
                </div>
              )}
            </div>

            <div style={{ height: 12 }} />

            {/* Account accordion */}
            <div>
              <div style={sideStyles.sectionTitle} onClick={() => toggleSection('account')}>
                <span>Account</span>
                <span>{expanded['account'] ? '▾' : '▸'}</span>
              </div>
              {expanded['account'] && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button onClick={() => setSelectedPanel('profile')} style={subItemStyle('profile')}>Update profile</button>
                  <button onClick={() => setSelectedPanel('delete')} style={subItemStyle('delete')}>Delete account</button>
                  <button onClick={() => { clearAuth(); router.push('/?logged_out=1') }} style={{ ...sideStyles.subItem, background: '#000', color: 'white', border: '1px solid #000' }}>Logout</button>
                </div>
              )}
            </div>

            <div style={{ height: 20 }} />

            <div style={{ fontWeight: 700, marginTop: 6 }}>Your Projects</div>
            <ul style={{ paddingLeft: 16, marginTop: 8 }}>
              {projects.slice(0, 8).map((r: any) => <li key={r.id} style={{ marginBottom: 8 }}>{r.title}</li>)}
              {projects.length === 0 && <li style={{ color: '#718096' }}>No projects yet</li>}
            </ul>
          </nav>
        </aside>

        <section style={mainStyles.content}>
          {/* Panel area: left-side small menu is the aside; this content shows the selected panel */}
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>
              {selectedPanel === 'projects' ? 'Projects'
                : selectedPanel === 'create' ? 'Create Study'
                : selectedPanel === 'manage' ? 'Manage Study'
                : selectedPanel === 'configure' ? 'Configure Artifact Evaluation Tasks'
                : 'Account'}
            </h2>
            {selectedPanel === 'manage' && (
              <button
                aria-label="Create Study"
                title="Create Study"
                style={{ padding: '6px 12px', background: '#B0003A', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}
                onClick={() => setSelectedPanel('create')}
              >
                +
              </button>
            )}
          </div>

          <div style={{ marginTop: 16 }}>
            {selectedPanel === 'welcome' && (
              <div style={contentStyles.panelCard}>
                <h3>Welcome{user?.first_name ? `, ${user.first_name}` : user?.email ? `, ${user.email}` : ''}!</h3>
                <p>Welcome back to Evalify. Here's a quick overview of your workspace.</p>
                <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                  <div style={{ padding: 12, background: '#fff', borderRadius: 8, boxShadow: '0 6px 20px rgba(2,6,23,0.04)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{projects.length}</div>
                    <div style={{ color: '#57606a' }}>Projects</div>
                  </div>
                  <div style={{ padding: 12, background: '#fff', borderRadius: 8, boxShadow: '0 6px 20px rgba(2,6,23,0.04)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{projects.reduce((s, p: any) => s + (p.artifacts_count || 0), 0)}</div>
                    <div style={{ color: '#57606a' }}>Artifacts</div>
                  </div>
                  <div style={{ padding: 12, background: '#fff', borderRadius: 8, boxShadow: '0 6px 20px rgba(2,6,23,0.04)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{projects.reduce((s, p: any) => s + (p.participants_count || 0), 0)}</div>
                    <div style={{ color: '#57606a' }}>Participants</div>
                  </div>
                </div>
              </div>
            )}

            {selectedPanel === 'create' && (
              <div style={contentStyles.panelCard}>
                <h3>Create a new study</h3>
                <p>Fill in the details and upload artifacts for your study.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Title</label>
                    <input value={createTitle} onChange={(e) => setCreateTitle(e.target.value)} placeholder="Enter study title" style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid #d0d7de' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Short Description</label>
                    <textarea value={createDesc} onChange={(e) => setCreateDesc(e.target.value)} placeholder="Enter a brief description" rows={4} style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid #d0d7de', resize: 'vertical' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Import Artifacts</label>
                    <div style={{ border: '2px dashed #d0d7de', borderRadius: 8, padding: 24, textAlign: 'center', background: '#f6f8fa', cursor: 'pointer' }}
                         onDragOver={(e) => e.preventDefault()}
                         onDrop={handleDropFiles}
                         onClick={() => document.getElementById('artifact-upload')?.click()}>
                      <div style={{ fontSize: 32, marginBottom: 8 }}>📁</div>
                      <div style={{ color: '#57606a', marginBottom: 8 }}>Drag and drop files here or click to browse</div>
                      <div style={{ fontSize: 12, color: '#8b949e' }}>Supported: code files, UML diagrams, documents, etc.</div>
                      <input id="artifact-upload" type="file" multiple style={{ display: 'none' }} onChange={(e) => handlePickFiles(e.target.files)} />
                    </div>
                    {selectedFiles.length > 0 && (
                      <ul style={{ marginTop: 8, fontSize: 13, color: '#57606a' }}>
                        {selectedFiles.map((f, idx) => <li key={idx}>{f.name}</li>)}
                      </ul>
                    )}
                  </div>
                  <div>
                    <button style={{ ...contentStyles.primaryBtn, background: '#B0003A' }} onClick={handleCreateStudy}>Create Study</button>
                    <button style={{ ...contentStyles.secondaryBtn, marginLeft: 8 }} onClick={() => setSelectedPanel('manage')}>Cancel</button>
                  </div>
                </div>
              </div>
            )}

            {selectedPanel === 'manage' && (
              <div style={{ padding: 16 }}>
                <h3 style={{ margin: '0 0 16px' }}>Manage Studies</h3>
                {loading && <div>Loading studies...</div>}
                {error && <div style={{ color: 'red' }}>{error}</div>}
                {!loading && !error && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
                    {/* Create New Study Card */}
                    <div 
                      style={{ ...contentStyles.studyCard, cursor: 'pointer', border: '2px dashed #d0d7de', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 160 }}
                      onClick={() => setSelectedPanel('create')}>
                      <div style={{ fontSize: 48, color: '#0969da', marginBottom: 8 }}>+</div>
                      <div style={{ fontWeight: 600, color: '#0969da' }}>Create Study</div>
                    </div>
                    {/* Existing Studies */}
                    {projects.map((p: any) => (
                      <div key={p.id} style={contentStyles.studyCard} onClick={() => alert(`Open study: ${p.title}`)}>
                        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</div>
                        <div style={{ color: '#57606a', fontSize: 13, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                          {p.description || 'No description available'}
                        </div>
                        <div style={{ marginTop: 'auto', paddingTop: 8, fontSize: 12, color: '#8b949e' }}>
                          {p.artifacts_count || 0} artifacts • {p.participants_count || 0} participants
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {selectedPanel === 'profile' && (
              <div style={contentStyles.panelCard}>
                <h3>Update Profile</h3>
                <UpdateProfileForm 
                  onCancel={() => setSelectedPanel('welcome')} 
                  onSaved={() => setSelectedPanel('welcome')} 
                />
              </div>
            )}

            {selectedPanel === 'delete' && (
              <div style={contentStyles.panelCard}>
                <h3>Delete account</h3>
                <p>This will permanently delete your account.</p>
                <button style={{ ...contentStyles.secondaryBtn, color: '#c53030', borderColor: '#fecaca' }} onClick={handleDeleteAccount}>Delete account</button>
              </div>
            )}

            {selectedPanel === 'configure' && (
              <div style={contentStyles.panelCard}>
                <h3>Configure Artifact Evaluation Tasks</h3>
                <p>Select a study to view its artifacts and configuration options.</p>
                <div style={{ marginTop: 12 }}>
                  {(studies && studies.length > 0 ? studies : projects).map((s: any) => (
                    <div key={s.id} style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 700 }}>{s.title}</div>
                          <div style={{ color: '#6b7280', fontSize: 13 }}>{s.description || 'No description'}</div>
                        </div>
                        <button style={{ ...contentStyles.secondaryBtn }} onClick={() => loadArtifactsForStudy(s.id)}>Load Artifacts</button>
                      </div>
                      <div style={{ marginTop: 8 }}>
                        {Array.isArray(s.artifacts) && s.artifacts.length > 0 ? (
                          <ul style={{ marginLeft: 18 }}>
                            {s.artifacts.map((a: any) => (
                              <li key={a.id}>{a.name || a.filename || a.url || a.id}</li>
                            ))}
                          </ul>
                        ) : (
                          <div style={{ color: '#6b7280', fontSize: 13 }}>
                            No artifacts loaded.
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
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
    background: '#ffffff',
    color: 'var(--text)',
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
  navBtn: { padding: '8px 10px', borderRadius: 8, border: '1px solid #dbeafe', background: 'white', cursor: 'pointer', textAlign: 'left' } as React.CSSProperties,
  sectionTitle: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', cursor: 'pointer', borderRadius: 6, background: '#f8fafc' } as React.CSSProperties,
  subItem: { padding: '8px 10px', borderRadius: 6, background: 'white', border: '1px solid #eef2f7', textAlign: 'left', cursor: 'pointer' } as React.CSSProperties,
}

const contentStyles = {
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as React.CSSProperties,
  filterBtn: { marginLeft: 8, padding: '6px 10px', borderRadius: 6, border: '1px solid #d0d7de', background: 'white' } as React.CSSProperties,
  repoCard: { background: 'white', padding: 16, borderRadius: 8, marginBottom: 12, boxShadow: '0 6px 20px rgba(2,6,23,0.04)' } as React.CSSProperties,
  panelCard: { background: 'white', padding: 16, borderRadius: 8, boxShadow: '0 6px 20px rgba(2,6,23,0.04)', marginBottom: 12 } as React.CSSProperties,
  primaryBtn: { padding: '8px 12px', background: '#0b66ff', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
  secondaryBtn: { padding: '8px 12px', background: '#eef2ff', color: '#0b66ff', border: '1px solid #dbeafe', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
  studyCard: { background: 'white', padding: 16, borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.08)', cursor: 'pointer', display: 'flex', flexDirection: 'column', minHeight: 160, transition: 'box-shadow 0.2s, transform 0.2s' } as React.CSSProperties,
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

