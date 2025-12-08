import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../../contexts/AuthContext'
import { useNotification } from '../../contexts/NotificationContext'
import { useTheme } from '../../contexts/ThemeContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'dashboard' | 'studies' | 'study-detail' | 'researchers' | 'artifacts' | 'profile'

interface DashboardMetrics {
  total_researchers: number
  pending_invitations: number
  total_studies: number
  active_studies: number
  total_artifacts: number
  total_participants: number
}

interface Researcher {
  id: number
  email: string
  first_name: string
  last_name: string
  organization: string
  is_active: boolean
  invitation_status?: string
  invited_at?: string
  responded_at?: string
  notes?: string
  study_count: number
  artifact_count: number
  total_participants?: number
}

interface Study {
  id: number
  title: string
  description: string
  objectives?: string
  status: string
  created_at: string
  start_date?: string
  end_date?: string
  max_participants?: number
  min_participants?: number
  blind_evaluation?: boolean
  instructions?: string
  researcher_id: number
  researcher_email: string
  researcher_name: string
  researcher_organization?: string
  participant_count: number
  completed_participants?: number
  artifact_count: number
  task_count?: number
  reviewer_count?: number
}

interface Artifact {
  id: number
  title: string
  description?: string
  filename: string
  file_path: string
  file_size: number
  mime_type: string
  artifact_type: string
  created_at: string
  updated_at: string
  uploaded_by: {
    id: number
    name: string
    email: string
    role: string
  }
  studies: Array<{ id: number; title: string }>
  participant_count?: number
  reviewer_modifications?: number
}

interface Activity {
  activity_type: string
  title: string
  actor_name: string
  timestamp: string
}

interface StudyDetail {
  study: Study
  participants: Array<{
    id: number
    email: string
    first_name: string
    last_name: string
    enrollment_status: string
    enrolled_at: string
    completed_at?: string
  }>
  artifacts: Array<{
    id: number
    title: string
    artifact_type: string
    file_size: number
    created_at: string
  }>
  tasks: Array<{
    id: number
    title: string
    description: string
    status: string
    created_at: string
  }>
  reviewers: Array<{
    id: number
    email: string
    first_name: string
    last_name: string
    status: string
  }>
}

export default function ProjectManagerHome() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { addNotification } = useNotification()
  const { theme, toggleTheme } = useTheme()

  const [selectedPanel, setSelectedPanel] = useState<PanelType>('dashboard')
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ account: false })

  // Dashboard state
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null)
  const [recentStudies, setRecentStudies] = useState<Study[]>([])
  const [recentActivities, setRecentActivities] = useState<Activity[]>([])

  // Studies state
  const [studies, setStudies] = useState<Study[]>([])
  const [studyFilter, setStudyFilter] = useState<string>('')

  // Study detail state
  const [selectedStudyId, setSelectedStudyId] = useState<number | null>(null)
  const [studyDetail, setStudyDetail] = useState<StudyDetail | null>(null)

  // Researchers state
  const [managedResearchers, setManagedResearchers] = useState<Researcher[]>([])
  const [availableResearchers, setAvailableResearchers] = useState<Researcher[]>([])
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [inviteNotes, setInviteNotes] = useState('')
  const [selectedResearcherToInvite, setSelectedResearcherToInvite] = useState<Researcher | null>(null)

  // Artifacts state
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [showMetadataModal, setShowMetadataModal] = useState(false)
  const [selectedArtifact, setSelectedArtifact] = useState<Artifact | null>(null)

  useEffect(() => {
    if (user && user.role !== 'project_manager') {
      router.push('/')
    }
  }, [user, router])

  const getAuthToken = useCallback(() => {
    try {
      return localStorage.getItem('userId') || ''
    } catch {
      return ''
    }
  }, [])

  const fetchDashboard = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/project-manager/dashboard/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setMetrics(data.metrics)
        setRecentStudies(data.recent_studies || [])
        setRecentActivities(data.recent_activities || [])
        setManagedResearchers(data.researchers || [])
      } else {
        const errData = await res.json().catch(() => ({}))
        addNotification(errData.detail || 'Failed to fetch dashboard', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching dashboard', 'error')
    } finally {
      setLoading(false)
    }
  }, [user, getAuthToken, addNotification])

  const fetchStudies = useCallback(async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      let url = `${API}/api/project-manager/studies/`
      if (studyFilter) url += `?status=${studyFilter}`

      const res = await fetch(url, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setStudies(data.studies || [])
      } else {
        addNotification('Failed to fetch studies', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching studies', 'error')
    } finally {
      setLoading(false)
    }
  }, [getAuthToken, addNotification, studyFilter])

  const fetchStudyDetail = useCallback(async (studyId: number) => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/project-manager/studies/${studyId}/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setStudyDetail(data)
      } else {
        addNotification('Failed to fetch study details', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching study details', 'error')
    } finally {
      setLoading(false)
    }
  }, [getAuthToken, addNotification])

  const fetchResearchers = useCallback(async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/project-manager/researchers/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setManagedResearchers(data.managed_researchers || [])
        setAvailableResearchers(data.available_researchers || [])
      } else {
        addNotification('Failed to fetch researchers', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching researchers', 'error')
    } finally {
      setLoading(false)
    }
  }, [getAuthToken, addNotification])

  const fetchArtifacts = useCallback(async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/project-manager/artifacts/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setArtifacts(data.artifacts || [])
      } else {
        addNotification('Failed to fetch artifacts', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching artifacts', 'error')
    } finally {
      setLoading(false)
    }
  }, [getAuthToken, addNotification])

  const inviteResearcher = async () => {
    if (!selectedResearcherToInvite) return
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/project-manager/researchers/invite/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          researcher_id: selectedResearcherToInvite.id,
          notes: inviteNotes,
        }),
      })
      if (res.ok) {
        addNotification('Invitation sent successfully', 'success')
        setShowInviteModal(false)
        setSelectedResearcherToInvite(null)
        setInviteNotes('')
        fetchResearchers()
      } else {
        const errData = await res.json().catch(() => ({}))
        addNotification(errData.detail || 'Failed to send invitation', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error sending invitation', 'error')
    }
  }

  const removeResearcher = async (researcherId: number) => {
    if (!confirm('Are you sure you want to remove this researcher from your managed list?')) return
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/project-manager/researchers/${researcherId}/remove/`, {
        method: 'POST',
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        addNotification('Researcher removed successfully', 'success')
        fetchResearchers()
      } else {
        addNotification('Failed to remove researcher', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error removing researcher', 'error')
    }
  }

  useEffect(() => {
    if (user) {
      fetchDashboard()
    }
  }, [user, fetchDashboard])

  useEffect(() => {
    if (selectedPanel === 'studies') fetchStudies()
    else if (selectedPanel === 'researchers') fetchResearchers()
    else if (selectedPanel === 'artifacts') fetchArtifacts()
    else if (selectedPanel === 'dashboard') fetchDashboard()
  }, [selectedPanel, fetchStudies, fetchResearchers, fetchArtifacts, fetchDashboard])

  useEffect(() => {
    if (selectedStudyId && selectedPanel === 'study-detail') {
      fetchStudyDetail(selectedStudyId)
    }
  }, [selectedStudyId, selectedPanel, fetchStudyDetail])

  const viewStudyDetail = (studyId: number) => {
    setSelectedStudyId(studyId)
    setSelectedPanel('study-detail')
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
    })
  }

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      draft: '#6b7280',
      active: '#10b981',
      in_progress: '#3b82f6',
      paused: '#f59e0b',
      completed: '#8b5cf6',
      archived: '#6b7280',
      pending: '#f59e0b',
      accepted: '#10b981',
      rejected: '#ef4444',
      removed: '#6b7280',
    }
    return colors[status] || '#6b7280'
  }

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'study_created':
        return '📚'
      case 'artifact_uploaded':
        return '📄'
      case 'participant_joined':
        return '👤'
      default:
        return '📌'
    }
  }

  const toggleSection = (section: string) => {
    setExpanded((prev) => ({ ...prev, [section]: !prev[section] }))
  }

  const isActive = (panel: PanelType) => selectedPanel === panel

  const navItemStyle = (panel: PanelType): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 12px',
    width: '100%',
    border: 'none',
    borderRadius: 6,
    background: isActive(panel) ? 'var(--accent)' : 'transparent',
    color: isActive(panel) ? 'var(--panel-bg)' : 'var(--text)',
    cursor: 'pointer',
    textAlign: 'left',
    fontSize: 14,
    marginBottom: 4,
  })

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Project Manager Dashboard</title>
      </Head>

      {/* Header */}
      <header style={styles.header}>
        <div style={styles.headerLeft} onClick={() => { setSelectedPanel('dashboard'); router.push('/project-manager/home') }}>
          <Image src={logo} alt="Evalify" width={90} height={45} />
          <span style={{ marginLeft: 12, fontWeight: 'bold', fontSize: 18 }}>Project Manager</span>
        </div>
        <div style={styles.headerRight}>
          <button onClick={toggleTheme} style={styles.themeBtn}>
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
          <span style={{ color: 'var(--muted)' }}>{user?.email}</span>
        </div>
      </header>

      <main style={styles.main}>
        {/* Sidebar */}
        <aside style={styles.sidebar}>
          <nav style={styles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 16, fontSize: 14 }}>NAVIGATION</div>

            <button style={navItemStyle('dashboard')} onClick={() => setSelectedPanel('dashboard')}>
              <span>📊</span> Dashboard
            </button>

            <button style={navItemStyle('researchers')} onClick={() => setSelectedPanel('researchers')}>
              <span>👥</span> Researchers
            </button>

            <button style={navItemStyle('studies')} onClick={() => setSelectedPanel('studies')}>
              <span>📚</span> Studies
            </button>

            <button style={navItemStyle('artifacts')} onClick={() => setSelectedPanel('artifacts')}>
              <span>📁</span> Artifacts
            </button>

            <div style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <div style={styles.sectionTitle} onClick={() => toggleSection('account')}>
                <span>⚙️ Account</span>
                <span>{expanded['account'] ? '▾' : '▸'}</span>
              </div>
              {expanded['account'] && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button onClick={() => setSelectedPanel('profile')} style={styles.subItem}>
                    Update Profile
                  </button>
                  <button
                    onClick={() => { clearUser(); router.push('/?logged_out=1') }}
                    style={{ ...styles.subItem, background: '#dc2626', color: 'white' }}
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          </nav>
        </aside>

        {/* Content */}
        <div style={styles.content}>
          {/* Dashboard Panel */}
          {selectedPanel === 'dashboard' && (
            <div>
              <h1 style={{ margin: '0 0 24px 0' }}>Dashboard Overview</h1>

              {/* Metrics Cards */}
              <div style={styles.metricsGrid}>
                <div style={{ ...styles.metricCard, borderLeft: '4px solid #3b82f6' }}>
                  <div style={styles.metricValue}>{metrics?.total_researchers || 0}</div>
                  <div style={styles.metricLabel}>Managed Researchers</div>
                </div>
                <div style={{ ...styles.metricCard, borderLeft: '4px solid #f59e0b' }}>
                  <div style={styles.metricValue}>{metrics?.pending_invitations || 0}</div>
                  <div style={styles.metricLabel}>Pending Invitations</div>
                </div>
                <div style={{ ...styles.metricCard, borderLeft: '4px solid #10b981' }}>
                  <div style={styles.metricValue}>{metrics?.total_studies || 0}</div>
                  <div style={styles.metricLabel}>Total Studies</div>
                </div>
                <div style={{ ...styles.metricCard, borderLeft: '4px solid #8b5cf6' }}>
                  <div style={styles.metricValue}>{metrics?.active_studies || 0}</div>
                  <div style={styles.metricLabel}>Active Studies</div>
                </div>
                <div style={{ ...styles.metricCard, borderLeft: '4px solid #ec4899' }}>
                  <div style={styles.metricValue}>{metrics?.total_artifacts || 0}</div>
                  <div style={styles.metricLabel}>Total Artifacts</div>
                </div>
                <div style={{ ...styles.metricCard, borderLeft: '4px solid #06b6d4' }}>
                  <div style={styles.metricValue}>{metrics?.total_participants || 0}</div>
                  <div style={styles.metricLabel}>Total Participants</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 24 }}>
                {/* Recent Studies */}
                <div style={styles.panelCard}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <h3 style={{ margin: 0 }}>Recent Studies</h3>
                    <button onClick={() => setSelectedPanel('studies')} style={styles.linkBtn}>
                      View All →
                    </button>
                  </div>
                  {loading ? (
                    <div>Loading...</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {recentStudies.slice(0, 5).map((study) => (
                        <div key={study.id} style={styles.listItem} onClick={() => viewStudyDetail(study.id)}>
                          <div>
                            <div style={{ fontWeight: 600 }}>{study.title}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>by {study.researcher_name}</div>
                          </div>
                          <span style={{ ...styles.badge, background: getStatusColor(study.status) }}>{study.status}</span>
                        </div>
                      ))}
                      {recentStudies.length === 0 && <div style={{ color: 'var(--muted)' }}>No studies yet</div>}
                    </div>
                  )}
                </div>

                {/* Recent Activities */}
                <div style={styles.panelCard}>
                  <h3 style={{ margin: '0 0 16px 0' }}>Recent Activities</h3>
                  {loading ? (
                    <div>Loading...</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {recentActivities.slice(0, 8).map((activity, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <span style={{ fontSize: 20 }}>{getActivityIcon(activity.activity_type)}</span>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 14 }}>{activity.title}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              {activity.actor_name} • {formatDateTime(activity.timestamp)}
                            </div>
                          </div>
                        </div>
                      ))}
                      {recentActivities.length === 0 && <div style={{ color: 'var(--muted)' }}>No recent activities</div>}
                    </div>
                  )}
                </div>
              </div>

              {/* Managed Researchers Quick View */}
              <div style={{ ...styles.panelCard, marginTop: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h3 style={{ margin: 0 }}>Your Researchers</h3>
                  <button onClick={() => setSelectedPanel('researchers')} style={styles.linkBtn}>
                    Manage →
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 16 }}>
                  {managedResearchers
                    .filter((r) => r.invitation_status === 'accepted')
                    .slice(0, 4)
                    .map((researcher) => (
                      <div key={researcher.id} style={styles.researcherCard}>
                        <div style={{ fontWeight: 600 }}>
                          {researcher.first_name} {researcher.last_name}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{researcher.email}</div>
                        <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 12 }}>
                          <span>{researcher.study_count} studies</span>
                          <span>{researcher.artifact_count} artifacts</span>
                        </div>
                      </div>
                    ))}
                  {managedResearchers.filter((r) => r.invitation_status === 'accepted').length === 0 && (
                    <div style={{ color: 'var(--muted)' }}>No researchers yet. Invite researchers to get started!</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Researchers Panel */}
          {selectedPanel === 'researchers' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <h1 style={{ margin: 0 }}>Researcher Management</h1>
                <button onClick={() => setShowInviteModal(true)} style={styles.primaryBtn}>
                  + Invite Researcher
                </button>
              </div>

              <div style={styles.panelCard}>
                <h3 style={{ margin: '0 0 16px 0' }}>Managed Researchers</h3>
                {loading ? (
                  <div>Loading...</div>
                ) : (
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>Name</th>
                        <th style={styles.th}>Email</th>
                        <th style={styles.th}>Organization</th>
                        <th style={styles.th}>Status</th>
                        <th style={styles.th}>Studies</th>
                        <th style={styles.th}>Artifacts</th>
                        <th style={styles.th}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {managedResearchers.map((researcher) => (
                        <tr key={researcher.id}>
                          <td style={styles.td}>
                            {researcher.first_name} {researcher.last_name}
                          </td>
                          <td style={styles.td}>{researcher.email}</td>
                          <td style={styles.td}>{researcher.organization || '-'}</td>
                          <td style={styles.td}>
                            <span style={{ ...styles.badge, background: getStatusColor(researcher.invitation_status || '') }}>
                              {researcher.invitation_status}
                            </span>
                          </td>
                          <td style={styles.td}>{researcher.study_count}</td>
                          <td style={styles.td}>{researcher.artifact_count}</td>
                          <td style={styles.td}>
                            {researcher.invitation_status === 'accepted' && (
                              <button onClick={() => removeResearcher(researcher.id)} style={styles.dangerBtn}>
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {!loading && managedResearchers.length === 0 && (
                  <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                    No researchers yet. Click &quot;Invite Researcher&quot; to get started.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Studies Panel */}
          {selectedPanel === 'studies' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <h1 style={{ margin: 0 }}>Studies Overview</h1>
                <div style={{ display: 'flex', gap: 12 }}>
                  <select value={studyFilter} onChange={(e) => setStudyFilter(e.target.value)} style={styles.select}>
                    <option value="">All Statuses</option>
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="in_progress">In Progress</option>
                    <option value="paused">Paused</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                  <button onClick={fetchStudies} style={styles.secondaryBtn}>
                    Refresh
                  </button>
                </div>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: 20 }}>
                  {studies.map((study) => (
                    <div key={study.id} style={styles.studyCard} onClick={() => viewStudyDetail(study.id)}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                        <h3 style={{ margin: 0, fontSize: 18 }}>{study.title}</h3>
                        <span style={{ ...styles.badge, background: getStatusColor(study.status) }}>{study.status}</span>
                      </div>
                      <p style={{ margin: '0 0 12px 0', color: 'var(--muted)', fontSize: 14, lineHeight: 1.5 }}>
                        {study.description?.substring(0, 120)}
                        {study.description && study.description.length > 120 ? '...' : ''}
                      </p>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12 }}>
                        <strong>Researcher:</strong> {study.researcher_name}
                      </div>
                      <div style={{ display: 'flex', gap: 16, fontSize: 13 }}>
                        <span>👥 {study.participant_count} participants</span>
                        <span>📄 {study.artifact_count} artifacts</span>
                        {study.task_count !== undefined && <span>✅ {study.task_count} tasks</span>}
                      </div>
                      {study.start_date && (
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 12 }}>
                          {formatDate(study.start_date)} {study.end_date ? `- ${formatDate(study.end_date)}` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {!loading && studies.length === 0 && (
                <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)' }}>
                  No studies found. Invite researchers and they will appear here once they create studies.
                </div>
              )}
            </div>
          )}

          {/* Study Detail Panel */}
          {selectedPanel === 'study-detail' && studyDetail && (
            <div>
              <button onClick={() => setSelectedPanel('studies')} style={{ ...styles.linkBtn, marginBottom: 16 }}>
                ← Back to Studies
              </button>

              <div style={styles.panelCard}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
                  <div>
                    <h1 style={{ margin: '0 0 8px 0' }}>{studyDetail.study.title}</h1>
                    <div style={{ color: 'var(--muted)' }}>
                      Created by {studyDetail.study.researcher_name} ({studyDetail.study.researcher_email})
                    </div>
                  </div>
                  <span style={{ ...styles.badge, background: getStatusColor(studyDetail.study.status), fontSize: 14, padding: '8px 16px' }}>
                    {studyDetail.study.status}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                  <div>
                    <h4 style={{ margin: '0 0 8px 0' }}>Description</h4>
                    <p style={{ margin: 0, color: 'var(--muted)' }}>{studyDetail.study.description || 'No description'}</p>
                  </div>
                  <div>
                    <h4 style={{ margin: '0 0 8px 0' }}>Objectives</h4>
                    <p style={{ margin: 0, color: 'var(--muted)' }}>{studyDetail.study.objectives || 'No objectives specified'}</p>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginTop: 24 }}>
                  <div style={styles.statBox}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{studyDetail.participants.length}</div>
                    <div style={{ color: 'var(--muted)', fontSize: 12 }}>Participants</div>
                  </div>
                  <div style={styles.statBox}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{studyDetail.artifacts.length}</div>
                    <div style={{ color: 'var(--muted)', fontSize: 12 }}>Artifacts</div>
                  </div>
                  <div style={styles.statBox}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{studyDetail.tasks.length}</div>
                    <div style={{ color: 'var(--muted)', fontSize: 12 }}>Tasks</div>
                  </div>
                  <div style={styles.statBox}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{studyDetail.reviewers.length}</div>
                    <div style={{ color: 'var(--muted)', fontSize: 12 }}>Reviewers</div>
                  </div>
                </div>
              </div>

              {/* Participants Table */}
              <div style={{ ...styles.panelCard, marginTop: 24 }}>
                <h3 style={{ margin: '0 0 16px 0' }}>Participants ({studyDetail.participants.length})</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Name</th>
                      <th style={styles.th}>Email</th>
                      <th style={styles.th}>Status</th>
                      <th style={styles.th}>Enrolled</th>
                      <th style={styles.th}>Completed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studyDetail.participants.map((p) => (
                      <tr key={p.id}>
                        <td style={styles.td}>
                          {p.first_name} {p.last_name}
                        </td>
                        <td style={styles.td}>{p.email}</td>
                        <td style={styles.td}>
                          <span style={{ ...styles.badge, background: getStatusColor(p.enrollment_status) }}>{p.enrollment_status}</span>
                        </td>
                        <td style={styles.td}>{formatDate(p.enrolled_at)}</td>
                        <td style={styles.td}>{p.completed_at ? formatDate(p.completed_at) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {studyDetail.participants.length === 0 && (
                  <div style={{ padding: 20, color: 'var(--muted)', textAlign: 'center' }}>No participants</div>
                )}
              </div>

              {/* Artifacts Table */}
              <div style={{ ...styles.panelCard, marginTop: 24 }}>
                <h3 style={{ margin: '0 0 16px 0' }}>Artifacts ({studyDetail.artifacts.length})</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Title</th>
                      <th style={styles.th}>Type</th>
                      <th style={styles.th}>Size</th>
                      <th style={styles.th}>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studyDetail.artifacts.map((a) => (
                      <tr key={a.id}>
                        <td style={styles.td}>{a.title}</td>
                        <td style={styles.td}>{a.artifact_type}</td>
                        <td style={styles.td}>{formatFileSize(a.file_size)}</td>
                        <td style={styles.td}>{formatDate(a.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {studyDetail.artifacts.length === 0 && (
                  <div style={{ padding: 20, color: 'var(--muted)', textAlign: 'center' }}>No artifacts</div>
                )}
              </div>

              {/* Tasks Table */}
              <div style={{ ...styles.panelCard, marginTop: 24 }}>
                <h3 style={{ margin: '0 0 16px 0' }}>Evaluation Tasks ({studyDetail.tasks.length})</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Title</th>
                      <th style={styles.th}>Description</th>
                      <th style={styles.th}>Status</th>
                      <th style={styles.th}>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studyDetail.tasks.map((t) => (
                      <tr key={t.id}>
                        <td style={styles.td}>{t.title}</td>
                        <td style={styles.td}>{t.description?.substring(0, 50) || '-'}</td>
                        <td style={styles.td}>
                          <span style={{ ...styles.badge, background: getStatusColor(t.status) }}>{t.status}</span>
                        </td>
                        <td style={styles.td}>{formatDate(t.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {studyDetail.tasks.length === 0 && (
                  <div style={{ padding: 20, color: 'var(--muted)', textAlign: 'center' }}>No tasks</div>
                )}
              </div>

              {/* Reviewers Table */}
              <div style={{ ...styles.panelCard, marginTop: 24 }}>
                <h3 style={{ margin: '0 0 16px 0' }}>Reviewers ({studyDetail.reviewers.length})</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Name</th>
                      <th style={styles.th}>Email</th>
                      <th style={styles.th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studyDetail.reviewers.map((r) => (
                      <tr key={r.id}>
                        <td style={styles.td}>
                          {r.first_name} {r.last_name}
                        </td>
                        <td style={styles.td}>{r.email}</td>
                        <td style={styles.td}>
                          <span style={{ ...styles.badge, background: getStatusColor(r.status) }}>{r.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {studyDetail.reviewers.length === 0 && (
                  <div style={{ padding: 20, color: 'var(--muted)', textAlign: 'center' }}>No reviewers</div>
                )}
              </div>
            </div>
          )}

          {/* Artifacts Panel */}
          {selectedPanel === 'artifacts' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <h1 style={{ margin: 0 }}>Artifact Metadata</h1>
                <button onClick={fetchArtifacts} style={styles.secondaryBtn}>
                  Refresh
                </button>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : (
                <div style={styles.panelCard}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>Title</th>
                        <th style={styles.th}>Type</th>
                        <th style={styles.th}>Size</th>
                        <th style={styles.th}>Uploaded By</th>
                        <th style={styles.th}>Date</th>
                        <th style={styles.th}>Studies</th>
                        <th style={styles.th}>Evaluations</th>
                        <th style={styles.th}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {artifacts.map((artifact) => (
                        <tr key={artifact.id}>
                          <td style={styles.td}>{artifact.title}</td>
                          <td style={styles.td}>{artifact.artifact_type}</td>
                          <td style={styles.td}>{formatFileSize(artifact.file_size)}</td>
                          <td style={styles.td}>{artifact.uploaded_by.name}</td>
                          <td style={styles.td}>{formatDate(artifact.created_at)}</td>
                          <td style={styles.td}>
                            {artifact.studies.length > 0 ? artifact.studies.map((s) => s.title).join(', ') : 'Standalone'}
                          </td>
                          <td style={styles.td}>{artifact.participant_count || 0}</td>
                          <td style={styles.td}>
                            <button
                              onClick={() => {
                                setSelectedArtifact(artifact)
                                setShowMetadataModal(true)
                              }}
                              style={styles.secondaryBtn}
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {artifacts.length === 0 && (
                    <div style={{ padding: 40, color: 'var(--muted)', textAlign: 'center' }}>No artifacts found</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Profile Panel */}
          {selectedPanel === 'profile' && (
            <div style={styles.panelCard}>
              <h2>Update Profile</h2>
              <UpdateProfileForm />
            </div>
          )}
        </div>
      </main>

      {/* Invite Researcher Modal */}
      {showInviteModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <div style={styles.modalHeader}>
              <h3 style={{ margin: 0 }}>Invite Researcher</h3>
              <button
                onClick={() => {
                  setShowInviteModal(false)
                  setSelectedResearcherToInvite(null)
                  setInviteNotes('')
                }}
                style={styles.closeBtn}
              >
                ✕
              </button>
            </div>
            <div style={styles.modalBody}>
              <div style={{ marginBottom: 16 }}>
                <label style={styles.label}>Select Researcher</label>
                <select
                  value={selectedResearcherToInvite?.id || ''}
                  onChange={(e) => {
                    const researcher = availableResearchers.find((r) => r.id === parseInt(e.target.value))
                    setSelectedResearcherToInvite(researcher || null)
                  }}
                  style={{ ...styles.select, width: '100%' }}
                >
                  <option value="">-- Select a researcher --</option>
                  {availableResearchers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.first_name} {r.last_name} ({r.email}) - {r.study_count} studies
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
                  value={inviteNotes}
                  onChange={(e) => setInviteNotes(e.target.value)}
                  placeholder="Add a note to your invitation..."
                  style={{ ...styles.select, width: '100%', minHeight: 100, resize: 'vertical' }}
                />
              </div>
              {availableResearchers.length === 0 && (
                <div style={{ padding: 20, color: 'var(--muted)', textAlign: 'center', background: 'var(--bg)', borderRadius: 8 }}>
                  No available researchers to invite. All researchers have already been invited.
                </div>
              )}
            </div>
            <div style={styles.modalFooter}>
              <button
                onClick={() => {
                  setShowInviteModal(false)
                  setSelectedResearcherToInvite(null)
                  setInviteNotes('')
                }}
                style={styles.secondaryBtn}
              >
                Cancel
              </button>
              <button
                onClick={inviteResearcher}
                disabled={!selectedResearcherToInvite}
                style={{ ...styles.primaryBtn, opacity: selectedResearcherToInvite ? 1 : 0.5 }}
              >
                Send Invitation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Artifact Metadata Modal */}
      {showMetadataModal && selectedArtifact && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <div style={styles.modalHeader}>
              <h3 style={{ margin: 0 }}>Artifact Details</h3>
              <button
                onClick={() => {
                  setShowMetadataModal(false)
                  setSelectedArtifact(null)
                }}
                style={styles.closeBtn}
              >
                ✕
              </button>
            </div>
            <div style={styles.modalBody}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <strong>Title:</strong> {selectedArtifact.title}
                </div>
                <div>
                  <strong>Type:</strong> {selectedArtifact.artifact_type}
                </div>
                <div>
                  <strong>File Size:</strong> {formatFileSize(selectedArtifact.file_size)}
                </div>
                <div>
                  <strong>MIME Type:</strong> {selectedArtifact.mime_type}
                </div>
                <div>
                  <strong>Uploaded By:</strong> {selectedArtifact.uploaded_by.name} ({selectedArtifact.uploaded_by.email})
                </div>
                <div>
                  <strong>Upload Date:</strong> {formatDateTime(selectedArtifact.created_at)}
                </div>
                <div>
                  <strong>Last Modified:</strong> {formatDateTime(selectedArtifact.updated_at)}
                </div>
                <div>
                  <strong>Participant Evaluations:</strong> {selectedArtifact.participant_count || 0}
                </div>
                <div>
                  <strong>Reviewer Modifications:</strong> {selectedArtifact.reviewer_modifications || 0}
                </div>
                <div>
                  <strong>Associated Studies:</strong>{' '}
                  {selectedArtifact.studies.length > 0 ? selectedArtifact.studies.map((s) => s.title).join(', ') : 'Standalone'}
                </div>
                {selectedArtifact.description && (
                  <div>
                    <strong>Description:</strong> {selectedArtifact.description}
                  </div>
                )}
              </div>
            </div>
            <div style={styles.modalFooter}>
              <button
                onClick={() => {
                  setShowMetadataModal(false)
                  setSelectedArtifact(null)
                }}
                style={styles.secondaryBtn}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 20px',
    background: 'var(--menu-bg)',
    color: 'var(--menu-text)',
    borderBottom: '1px solid var(--border)',
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    cursor: 'pointer',
  },
  headerRight: {
    display: 'flex',
    gap: 16,
    alignItems: 'center',
  },
  themeBtn: {
    padding: '6px 12px',
    borderRadius: 6,
    border: 'none',
    background: 'var(--panel-bg)',
    color: 'var(--text)',
    cursor: 'pointer',
  },
  main: {
    display: 'flex',
    gap: 24,
    padding: 24,
    minHeight: 'calc(100vh - 65px)',
  },
  sidebar: {
    width: 240,
    flexShrink: 0,
  },
  navCard: {
    background: 'var(--panel-bg)',
    padding: 16,
    borderRadius: 8,
    boxShadow: 'var(--card-shadow)',
  },
  sectionTitle: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 12px',
    cursor: 'pointer',
    borderRadius: 6,
    fontSize: 14,
  },
  subItem: {
    padding: '8px 12px',
    background: 'var(--bg)',
    color: 'var(--text)',
    border: '1px solid var(--border)',
    borderRadius: 6,
    cursor: 'pointer',
    textAlign: 'left',
    fontSize: 13,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  panelCard: {
    background: 'var(--panel-bg)',
    padding: 20,
    borderRadius: 8,
    boxShadow: 'var(--card-shadow)',
  },
  metricsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 16,
  },
  metricCard: {
    background: 'var(--panel-bg)',
    padding: 20,
    borderRadius: 8,
    boxShadow: 'var(--card-shadow)',
  },
  metricValue: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  metricLabel: {
    color: 'var(--muted)',
    fontSize: 13,
  },
  linkBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--link)',
    cursor: 'pointer',
    fontSize: 14,
  },
  primaryBtn: {
    padding: '10px 20px',
    background: 'var(--accent)',
    color: 'white',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
    fontWeight: 600,
  },
  secondaryBtn: {
    padding: '8px 14px',
    background: 'var(--bg)',
    color: 'var(--text)',
    border: '1px solid var(--border)',
    borderRadius: 6,
    cursor: 'pointer',
  },
  dangerBtn: {
    padding: '6px 12px',
    background: '#dc2626',
    color: 'white',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    fontSize: 12,
  },
  listItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    background: 'var(--bg)',
    borderRadius: 8,
    cursor: 'pointer',
  },
  badge: {
    padding: '4px 10px',
    borderRadius: 12,
    color: 'white',
    fontSize: 12,
    fontWeight: 500,
  },
  researcherCard: {
    padding: 16,
    background: 'var(--bg)',
    borderRadius: 8,
    border: '1px solid var(--border)',
  },
  studyCard: {
    padding: 20,
    background: 'var(--panel-bg)',
    borderRadius: 8,
    boxShadow: 'var(--card-shadow)',
    cursor: 'pointer',
    transition: 'transform 0.2s',
  },
  statBox: {
    padding: 16,
    background: 'var(--bg)',
    borderRadius: 8,
    textAlign: 'center',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  th: {
    padding: 12,
    textAlign: 'left',
    borderBottom: '2px solid var(--border)',
    fontWeight: 600,
    fontSize: 13,
  },
  td: {
    padding: 12,
    borderBottom: '1px solid var(--border)',
    fontSize: 14,
  },
  select: {
    padding: '10px 14px',
    borderRadius: 6,
    border: '1px solid var(--border)',
    background: 'var(--panel-bg)',
    color: 'var(--text)',
    fontSize: 14,
  },
  label: {
    display: 'block',
    marginBottom: 8,
    fontWeight: 500,
    fontSize: 14,
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
  },
  modal: {
    width: '90%',
    maxWidth: 600,
    background: 'var(--panel-bg)',
    borderRadius: 12,
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
    maxHeight: '90vh',
    overflow: 'auto',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottom: '1px solid var(--border)',
  },
  modalBody: {
    padding: 20,
  },
  modalFooter: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 12,
    padding: 20,
    borderTop: '1px solid var(--border)',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: 20,
    cursor: 'pointer',
    color: 'var(--text)',
  },
}
