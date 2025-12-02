

import Head from 'next/head'
import NextImage from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import { useStudies } from '../../contexts/StudiesContext'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import ParticipantEvaluationView from '../../components/ParticipantEvaluationView'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'welcome' | 'studies' | 'invitations' | 'account' | 'profile' | 'study' | 'evaluation';

interface EvaluationTask {
  id: number;
  study_id: number;
  study_title: string;
  study_description: string;
  title: string;
  description: string;
  task_type: string;
  evaluation_method: string;
  time_limit_minutes: number;
  instructions: string;
  evaluation_id?: number;
  evaluation_status?: string;
  started_at?: string;
  completed_at?: string;
}

interface Artifact {
  id: number;
  title: string;
  description?: string;
  filename: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  artifact_type: string;
}

export default function ParticipantHome() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { studies, setStudies } = useStudies()
  const { theme, toggleTheme } = useTheme()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('welcome')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ 
    welcome: true, 
    studies: true, 
    invitations: true,
    account: false 
  })

  const toggleSection = (key: string) => setExpanded(s => ({ ...s, [key]: !s[key] }))
  const [openedStudy, setOpenedStudy] = useState<any | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [studyTasks, setStudyTasks] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // New state for split lists
  const [invitations, setInvitations] = useState<any[]>([])
  const [myStudies, setMyStudies] = useState<any[]>([])
  
  // Evaluation tasks state
  const [selectedTask, setSelectedTask] = useState<EvaluationTask | null>(null)
  const [taskArtifacts, setTaskArtifacts] = useState<Artifact[]>([])
  const [currentEvaluationId, setCurrentEvaluationId] = useState<number | null>(null)
  const [showEvaluationView, setShowEvaluationView] = useState(false)
  
  // Notification states
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  // Helper to read auth token
  const getAuthToken = () => {
    try { return localStorage.getItem('authToken') || '' } catch { return '' }
  }

  // Fetch notifications
  const fetchNotifications = async () => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/notifications/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setNotifications(data)
        setUnreadCount(data.filter((n: any) => !n.is_read).length)
      }
    } catch (e) {
      console.error('Failed to fetch notifications:', e)
    }
  }

  // Mark notification as read
  const markAsRead = async (notificationId: number) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/notifications/${notificationId}/read/`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        // Refresh notifications to remove the read one
        fetchNotifications()
        setUnreadCount(c => Math.max(0, c - 1))
      }
    } catch (e) {
      console.error('Failed to mark notification as read:', e)
    }
  }

  useEffect(() => {
    fetchNotifications()
    // Poll for new notifications every 30 seconds
    const interval = setInterval(fetchNotifications, 30000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const fetchStudies = async () => {
      setLoading(true)
      try {
        const token = getAuthToken()
        
        // Fetch Invitations
        const invRes = await fetch(`${API}/api/projects/?role=participant&statuses=invited`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (invRes.ok) {
            const invData = await invRes.json()
            setInvitations(invData)
        }

        // Fetch My Studies
        const myRes = await fetch(`${API}/api/projects/?role=participant&statuses=active,approved,completed,dropped,quiz_completed`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (myRes.ok) {
            const myData = await myRes.json()
            setMyStudies(myData)
            setStudies(myData)
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load studies')
      } finally {
        setLoading(false)
      }
    }
    fetchStudies()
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
    // Fetch tasks for this study
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/projects/${study.id}/tasks/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setStudyTasks(data)
      }
    } catch (e) {
      console.error('Error fetching study details:', e)
      setStudyTasks([])
    }
  }

  // Start evaluation
  const startEvaluation = async (task: EvaluationTask) => {
    try {
      const token = getAuthToken()
      
      // Start/create evaluation
      const evalRes = await fetch(`${API}/api/evaluations/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ task_id: task.id })
      })
      
      if (!evalRes.ok) {
        throw new Error('Failed to start evaluation')
      }
      
      const evalData = await evalRes.json()
      setCurrentEvaluationId(evalData.id)
      
      // Fetch task artifacts
      const artifactsRes = await fetch(`${API}/api/participant/evaluation-tasks/${task.id}/artifacts/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      
      if (artifactsRes.ok) {
        const artifacts = await artifactsRes.json()
        setTaskArtifacts(artifacts)
      }
      
      setSelectedTask(task)
      setShowEvaluationView(true)
    } catch (e) {
      console.error('Error starting evaluation:', e)
      alert('Failed to start evaluation')
    }
  }

  // Complete evaluation
  const completeEvaluation = async () => {
    if (!currentEvaluationId) return
    
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/evaluations/${currentEvaluationId}/complete/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        }
      })
      
      if (!res.ok) {
        throw new Error('Failed to complete evaluation')
      }
      
      alert('Evaluation completed successfully!')
      setShowEvaluationView(false)
      setSelectedTask(null)
      setCurrentEvaluationId(null)
      setTaskArtifacts([])
      
      // Refresh tasks if needed
      if (openedStudy) {
          openStudyPanel(openedStudy)
      }
    } catch (e) {
      console.error('Error completing evaluation:', e)
      alert('Failed to complete evaluation')
    }
  }

  // Join study (for approved users)
  const joinStudy = async (studyId: number) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/projects/${studyId}/accept-invitation/`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      
      if (res.ok) {
        alert('You have successfully joined the study!')
        // Refresh studies
        window.location.reload()
      } else {
        throw new Error('Failed to join study')
      }
    } catch (e) {
      console.error('Error joining study:', e)
      alert('Failed to join study')
    }
  }

  const closeEvaluationView = () => {
    setShowEvaluationView(false)
    setSelectedTask(null)
    setCurrentEvaluationId(null)
    setTaskArtifacts([])
  }

  return (
    <>
      {showEvaluationView && selectedTask && currentEvaluationId ? (
        <ParticipantEvaluationView
          task={selectedTask}
          artifacts={taskArtifacts}
          evaluationId={currentEvaluationId}
          onComplete={completeEvaluation}
          onClose={closeEvaluationView}
        />
      ) : (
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
            style={{...headerStyles.iconBtn, position: 'relative'}}
            aria-label="Notifications"
            ref={notifRef as any}
          >
            🔔
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute',
                top: -4,
                right: -4,
                background: '#ef4444',
                color: 'white',
                borderRadius: '50%',
                width: 18,
                height: 18,
                fontSize: 11,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 600
              }}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          {showNotifications && (
            <div style={notificationStyles.panel} role="dialog" aria-label="Notifications">
              <div style={notificationStyles.header}>
                Notifications
                {unreadCount > 0 && <span style={{ marginLeft: 8, color: 'var(--muted)', fontSize: 13 }}>({unreadCount} unread)</span>}
              </div>
              <div style={notificationStyles.body}>
                {notifications.length === 0 ? (
                  <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 20 }}>No notifications yet.</div>
                ) : (
                  <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                    {notifications.map((notif: any) => (
                      <div
                        key={notif.id}
                        style={{
                          padding: 12,
                          borderBottom: '1px solid var(--border)',
                          background: notif.is_read ? 'transparent' : 'rgba(59, 130, 246, 0.05)',
                          cursor: 'pointer',
                          transition: 'background 0.2s'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg)'}
                        onMouseLeave={(e) => e.currentTarget.style.background = notif.is_read ? 'transparent' : 'rgba(59, 130, 246, 0.05)'}
                        onClick={() => {
                          if (!notif.is_read) {
                            markAsRead(notif.id)
                          }
                          setShowNotifications(false)
                          // Navigate to action URL if available
                          if (notif.action_url) {
                            router.push(notif.action_url)
                          }
                        }}
                      >
                        <div style={{
                          fontWeight: notif.is_read ? 400 : 600,
                          marginBottom: 4,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8
                        }}>
                          {!notif.is_read && (
                            <span style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: '#3b82f6',
                              flexShrink: 0
                            }}></span>
                          )}
                          {notif.title}
                        </div>
                        <div style={{
                          fontSize: 13,
                          color: 'var(--muted)',
                          marginBottom: 4
                        }}>
                          {notif.message}
                        </div>
                        <div style={{
                          fontSize: 11,
                          color: 'var(--muted)'
                        }}>
                          {new Date(notif.created_at).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
            <nav style={sideStyles.navCard}>
            {/* Header with gradient */}
            <div style={{ 
              fontWeight: 700, 
              marginBottom: 20,
              fontSize: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              paddingBottom: 16,
              borderBottom: '1px solid var(--border)',
            }}>
              <span style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
              }}>📋</span>
              <span>Menu</span>
            </div>

            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(selectedPanel === 'welcome' ? { 
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
                } : {}),
              }}
              onClick={() => { toggleSection('welcome'); setSelectedPanel('welcome') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'welcome') e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)'; }}
              onMouseLeave={(e) => { if (selectedPanel !== 'welcome') e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📊</span>
                <span>Welcome & Statistics</span>
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['welcome'] ? '▼' : '▶'}</span>
            </div>

            <div style={{ height: 10 }} />

            {/* Invitations accordion */}
            <div
              style={{ 
                ...sideStyles.sectionTitle, 
                ...(selectedPanel === 'invitations' ? { 
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
                } : {}) 
              }}
              onClick={() => { toggleSection('invitations'); setSelectedPanel('invitations') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'invitations') e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)'; }}
              onMouseLeave={(e) => { if (selectedPanel !== 'invitations') e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📩</span>
                <span>Invitations</span>
                {invitations.length > 0 && (
                  <span style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 10,
                    background: selectedPanel === 'invitations' ? 'rgba(255,255,255,0.2)' : 'rgba(16, 185, 129, 0.15)',
                    color: selectedPanel === 'invitations' ? 'white' : '#10b981',
                    fontWeight: 600,
                  }}>{invitations.length}</span>
                )}
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['invitations'] ? '▼' : '▶'}</span>
            </div>
            {expanded['invitations'] && (
              <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(16, 185, 129, 0.3)', paddingLeft: 12 }}>
                {invitations && invitations.length > 0 ? invitations.map((s: any) => (
                  <div 
                    key={s.id} 
                    style={{ 
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--bg)',
                      fontSize: 13,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      color: 'var(--link)',
                    }}
                    onClick={() => router.push(`/participant/study-invitation?study_id=${s.id}`)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <span style={{ fontSize: 10, color: '#10b981' }}>●</span>
                    {s.title}
                  </div>
                )) : (
                  <div style={{ color: 'var(--muted)', fontSize: 13, padding: '8px 12px' }}>No pending invitations</div>
                )}
              </div>
            )}

            <div style={{ height: 10 }} />

            {/* My Studies accordion */}
            <div
              style={{ 
                ...sideStyles.sectionTitle, 
                ...(selectedPanel === 'studies' ? { 
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
                } : {}) 
              }}
              onClick={() => { toggleSection('studies'); setSelectedPanel('studies') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'studies') e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)'; }}
              onMouseLeave={(e) => { if (selectedPanel !== 'studies') e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📚</span>
                <span>My Studies</span>
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['studies'] ? '▼' : '▶'}</span>
            </div>
            {expanded['studies'] && (
              <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(16, 185, 129, 0.3)', paddingLeft: 12 }}>
                {myStudies && myStudies.length > 0 ? myStudies.map((s: any) => (
                  <div 
                    key={s.id} 
                    style={{ 
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--bg)',
                      fontSize: 13,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      color: 'var(--link)',
                    }}
                    onClick={() => openStudyPanel(s)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <span style={{ fontSize: 10, color: '#10b981' }}>●</span>
                    {s.title}
                  </div>
                )) : (
                  <div style={{ color: 'var(--muted)', fontSize: 13, padding: '8px 12px' }}>You haven't joined any studies yet</div>
                )}
              </div>
            )}
            
            <div style={{ height: 10 }} />
            
            {/* Account Panel */}
            <div
              style={{ 
                ...sideStyles.sectionTitle, 
                ...(selectedPanel === 'account' ? { 
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
                } : {}) 
              }}
              onClick={() => { toggleSection('account'); setSelectedPanel('account') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'account') e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)'; }}
              onMouseLeave={(e) => { if (selectedPanel !== 'account') e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>👤</span>
                <span>Account</span>
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['account'] ? '▼' : '▶'}</span>
            </div>
            {expanded['account'] && (
              <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(16, 185, 129, 0.3)', paddingLeft: 12 }}>
                <button 
                  style={{ ...sideStyles.subItem, width: '100%', color: 'var(--contrast-text)', display: 'flex', alignItems: 'center', gap: 8 }} 
                  onClick={() => setSelectedPanel('profile')}
                >
                  <span>✏️</span> Update Profile
                </button>
                <button
                  style={{ 
                    ...sideStyles.subItem, 
                    width: '100%', 
                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', 
                    color: 'white', 
                    border: 'none',
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: 8,
                    boxShadow: '0 2px 8px rgba(239, 68, 68, 0.3)',
                  }}
                  onClick={() => {
                    try {
                      localStorage.removeItem('authToken');
                      localStorage.removeItem('refreshToken');
                      localStorage.removeItem('userEmail');
                    } catch {}
                    clearUser();
                    window.location.href = '/?logged_out=1';
                  }}
                ><span>🚪</span> Logout</button>
              </div>
            )}
          </nav>
        </aside>

        <section style={mainStyles.content}>
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>
              {selectedPanel === 'welcome' ? 'Welcome!' :
                selectedPanel === 'invitations' ? 'Invitations' :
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
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{invitations.length}</div>
                    <div style={{ color: 'var(--muted)' }}>Invitations</div>
                  </div>
                  <div style={{ padding: 12, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{myStudies.length}</div>
                    <div style={{ color: 'var(--muted)' }}>Active Studies</div>
                  </div>
                </div>
              </div>
            )}

            {selectedPanel === 'invitations' && (
              <div style={contentStyles.panelCard}>
                <h3>Pending Invitations</h3>
                {invitations && invitations.length > 0 ? (
                    <div style={{ display: 'grid', gap: 16 }}>
                        {invitations.map((s: any) => (
                            <div key={s.id} style={{ 
                                padding: 16, 
                                background: 'var(--bg)', 
                                borderRadius: 8, 
                                border: '1px solid var(--border)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                            }}>
                                <div>
                                    <h4 style={{ margin: '0 0 8px 0' }}>{s.title}</h4>
                                    <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>{s.description}</p>
                                    <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
                                        Invited by: {s.creator_email}
                                    </div>
                                </div>
                                <button 
                                    onClick={() => router.push(`/participant/study-invitation?study_id=${s.id}`)}
                                    style={{
                                        padding: '8px 16px',
                                        background: 'var(--accent)',
                                        color: 'white',
                                        border: 'none',
                                        borderRadius: 6,
                                        cursor: 'pointer',
                                        fontWeight: 600
                                    }}
                                >
                                    View Invitation
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div style={{ color: 'var(--muted)' }}>No pending invitations.</div>
                )}
              </div>
            )}

            {selectedPanel === 'studies' && (
              <div style={contentStyles.panelCard}>
                <h3>My Studies</h3>
                {myStudies && myStudies.length > 0 ? (
                    <div style={{ display: 'grid', gap: 16 }}>
                        {myStudies.map((s: any) => (
                            <div key={s.id} style={{ 
                                padding: 16, 
                                background: 'var(--bg)', 
                                borderRadius: 8, 
                                border: '1px solid var(--border)',
                                cursor: 'pointer'
                            }} onClick={() => openStudyPanel(s)}>
                                <h4 style={{ margin: '0 0 8px 0' }}>{s.title}</h4>
                                <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>{s.description}</p>
                                <div style={{ marginTop: 8, fontSize: 12, display: 'flex', gap: 12 }}>
                                    {(() => {
                                        const status = s.user_enrollment_status;
                                        let badge = { bg: '#f3f4f6', color: '#4b5563', text: 'Enrolled' };

                                        switch(status) {
                                            case 'active':
                                                badge = { bg: '#dcfce7', color: '#166534', text: 'Active' };
                                                break;
                                            case 'approved':
                                                badge = { bg: '#dbeafe', color: '#1e40af', text: 'Approved - Join Now' };
                                                break;
                                            case 'quiz_completed':
                                                badge = { bg: '#fef3c7', color: '#92400e', text: 'Pending Approval' };
                                                break;
                                            case 'completed':
                                                badge = { bg: '#f3f4f6', color: '#374151', text: 'Completed' };
                                                break;
                                            case 'rejected':
                                                badge = { bg: '#fee2e2', color: '#991b1b', text: 'Rejected' };
                                                break;
                                            case 'dropped':
                                                badge = { bg: '#fef3c7', color: '#854d0e', text: 'Dropped' };
                                                break;
                                            default:
                                                badge.text = status || 'Enrolled';
                                        }

                                        return (
                                            <span style={{
                                                padding: '2px 8px',
                                                borderRadius: 10,
                                                background: badge.bg,
                                                color: badge.color,
                                                fontWeight: 600
                                            }}>
                                                {badge.text}
                                            </span>
                                        );
                                    })()}
                                    <span style={{ color: 'var(--muted)' }}>{s.task_count} Tasks</span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div style={{ color: 'var(--muted)' }}>You haven't joined any studies yet.</div>
                )}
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
              <div style={{ ...contentStyles.panelCard, padding: 0, overflow: 'hidden' }}>
                {/* Header */}
                <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', background: 'var(--bg)', display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                  <div>
                    <h2 style={{ margin: '0 0 8px 0', fontSize: 24 }}>{openedStudy.title}</h2>
                    <div style={{ color: 'var(--muted)', fontSize: 14 }}>
                      Study ID: {openedStudy.id} • {studyTasks.length} Tasks
                    </div>
                  </div>
                  <button 
                    onClick={() => { setSelectedPanel('studies'); setOpenedStudy(null); setStudyTasks([]); }}
                    style={{ 
                      padding: '8px 16px', 
                      background: 'transparent', 
                      color: 'var(--text)', 
                      border: '1px solid var(--border)', 
                      borderRadius: 8, 
                      cursor: 'pointer', 
                      fontWeight: 600
                    }}
                  >
                    Close
                  </button>
                </div>

                {/* Content */}
                <div style={{ padding: 24 }}>
                  <div style={{ marginBottom: 32 }}>
                    <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>About this Study</h3>
                    <p style={{ lineHeight: 1.6, color: 'var(--text)', margin: 0 }}>
                      {openedStudy.description || 'No description provided.'}
                    </p>
                  </div>

                  {/* If approved, show Join button */}
                  {openedStudy.user_enrollment_status === 'approved' && (
                      <div style={{ marginBottom: 32, padding: 20, background: '#eff6ff', borderRadius: 12, border: '1px solid #bfdbfe' }}>
                          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px 0', color: '#1e40af' }}>You have been approved!</h3>
                          <p style={{ margin: '0 0 16px 0', color: '#1e3a8a' }}>The researcher has approved your participation. You can now join the study to start tasks.</p>
                          <button 
                              onClick={() => joinStudy(openedStudy.id)}
                              style={{ padding: '10px 20px', background: '#2563eb', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}
                          >
                              Join Study
                          </button>
                      </div>
                  )}

                  {/* Progress Section */}
                  <div style={{ marginBottom: 32, padding: 20, background: 'var(--bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0' }}>Your Progress</h3>
                    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 14, fontWeight: 600 }}>
                          <span>Tasks Completed</span>
                          <span>{studyTasks.filter(t => t.evaluation_status === 'completed').length} / {studyTasks.length}</span>
                        </div>
                        <div style={{ height: 8, background: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
                          <div style={{ 
                            height: '100%', 
                            background: '#10b981', 
                            width: `${studyTasks.length > 0 ? (studyTasks.filter(t => t.evaluation_status === 'completed').length / studyTasks.length) * 100 : 0}%`,
                            transition: 'width 0.3s ease'
                          }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Tasks Section */}
                  <div style={{ marginBottom: 32 }}>
                    <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 16 }}>Evaluation Tasks</h3>
                    {studyTasks && studyTasks.length > 0 ? (
                      <div style={{ display: 'grid', gap: 16 }}>
                        {studyTasks.map((task: any) => (
                          <div key={task.id} style={{ 
                            padding: 20, 
                            background: 'var(--bg)', 
                            borderRadius: 12, 
                            border: '1px solid var(--border)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 16
                          }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
                                <h4 style={{ margin: 0, fontSize: 16 }}>{task.title}</h4>
                                {task.evaluation_status === 'completed' ? (
                                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>Completed</span>
                                ) : task.evaluation_status === 'in_progress' ? (
                                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, background: '#fef3c7', color: '#92400e', fontWeight: 600 }}>In Progress</span>
                                ) : (
                                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, background: '#f3f4f6', color: '#4b5563', fontWeight: 600 }}>Not Started</span>
                                )}
                              </div>
                              <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>{task.description}</p>
                              {task.time_limit_minutes > 0 && (
                                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <span>⏱️</span> Time Limit: {task.time_limit_minutes} mins
                                </div>
                              )}
                            </div>
                            <button 
                              onClick={() => startEvaluation(task)}
                              disabled={task.evaluation_status === 'completed'}
                              style={{ 
                                padding: '10px 20px', 
                                background: task.evaluation_status === 'completed' ? 'var(--muted)' : 'var(--accent)', 
                                color: 'white', 
                                border: 'none', 
                                borderRadius: 8, 
                                cursor: task.evaluation_status === 'completed' ? 'not-allowed' : 'pointer',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                minWidth: 120
                              }} 
                            >
                              {task.evaluation_status === 'completed' ? 'Done' : task.evaluation_status === 'in_progress' ? 'Continue' : 'Start Task'}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ padding: 40, textAlign: 'center', background: 'var(--bg)', borderRadius: 12, border: '1px dashed var(--border)', color: 'var(--muted)' }}>
                        No evaluation tasks assigned to this study.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
        </div>
      )}
    </>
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
  sidebar: { width: 260, minWidth: 260, flexShrink: 0 } as React.CSSProperties,
  content: { flex: 1, minWidth: 0, overflow: 'hidden' } as React.CSSProperties,
}

const sideStyles = {
  navCard: { 
    background: 'var(--panel-bg)', 
    padding: 20, 
    borderRadius: 16, 
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)',
    border: '1px solid var(--border)',
  } as React.CSSProperties,
  sectionTitle: { 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    padding: '12px 14px', 
    cursor: 'pointer', 
    borderRadius: 10, 
    background: 'var(--bg)',
    fontWeight: 500,
    fontSize: 14,
    transition: 'all 0.2s ease',
    border: '1px solid transparent',
  } as React.CSSProperties,
  subItem: { 
    padding: '10px 14px', 
    borderRadius: 8, 
    background: 'var(--panel-bg)', 
    border: '1px solid var(--border)', 
    textAlign: 'left', 
    cursor: 'pointer',
    fontSize: 13,
    transition: 'all 0.2s ease',
  } as React.CSSProperties,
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
