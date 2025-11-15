
import Head from 'next/head'
import NextImage from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import { useStudies } from '../../contexts/StudiesContext'
import { useAuth } from '../../contexts/AuthContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import ParticipantEvaluationView from '../../components/ParticipantEvaluationView'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'welcome' | 'studies' | 'tasks' | 'account' | 'profile' | 'study' | 'evaluation';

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

interface Annotation {
  id?: number;
  artifact_id: number;
  annotation_text: string;
  highlighted_text?: string;
  start_position?: number;
  end_position?: number;
  line_number?: number;
  annotation_type?: string;
}

export default function ParticipantHome() {
  const router = useRouter()
  const { user } = useAuth()
  const { studies, setStudies, setArtifactsForStudy } = useStudies()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('welcome')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ 
    welcome: true, 
    studies: false, 
    tasks: false,
    account: false 
  })

  const toggleSection = (key: string) => setExpanded(s => ({ ...s, [key]: !s[key] }))
  const [openedStudy, setOpenedStudy] = useState<any | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [projectArtifacts, setProjectArtifacts] = useState<any[]>([])
  const [studyTasks, setStudyTasks] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  
  // Evaluation tasks state
  const [evaluationTasks, setEvaluationTasks] = useState<EvaluationTask[]>([])
  const [selectedTask, setSelectedTask] = useState<EvaluationTask | null>(null)
  const [taskArtifacts, setTaskArtifacts] = useState<Artifact[]>([])
  const [currentEvaluationId, setCurrentEvaluationId] = useState<number | null>(null)
  const [showEvaluationView, setShowEvaluationView] = useState(false)
  
  // Notification states
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  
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

  // Fetch evaluation tasks
  useEffect(() => {
    const fetchEvaluationTasks = async () => {
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/participant/evaluation-tasks/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (res.ok) {
          const data = await res.json()
          setEvaluationTasks(data)
        }
      } catch (e) {
        console.error('Failed to load evaluation tasks:', e)
      }
    }
    fetchEvaluationTasks()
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
    } catch {}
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
      
      // Refresh evaluation tasks
      const tasksRes = await fetch(`${API}/api/participant/evaluation-tasks/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (tasksRes.ok) {
        const data = await tasksRes.json()
        setEvaluationTasks(data)
      }
    } catch (e) {
      console.error('Error completing evaluation:', e)
      alert('Failed to complete evaluation')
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
            
            {/* Evaluation Tasks accordion */}
            <div
              style={{ ...sideStyles.sectionTitle, ...(selectedPanel === 'tasks' ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}) }}
              onClick={() => { toggleSection('tasks'); setSelectedPanel('tasks') }}
            >
              <span>Evaluation Tasks</span>
              <span>{expanded['tasks'] ? '▾' : '▸'}</span>
            </div>
            {expanded['tasks'] && (
              <ul style={{ paddingLeft: 16, marginTop: 8 }}>
                {evaluationTasks && evaluationTasks.length > 0 ? evaluationTasks.map((task: EvaluationTask) => (
                  <li key={task.id} style={{ marginBottom: 8 }}>
                    <div style={{ color: 'var(--text)', fontWeight: 500 }}>{task.title}</div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {task.evaluation_status === 'completed' ? '✅ Completed' : 
                       task.evaluation_status === 'in_progress' ? '🔄 In Progress' : 
                       '⏳ Not Started'}
                    </div>
                  </li>
                )) : <li style={{ color: 'var(--muted)' }}>No evaluation tasks available</li>}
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
                selectedPanel === 'tasks' ? 'Evaluation Tasks' :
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
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{evaluationTasks?.length || 0}</div>
                    <div style={{ color: 'var(--muted)' }}>Evaluation Tasks</div>
                  </div>
                  <div style={{ padding: 12, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>
                      {evaluationTasks?.filter(t => t.evaluation_status === 'completed').length || 0}
                    </div>
                    <div style={{ color: 'var(--muted)' }}>Completed</div>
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

            {selectedPanel === 'tasks' && (
              <div style={contentStyles.panelCard}>
                <h3>Evaluation Tasks</h3>
                {evaluationTasks && evaluationTasks.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {evaluationTasks.map((task) => (
                      <div key={task.id} style={{
                        padding: 16,
                        background: 'var(--bg)',
                        borderRadius: 8,
                        border: '1px solid var(--border)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                          <div style={{ flex: 1 }}>
                            <h4 style={{ margin: '0 0 8px 0' }}>{task.title}</h4>
                            <p style={{ margin: '0 0 8px 0', color: 'var(--muted)', fontSize: '14px' }}>
                              {task.description}
                            </p>
                            <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                              <div>Study: {task.study_title}</div>
                              <div>Type: {task.task_type} | Method: {task.evaluation_method}</div>
                              {task.time_limit_minutes && <div>Time Limit: {task.time_limit_minutes} minutes</div>}
                            </div>
                            <div style={{ marginTop: 8, fontSize: '14px', fontWeight: 600 }}>
                              Status: {task.evaluation_status === 'completed' ? (
                                <span style={{ color: '#10b981' }}>✅ Completed</span>
                              ) : task.evaluation_status === 'in_progress' ? (
                                <span style={{ color: '#f59e0b' }}>🔄 In Progress</span>
                              ) : (
                                <span style={{ color: '#6b7280' }}>⏳ Not Started</span>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={() => startEvaluation(task)}
                            disabled={task.evaluation_status === 'completed'}
                            style={{
                              padding: '8px 16px',
                              background: task.evaluation_status === 'completed' ? 'var(--muted)' : 'var(--accent)',
                              color: 'white',
                              border: 'none',
                              borderRadius: 6,
                              cursor: task.evaluation_status === 'completed' ? 'not-allowed' : 'pointer',
                              fontWeight: 600
                            }}
                          >
                            {task.evaluation_status === 'completed' ? 'Completed' : 
                             task.evaluation_status === 'in_progress' ? 'Continue' : 'Start'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: 'var(--muted)' }}>No evaluation tasks available</div>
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
              <div style={contentStyles.panelCard}>
                <button style={{ float: 'right', background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }} onClick={() => { setSelectedPanel('studies'); setOpenedStudy(null); setStudyTasks([]); }}>Close</button>
                <h2>{openedStudy.title}</h2>
                <p>{openedStudy.description || 'No description.'}</p>
                <h4>Evaluation Tasks</h4>
                {studyTasks && studyTasks.length > 0 ? (
                  <ul>
                    {studyTasks.map((task: any) => (
                      <li key={task.id} style={{ marginBottom: 12 }}>
                        <span style={{ fontWeight: 600 }}>{task.title}</span>
                        <p style={{ fontSize: 14, color: 'var(--muted)', margin: '4px 0' }}>{task.description}</p>
                        <button 
                          style={{ marginLeft: 12, background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }} 
                          onClick={() => startEvaluation(task)}
                        >
                          Start Task
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : <div style={{ color: 'var(--muted)' }}>No evaluation tasks in this study.</div>}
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
