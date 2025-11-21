import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../../contexts/AuthContext'
import { useNotification } from '../../contexts/NotificationContext'
import { useTheme } from '../../contexts/ThemeContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'welcome' | 'studies' | 'artifacts' | 'profile' | 'account';

interface Artifact {
  id: number;
  title: string;
  description?: string;
  filename: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  artifact_type: string;
  created_at: string;
  updated_at: string;
  uploaded_by: {
    id: number;
    name: string;
    email: string;
    role: string;
  };
  studies: Array<{
    id: number;
    title: string;
  }>;
  participant_count?: number;
  reviewer_modifications?: number;
}

interface ArtifactMetadata {
  artifact: Artifact;
  participant_count: number;
  reviewer_modifications: number;
}

export default function ProjectManagerHome() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { addNotification } = useNotification()
  const { theme, toggleTheme } = useTheme()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('welcome')
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [studies, setStudies] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ account: false })
  const [selectedArtifact, setSelectedArtifact] = useState<Artifact | null>(null)
  const [showMetadataModal, setShowMetadataModal] = useState(false)
  const [artifactMetadata, setArtifactMetadata] = useState<ArtifactMetadata | null>(null)
  const [metadataLoading, setMetadataLoading] = useState(false)

  // Refs for click outside
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Check if user is project manager
    if (user && user.role !== 'project_manager') {
      router.push('/')
    }
  }, [user, router])

  useEffect(() => {
    // Fetch data on component mount for welcome panel statistics, only if user is loaded
    if (user) {
      fetchStudies()
      fetchArtifacts()
    }
  }, [user])

  const logout = () => {
    clearUser()
    try { localStorage.removeItem('authToken') } catch {}
    try { localStorage.removeItem('refreshToken') } catch {}
    try { localStorage.removeItem('userEmail') } catch {}
    router.push('/')
  }

  const getAuthToken = () => {
    try { return localStorage.getItem('authToken') || '' } catch { return '' }
  };

  const toggleSection = (section: string) => {
    setExpanded(prev => ({ ...prev, [section]: !prev[section] }))
  }

  const fetchStudies = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/project-manager/studies/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setStudies(data.studies || [])
      } else {
        console.error('Failed to fetch studies:', res.status, res.statusText)
        addNotification('Failed to fetch studies', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching studies', 'error')
    } finally {
      setLoading(false)
    }
  }

  const fetchArtifacts = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      console.log('Fetching artifacts with token:', token ? 'present' : 'missing')
      const res = await fetch(`${API}/api/project-manager/artifacts/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      console.log('Fetch response status:', res.status, res.statusText)
      if (res.ok) {
        const data = await res.json()
        console.log('Fetched artifacts:', data.artifacts?.length || 0)
        setArtifacts(data.artifacts || [])
      } else {
        console.error('Failed to fetch artifacts:', res.status, res.statusText)
        addNotification('Failed to fetch artifacts', 'error')
      }
    } catch (e) {
      console.error('Error fetching artifacts:', e)
      addNotification('Error fetching artifacts', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (selectedPanel === 'studies') {
      fetchStudies()
    } else if (selectedPanel === 'artifacts') {
      fetchArtifacts()
    }
  }, [selectedPanel])

  const handleViewMetadata = async (artifact: Artifact) => {
    setSelectedArtifact(artifact)
    setMetadataLoading(true)
    setShowMetadataModal(true)

    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/metadata/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setArtifactMetadata(data)
      } else {
        addNotification('Failed to fetch artifact metadata', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching artifact metadata', 'error')
    } finally {
      setMetadataLoading(false)
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const isActive = (panel: PanelType) => selectedPanel === panel

  const subItemStyle = (panel: PanelType) => ({
    ...sideStyles.subItem,
    ...(isActive(panel) ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
  })

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Project Manager Dashboard</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/project-manager/home')}>
            <Image src={logo} alt="Evalify" width={90} height={45} />
            <span style={{ marginLeft: 12, fontWeight: 'bold', fontSize: 18 }}>Project Manager Dashboard</span>
        </div>
        <div style={headerStyles.right}>
          <button
            onClick={toggleTheme}
            style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: 'var(--panel-bg)', color: 'var(--text)', cursor: 'pointer', marginRight: 12 }}
          >
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
          <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 12 }}>Menu</div>

            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('welcome') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('welcome')}
            >
              <span>Welcome</span>
            </div>

            <div style={{ height: 8 }} />

            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('studies') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('studies')}
            >
              <span>Study Management</span>
            </div>

            <div style={{ height: 8 }} />

            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('artifacts') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('artifacts')}
            >
              <span>Artifact Metadata</span>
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
                  <button onClick={() => { clearUser(); router.push('/?logged_out=1') }} style={{ ...sideStyles.subItem, background: 'var(--danger)', color: 'white', border: '1px solid var(--text)' }}>Logout</button>
                </div>
              )}
            </div>
          </nav>
        </aside>

        <div style={mainStyles.content}>
          {selectedPanel === 'welcome' && (
            <div style={contentStyles.panelCard}>
              <h2>Welcome to Project Manager Dashboard</h2>
              <p>As a project manager, you can oversee studies and view detailed artifact metadata to ensure data integrity and track evaluation progress.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20, marginTop: 20 }}>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{studies.length}</div>
                    <div style={{ color: 'var(--muted)' }}>Managed Studies</div>
                </div>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{artifacts.length}</div>
                    <div style={{ color: 'var(--muted)' }}>Total Artifacts</div>
                </div>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>
                      {artifacts.reduce((sum, artifact) => sum + (artifact.participant_count || 0), 0)}
                    </div>
                    <div style={{ color: 'var(--muted)' }}>Total Evaluations</div>
                </div>
              </div>
            </div>
          )}

          {selectedPanel === 'studies' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>Study Management</h2>
                <button onClick={fetchStudies} style={contentStyles.secondaryBtn}>Refresh</button>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
                  {studies.map(study => (
                    <div key={study.id} style={{ padding: 16, background: 'var(--bg)', borderRadius: 8, border: '1px solid var(--border)' }}>
                      <h3 style={{ margin: '0 0 8px 0' }}>{study.title}</h3>
                      <p style={{ margin: '0 0 12px 0', color: 'var(--muted)', fontSize: 14 }}>{study.description}</p>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                          Created: {formatDate(study.created_at)}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {study.participant_count || 0} participants
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {selectedPanel === 'artifacts' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>Artifact Metadata</h2>
                <button onClick={fetchArtifacts} style={contentStyles.secondaryBtn}>Refresh</button>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: 12 }}>Title</th>
                        <th style={{ padding: 12 }}>Type</th>
                        <th style={{ padding: 12 }}>Size</th>
                        <th style={{ padding: 12 }}>Uploaded By</th>
                        <th style={{ padding: 12 }}>Upload Date</th>
                        <th style={{ padding: 12 }}>Studies</th>
                        <th style={{ padding: 12 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {artifacts.map(artifact => (
                        <tr key={artifact.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: 12 }}>{artifact.title}</td>
                          <td style={{ padding: 12 }}>{artifact.artifact_type}</td>
                          <td style={{ padding: 12 }}>{formatFileSize(artifact.file_size)}</td>
                          <td style={{ padding: 12 }}>{artifact.uploaded_by.name} ({artifact.uploaded_by.role})</td>
                          <td style={{ padding: 12 }}>{formatDate(artifact.created_at)}</td>
                          <td style={{ padding: 12 }}>
                            {artifact.studies.length > 0 ? artifact.studies.map(s => s.title).join(', ') : 'Standalone'}
                          </td>
                          <td style={{ padding: 12 }}>
                            <button
                              onClick={() => handleViewMetadata(artifact)}
                              style={contentStyles.secondaryBtn}
                            >
                              View Metadata
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {selectedPanel === 'profile' && (
            <div style={contentStyles.panelCard}>
              <h2>Update Profile</h2>
              <UpdateProfileForm />
            </div>
          )}
        </div>
      </main>

      {/* Artifact Metadata Modal */}
      {showMetadataModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
          <div style={{ width: '90%', maxWidth: 600, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', overflow: 'auto', maxHeight: '90vh' }}>
            <div style={{ padding: 20, borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Artifact Metadata</h3>
              <button onClick={() => { setShowMetadataModal(false); setArtifactMetadata(null); }} style={{ background: 'none', border: 'none', fontSize: 20 }}>✕</button>
            </div>
            <div style={{ padding: 20 }}>
              {metadataLoading ? (
                <div>Loading metadata...</div>
              ) : artifactMetadata ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <strong>Artifact Name:</strong> {artifactMetadata.artifact.title}
                  </div>
                  <div>
                    <strong>Type:</strong> {artifactMetadata.artifact.artifact_type}
                  </div>
                  <div>
                    <strong>File Size:</strong> {formatFileSize(artifactMetadata.artifact.file_size)}
                  </div>
                  <div>
                    <strong>Upload Date:</strong> {formatDate(artifactMetadata.artifact.created_at)}
                  </div>
                  <div>
                    <strong>Last Modified:</strong> {formatDate(artifactMetadata.artifact.updated_at)}
                  </div>
                  <div>
                    <strong>Uploaded By:</strong> {artifactMetadata.artifact.uploaded_by.name} ({artifactMetadata.artifact.uploaded_by.role})
                  </div>
                  <div>
                    <strong>Participants Evaluated:</strong> {artifactMetadata.participant_count}
                  </div>
                  <div>
                    <strong>Reviewer Modifications:</strong> {artifactMetadata.reviewer_modifications}
                  </div>
                  <div>
                    <strong>Associated Studies:</strong> {artifactMetadata.artifact.studies.length > 0 ? artifactMetadata.artifact.studies.map(s => s.title).join(', ') : 'Standalone'}
                  </div>
                  {artifactMetadata.artifact.description && (
                    <div>
                      <strong>Description:</strong> {artifactMetadata.artifact.description}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ color: '#dc2626' }}>Unable to fetch artifact details</div>
              )}
            </div>
          </div>
        </div>
      )}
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
}

const mainStyles = {
  container: { display: 'flex', gap: 20, padding: 20 } as React.CSSProperties,
  sidebar: { width: 260 } as React.CSSProperties,
  content: { flex: 1 } as React.CSSProperties,
}

const sideStyles = {
  navCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)' } as React.CSSProperties,
  sectionTitle: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', cursor: 'pointer', borderRadius: 6, background: 'var(--bg)', marginBottom: 4 } as React.CSSProperties,
  subItem: { padding: '6px 12px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer', textAlign: 'left' } as React.CSSProperties,
}

const contentStyles = {
  panelCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)', marginBottom: 12 } as React.CSSProperties,
  secondaryBtn: { padding: '8px 12px', background: 'var(--bg)', color: 'var(--link)', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
}
