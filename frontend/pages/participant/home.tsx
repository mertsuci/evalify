

import Head from 'next/head'
import NextImage from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { useStudies } from '../../contexts/StudiesContext'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import ParticipantEvaluationView from '../../components/ParticipantEvaluationView'
import InfoButton from '../../components/InfoButton'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'welcome' | 'studies' | 'invitations' | 'account' | 'profile' | 'background' | 'study' | 'evaluation';

interface BackgroundInfo {
  id?: number;
  user_id?: number;
  education_level: string;
  field_of_study: string;
  institution: string;
  graduation_year: number | null;
  programming_languages: Array<{ language: string; level: string; years: number }>;
  frameworks_tools: Array<{ name: string; level: string }>;
  years_of_programming_experience: number | null;
  expertise_areas: string[];
  spoken_languages: Array<{ language: string; proficiency: string }>;
  current_occupation: string;
  industry: string;
  years_of_professional_experience: number | null;
  has_research_experience: boolean;
  research_areas: string[];
  publications_count: number;
  interests: string[];
  bio: string;
  availability_hours_per_week: number | null;
  preferred_study_types: string[];
  questionnaire_completed: boolean;
  questionnaire_completed_at: string | null;
}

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

interface DashboardData {
  user: { id: number; name: string; email: string };
  statistics: {
    active_studies: number;
    completed_studies: number;
    pending_invitations: number;
    total_tasks: number;
    completed_tasks: number;
    in_progress_tasks: number;
    completion_rate: number;
  };
  active_studies: Array<{
    id: number;
    title: string;
    description: string;
    study_status: string;
    enrollment_status: string;
    enrolled_at: string;
    total_tasks: number;
    completed_tasks: number;
    in_progress_tasks: number;
    progress_percentage: number;
    researcher: string;
  }>;
  pending_tasks: Array<{
    id: number;
    title: string;
    description: string;
    task_type: string;
    time_limit_minutes: number;
    instructions: string;
    is_required: boolean;
    study_id: number;
    study_title: string;
    evaluation_id: number | null;
    evaluation_status: string | null;
    started_at: string | null;
    has_deadline: boolean;
  }>;
  completed_studies: Array<{
    id: number;
    title: string;
    description: string;
    total_tasks: number;
    completed_tasks: number;
    last_completed_at: string;
    researcher: string;
  }>;
  recent_activity: Array<{
    id: number;
    task_title: string;
    study_title: string;
    completed_at: string;
  }>;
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
  
  // Dashboard data state
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
  const [dashboardLoading, setDashboardLoading] = useState(false)
  
  // Evaluation tasks state
  const [selectedTask, setSelectedTask] = useState<EvaluationTask | null>(null)
  const [taskArtifacts, setTaskArtifacts] = useState<Artifact[]>([])
  const [currentEvaluationId, setCurrentEvaluationId] = useState<number | null>(null)
  const [showEvaluationView, setShowEvaluationView] = useState(false)
  
  // Notification states
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  // Background info state
  const [backgroundInfo, setBackgroundInfo] = useState<BackgroundInfo | null>(null)
  const [backgroundLoading, setBackgroundLoading] = useState(false)

  // Helper to read auth token
  const getAuthToken = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  }

  // Fetch notifications
  const fetchNotifications = async () => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/notifications/`, {
        headers: token ? { 'X-User-Id': token } : {},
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
        headers: token ? { 'X-User-Id': token } : {},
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

  // Fetch background info
  const fetchBackgroundInfo = async () => {
    setBackgroundLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/participant/background-info/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setBackgroundInfo(data)
        
        // Check if questionnaire is not completed - redirect to questionnaire
        if (!data.questionnaire_completed) {
          router.push('/participant/background-questionnaire')
        }
      }
    } catch (e) {
      console.error('Failed to fetch background info:', e)
    } finally {
      setBackgroundLoading(false)
    }
  }

  useEffect(() => {
    fetchNotifications()
    fetchBackgroundInfo()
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
          headers: token ? { 'X-User-Id': token } : {},
        })
        if (invRes.ok) {
            const invData = await invRes.json()
            setInvitations(invData)
        }

        // Fetch My Studies
        const myRes = await fetch(`${API}/api/projects/?role=participant&statuses=active,approved,completed,dropped,quiz_completed`, {
          headers: token ? { 'X-User-Id': token } : {},
        })
        if (myRes.ok) {
            const myData = await myRes.json()
            setMyStudies(myData)
            setStudies(myData)
        }
        
        // Fetch Dashboard Data
        setDashboardLoading(true)
        const dashRes = await fetch(`${API}/api/participant/dashboard/`, {
          headers: token ? { 'X-User-Id': token } : {},
        })
        if (dashRes.ok) {
            const dashData = await dashRes.json()
            setDashboardData(dashData)
        }
        setDashboardLoading(false)
      } catch (e: any) {
        setError(e.message || 'Failed to load studies')
        setDashboardLoading(false)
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
        headers: token ? { 'X-User-Id': token } : {},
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
          ...(token ? { 'X-User-Id': token } : {}),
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
        headers: token ? { 'X-User-Id': token } : {},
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
          ...(token ? { 'X-User-Id': token } : {}),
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
        headers: token ? { 'X-User-Id': token } : {},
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

  // Navigate between tasks using arrow keys
  const navigateToTask = (direction: 'prev' | 'next') => {
    if (!selectedTask || studyTasks.length === 0) return
    
    const currentIndex = studyTasks.findIndex(t => t.id === selectedTask.id)
    if (currentIndex === -1) return
    
    let newIndex: number
    if (direction === 'prev') {
      newIndex = currentIndex - 1
      if (newIndex < 0) newIndex = studyTasks.length - 1 // Wrap to last
    } else {
      newIndex = currentIndex + 1
      if (newIndex >= studyTasks.length) newIndex = 0 // Wrap to first
    }
    
    const nextTask = studyTasks[newIndex]
    if (nextTask) {
      startEvaluation(nextTask)
    }
  }

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle arrow keys when evaluation view is open
      if (!showEvaluationView || !selectedTask) return
      
      // Prevent default behavior for arrow keys
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        // Check if user is typing in an input/textarea
        const target = e.target as HTMLElement
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
          return // Don't interfere with text input
        }
        
        e.preventDefault()
        
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          navigateToTask('prev')
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          navigateToTask('next')
        }
      }
    }
    
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showEvaluationView, selectedTask, studyTasks])

  return (
    <>
      {showEvaluationView && selectedTask && currentEvaluationId ? (
        <ParticipantEvaluationView
          task={selectedTask}
          artifacts={taskArtifacts}
          evaluationId={currentEvaluationId}
          onComplete={completeEvaluation}
          onClose={closeEvaluationView}
          onNext={() => navigateToTask('next')}
          onPrevious={() => navigateToTask('prev')}
          currentTaskIndex={studyTasks.findIndex(t => t.id === selectedTask.id)}
          totalTasks={studyTasks.length}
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
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              background: theme === 'light' ? 'var(--menu-bg)' : 'var(--panel-bg)',
              color: 'var(--text)',
              cursor: 'pointer',
              marginRight: 12,
              transition: 'all 0.3s ease',
              transform: 'scale(1)',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'scale(1.05)';
              e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'scale(1)';
              e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
            }}
            onMouseDown={(e) => {
              e.currentTarget.style.transform = 'scale(0.95)';
            }}
            onMouseUp={(e) => {
              e.currentTarget.style.transform = 'scale(1.05)';
            }}
            aria-label="Toggle theme"
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            <span style={{
              fontSize: 18,
              display: 'inline-block',
              transition: 'transform 0.3s ease',
              transform: theme === 'light' ? 'rotate(0deg)' : 'rotate(180deg)',
            }}>
              {theme === 'light' ? '🌙' : '☀️'}
            </span>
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
                background: 'var(--danger)',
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
                          gap: 8,
                          color: 'var(--text)'
                        }}>
                          {!notif.is_read && (
                            <span style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: 'var(--primary)',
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
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
              }}>📋</span>
              <span>Menu</span>
              <InfoButton
                title="Participant Navigation"
                content={
                  <div>
                    <p style={{ marginTop: 0 }}><strong>Dashboard:</strong> View your participation statistics and active studies.</p>
                    <p><strong>My Studies:</strong> Access studies you're participating in and their evaluation tasks.</p>
                    <p><strong>Invitations:</strong> Accept or decline study participation invitations.</p>
                    <p><strong>Background Info:</strong> Provide your educational and professional background information.</p>
                    <p style={{ marginBottom: 0 }}><strong>Profile:</strong> Update your personal information and preferences.</p>
                  </div>
                }
                position="right"
              />
            </div>

            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(selectedPanel === 'welcome' ? { 
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                } : {}),
              }}
              onClick={() => { toggleSection('welcome'); setSelectedPanel('welcome') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'welcome') e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
              onMouseLeave={(e) => { if (selectedPanel !== 'welcome') e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📊</span>
                <span>Dashboard</span>
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['welcome'] ? '▼' : '▶'}</span>
            </div>

            <div style={{ height: 10 }} />

            {/* Invitations accordion */}
            <div
              style={{ 
                ...sideStyles.sectionTitle, 
                ...(selectedPanel === 'invitations' ? { 
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                } : {}) 
              }}
              onClick={() => { toggleSection('invitations'); setSelectedPanel('invitations') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'invitations') e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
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
                    background: selectedPanel === 'invitations' ? 'rgba(255,255,255,0.2)' : 'rgba(59, 130, 246, 0.15)',
                    color: selectedPanel === 'invitations' ? 'white' : 'var(--primary)',
                    fontWeight: 600,
                  }}>{invitations.length}</span>
                )}
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['invitations'] ? '▼' : '▶'}</span>
            </div>
            {expanded['invitations'] && (
              <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(59, 130, 246, 0.3)', paddingLeft: 12 }}>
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
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <span style={{ fontSize: 10, color: 'var(--primary)' }}>●</span>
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
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                } : {}) 
              }}
              onClick={() => { toggleSection('studies'); setSelectedPanel('studies') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'studies') e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
              onMouseLeave={(e) => { if (selectedPanel !== 'studies') e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📚</span>
                <span>My Studies</span>
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['studies'] ? '▼' : '▶'}</span>
            </div>
            {expanded['studies'] && (
              <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(59, 130, 246, 0.3)', paddingLeft: 12 }}>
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
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <span style={{ fontSize: 10, color: 'var(--primary)' }}>●</span>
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
                ...(selectedPanel === 'account' || selectedPanel === 'profile' || selectedPanel === 'background' ? { 
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                } : {}) 
              }}
              onClick={() => { toggleSection('account'); setSelectedPanel('profile') }}
              onMouseEnter={(e) => { if (selectedPanel !== 'profile' && selectedPanel !== 'background') e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
              onMouseLeave={(e) => { if (selectedPanel !== 'profile' && selectedPanel !== 'background') e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>👤</span>
                <span>Account</span>
              </span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['account'] ? '▼' : '▶'}</span>
            </div>
            {expanded['account'] && (
              <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(59, 130, 246, 0.3)', paddingLeft: 12 }}>
                <button 
                  style={{ ...sideStyles.subItem, width: '100%', color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }} 
                  onClick={() => setSelectedPanel('profile')}
                >
                  <span>✏️</span> Update Profile
                </button>
                <button 
                  style={{ ...sideStyles.subItem, width: '100%', color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }} 
                  onClick={() => setSelectedPanel('background')}
                >
                  <span>📋</span> Background Info
                </button>
                <button
                  style={{ 
                    ...sideStyles.subItem, 
                    width: '100%', 
                    background: 'linear-gradient(135deg, var(--danger) 0%, var(--danger) 100%)', 
                    color: 'white', 
                    border: 'none',
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: 8,
                    boxShadow: '0 2px 8px rgba(239, 68, 68, 0.3)',
                  }}
                  onClick={() => {
                    try {
                      localStorage.removeItem('userId');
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
              {selectedPanel === 'welcome' ? 'Dashboard' :
                selectedPanel === 'invitations' ? 'Invitations' :
                selectedPanel === 'studies' ? 'My Studies' :
                selectedPanel === 'account' ? 'Account' :
                selectedPanel === 'profile' ? 'Update Profile' :
                selectedPanel === 'background' ? 'Background Information' :
                openedStudy?.title}
            </h2>
          </div>

          <div style={{ marginTop: 16 }}>
            {loading && <div>Loading studies...</div>}
            {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}

            {selectedPanel === 'welcome' && (
              <div style={contentStyles.panelCard}>
                {/* Dashboard Header */}
                <div style={{ 
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 50%, var(--primary-dark) 100%)',
                  margin: -16,
                  marginBottom: 24,
                  padding: '28px 24px',
                  borderRadius: '8px 8px 0 0',
                  color: 'white',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 16
                }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 26, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span>📊</span> Participant Dashboard
                    </h2>
                    <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: 15 }}>
                      Welcome back{dashboardData?.user?.name ? `, ${dashboardData.user.name}` : user?.first_name ? `, ${user.first_name}` : ''}! Track your study progress and assignments.
                    </p>
                  </div>
                </div>

                {dashboardLoading ? (
                  <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                    <div style={{ fontSize: 40, marginBottom: 16 }}>⏳</div>
                    Loading dashboard data...
                  </div>
                ) : (
                  <>
                    {/* Overview Statistics Cards */}
                    <div style={{ marginBottom: 28 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        📈 Overview
                      </h4>
                      <div style={{ 
                        display: 'grid', 
                        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', 
                        gap: 14
                      }}>
                        {/* Active Studies */}
                        <div style={{ 
                          padding: 18, 
                          background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                          borderRadius: 12, 
                          border: '1px solid var(--primary-border)',
                          position: 'relative',
                          overflow: 'hidden'
                        }}>
                          <div style={{ position: 'absolute', right: -8, top: -8, fontSize: 40, opacity: 0.15 }}>📚</div>
                          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary-text)' }}>{dashboardData?.statistics?.active_studies || 0}</div>
                          <div style={{ fontSize: 12, color: 'var(--success-text)', fontWeight: 600, marginTop: 4 }}>Active Studies</div>
                        </div>

                        {/* Pending Tasks */}
                        <div style={{ 
                          padding: 18, 
                          background: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)',
                          borderRadius: 12, 
                          border: '1px solid var(--warning-border)',
                          position: 'relative',
                          overflow: 'hidden'
                        }}>
                          <div style={{ position: 'absolute', right: -8, top: -8, fontSize: 40, opacity: 0.15 }}>📝</div>
                          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--warning-text)' }}>
                            {(dashboardData?.statistics?.total_tasks || 0) - (dashboardData?.statistics?.completed_tasks || 0)}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--warning-text)', fontWeight: 600, marginTop: 4 }}>Pending Tasks</div>
                        </div>

                        {/* Completion Rate */}
                        <div style={{ 
                          padding: 18, 
                          background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                          borderRadius: 12, 
                          border: '1px solid var(--primary-border)',
                          position: 'relative',
                          overflow: 'hidden'
                        }}>
                          <div style={{ position: 'absolute', right: -8, top: -8, fontSize: 40, opacity: 0.15 }}>📈</div>
                          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary-dark)' }}>{dashboardData?.statistics?.completion_rate || 0}%</div>
                          <div style={{ fontSize: 12, color: 'var(--primary-text)', fontWeight: 600, marginTop: 4 }}>Completion Rate</div>
                        </div>

                        {/* Invitations */}
                        <div style={{ 
                          padding: 18, 
                          background: 'linear-gradient(135deg, var(--purple-bg) 0%, var(--purple-bg) 100%)',
                          borderRadius: 12, 
                          border: '1px solid var(--primary-border)',
                          position: 'relative',
                          overflow: 'hidden'
                        }}>
                          <div style={{ position: 'absolute', right: -8, top: -8, fontSize: 40, opacity: 0.15 }}>📩</div>
                          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)' }}>{dashboardData?.statistics?.pending_invitations || invitations.length || 0}</div>
                          <div style={{ fontSize: 12, color: 'var(--purple-text)', fontWeight: 600, marginTop: 4 }}>Pending Invitations</div>
                        </div>
                      </div>
                    </div>

                    {/* Task Progress Tracker */}
                    <div style={{ marginBottom: 28 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        ✅ Task Progress Tracker
                      </h4>
                      <div style={{ 
                        padding: 20, 
                        background: 'var(--bg)', 
                        borderRadius: 12, 
                        border: '1px solid var(--border)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                          <span style={{ fontSize: 14, fontWeight: 600 }}>Overall Progress</span>
                          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--primary)' }}>
                            {dashboardData?.statistics?.completed_tasks || 0} / {dashboardData?.statistics?.total_tasks || 0} completed
                          </span>
                        </div>
                        <div style={{ height: 12, background: 'var(--border)', borderRadius: 6, overflow: 'hidden' }}>
                          <div style={{ 
                            height: '100%', 
                            background: 'linear-gradient(90deg, var(--primary) 0%, var(--primary-dark) 100%)', 
                            width: `${dashboardData?.statistics?.completion_rate || 0}%`,
                            borderRadius: 6,
                            transition: 'width 0.5s ease'
                          }} />
                        </div>
                        <div style={{ display: 'flex', gap: 20, marginTop: 16, fontSize: 13 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 10, height: 10, background: 'var(--primary)', borderRadius: '50%' }}></span>
                            <span>Completed: {dashboardData?.statistics?.completed_tasks || 0}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 10, height: 10, background: 'var(--warning)', borderRadius: '50%' }}></span>
                            <span>In Progress: {dashboardData?.statistics?.in_progress_tasks || 0}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 10, height: 10, background: 'var(--border)', borderRadius: '50%' }}></span>
                            <span>Not Started: {(dashboardData?.statistics?.total_tasks || 0) - (dashboardData?.statistics?.completed_tasks || 0) - (dashboardData?.statistics?.in_progress_tasks || 0)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Assigned Studies with Progress */}
                    <div style={{ marginBottom: 28 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        📚 Assigned Studies
                      </h4>
                      {dashboardData?.active_studies && dashboardData.active_studies.length > 0 ? (
                        <div style={{ display: 'grid', gap: 12 }}>
                          {dashboardData.active_studies.map((study) => (
                            <div 
                              key={study.id} 
                              style={{ 
                                padding: 18, 
                                background: 'var(--bg)', 
                                borderRadius: 12, 
                                border: '1px solid var(--border)',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease'
                              }}
                              onClick={() => {
                                const fullStudy = myStudies.find(s => s.id === study.id) || study;
                                openStudyPanel(fullStudy);
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(59, 130, 246, 0.15)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.boxShadow = 'none'; }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 12 }}>
                                <div>
                                  <h5 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{study.title}</h5>
                                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                                    By: {study.researcher}
                                  </p>
                                </div>
                                <span style={{ 
                                  fontSize: 12, 
                                  padding: '4px 10px', 
                                  borderRadius: 20, 
                                  background: study.progress_percentage >= 100 ? 'var(--info-bg)' : study.progress_percentage > 0 ? 'var(--warning-bg)' : 'var(--hover-bg)',
                                  color: study.progress_percentage >= 100 ? 'var(--primary-text)' : study.progress_percentage > 0 ? 'var(--warning-text)' : 'var(--muted)',
                                  fontWeight: 600
                                }}>
                                  {study.progress_percentage >= 100 ? '✓ Complete' : `${study.progress_percentage}%`}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{ flex: 1, height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
                                  <div style={{ 
                                    height: '100%', 
                                    background: study.progress_percentage >= 100 ? 'var(--primary)' : 'var(--warning)', 
                                    width: `${study.progress_percentage}%`,
                                    borderRadius: 3
                                  }} />
                                </div>
                                <span style={{ fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                                  {study.completed_tasks}/{study.total_tasks} tasks
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ 
                          padding: 32, 
                          textAlign: 'center', 
                          background: 'var(--bg)', 
                          borderRadius: 12, 
                          border: '1px dashed var(--border)', 
                          color: 'var(--muted)' 
                        }}>
                          <div style={{ fontSize: 40, marginBottom: 12 }}>📚</div>
                          <div style={{ fontWeight: 600, marginBottom: 4 }}>No Active Studies</div>
                          <div style={{ fontSize: 13 }}>Check your invitations to join new studies!</div>
                        </div>
                      )}
                    </div>

                    {/* Pending Tasks - Quick Actions */}
                    <div style={{ marginBottom: 28 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        📝 Pending Tasks
                        {dashboardData?.pending_tasks && dashboardData.pending_tasks.length > 0 && (
                          <span style={{ 
                            fontSize: 12, 
                            padding: '2px 8px', 
                            background: 'var(--warning-bg)', 
                            color: 'var(--warning-text)', 
                            borderRadius: 10,
                            fontWeight: 600
                          }}>
                            {dashboardData.pending_tasks.length} tasks
                          </span>
                        )}
                      </h4>
                      {dashboardData?.pending_tasks && dashboardData.pending_tasks.length > 0 ? (
                        <div style={{ display: 'grid', gap: 10 }}>
                          {dashboardData.pending_tasks.slice(0, 5).map((task) => (
                            <div 
                              key={task.id} 
                              style={{ 
                                padding: 16, 
                                background: 'var(--bg)', 
                                borderRadius: 10, 
                                border: '1px solid var(--border)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 16
                              }}
                            >
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                  <span style={{ fontSize: 14, fontWeight: 600 }}>{task.title}</span>
                                  {task.is_required && (
                                    <span style={{ fontSize: 10, padding: '2px 6px', background: 'var(--danger-bg)', color: 'var(--danger-text)', borderRadius: 4, fontWeight: 600 }}>Required</span>
                                  )}
                                  {task.evaluation_status === 'in_progress' && (
                                    <span style={{ fontSize: 10, padding: '2px 6px', background: 'var(--warning-bg)', color: 'var(--warning-text)', borderRadius: 4, fontWeight: 600 }}>In Progress</span>
                                  )}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                                  {task.study_title}
                                  {task.time_limit_minutes > 0 && (
                                    <span style={{ marginLeft: 8 }}>⏱️ {task.time_limit_minutes} min</span>
                                  )}
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  const fullStudy = myStudies.find(s => s.id === task.study_id);
                                  if (fullStudy) {
                                    openStudyPanel(fullStudy);
                                  }
                                }}
                                style={{
                                  padding: '8px 16px',
                                  background: task.evaluation_status === 'in_progress' ? 'var(--warning)' : 'var(--primary)',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: 8,
                                  cursor: 'pointer',
                                  fontWeight: 600,
                                  fontSize: 13,
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {task.evaluation_status === 'in_progress' ? 'Continue' : 'Start'}
                              </button>
                            </div>
                          ))}
                          {dashboardData.pending_tasks.length > 5 && (
                            <div style={{ textAlign: 'center', padding: 8 }}>
                              <button 
                                onClick={() => setSelectedPanel('studies')}
                                style={{ 
                                  background: 'none', 
                                  border: 'none', 
                                  color: 'var(--primary)', 
                                  cursor: 'pointer', 
                                  fontWeight: 600,
                                  fontSize: 13
                                }}
                              >
                                View all {dashboardData.pending_tasks.length} tasks →
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={{ 
                          padding: 32, 
                          textAlign: 'center', 
                          background: 'var(--primary-bg)', 
                          borderRadius: 12, 
                          border: '1px solid var(--primary-border)', 
                          color: 'var(--primary-text)' 
                        }}>
                          <div style={{ fontSize: 40, marginBottom: 12 }}>🎉</div>
                          <div style={{ fontWeight: 600, marginBottom: 4 }}>All Tasks Complete!</div>
                          <div style={{ fontSize: 13, color: 'var(--primary-text)' }}>Great job! You've completed all your assigned tasks.</div>
                        </div>
                      )}
                    </div>

                    {/* Recent Activity & Study History */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
                      {/* Recent Activity */}
                      <div>
                        <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                          🕐 Recent Activity
                        </h4>
                        <div style={{ 
                          padding: 16, 
                          background: 'var(--bg)', 
                          borderRadius: 12, 
                          border: '1px solid var(--border)',
                          maxHeight: 280,
                          overflowY: 'auto'
                        }}>
                          {dashboardData?.recent_activity && dashboardData.recent_activity.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {dashboardData.recent_activity.map((activity) => (
                                <div key={activity.id} style={{ 
                                  display: 'flex', 
                                  alignItems: 'start', 
                                  gap: 10,
                                  padding: '8px 0',
                                  borderBottom: '1px solid var(--border)'
                                }}>
                                  <span style={{ fontSize: 18, marginTop: 2 }}>✅</span>
                                  <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: 13, fontWeight: 600 }}>{activity.task_title}</div>
                                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{activity.study_title}</div>
                                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                                      {activity.completed_at ? new Date(activity.completed_at).toLocaleDateString('en-US', { 
                                        month: 'short', 
                                        day: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit'
                                      }) : 'Recently'}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}>
                              <div style={{ fontSize: 32, marginBottom: 8 }}>📭</div>
                              <div style={{ fontSize: 13 }}>No recent activity yet</div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Completed Studies (History) */}
                      <div>
                        <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                          📜 Study History
                        </h4>
                        <div style={{ 
                          padding: 16, 
                          background: 'var(--bg)', 
                          borderRadius: 12, 
                          border: '1px solid var(--border)',
                          maxHeight: 280,
                          overflowY: 'auto'
                        }}>
                          {dashboardData?.completed_studies && dashboardData.completed_studies.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {dashboardData.completed_studies.map((study) => (
                                <div key={study.id} style={{ 
                                  padding: 12,
                                  background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                                  borderRadius: 8,
                                  border: '1px solid var(--primary-border)'
                                }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                                    <div>
                                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--primary-text)' }}>{study.title}</div>
                                      <div style={{ fontSize: 12, color: 'var(--primary-text)', marginTop: 2 }}>
                                        {study.completed_tasks}/{study.total_tasks} tasks completed
                                      </div>
                                    </div>
                                    <span style={{ 
                                      fontSize: 11, 
                                      padding: '2px 8px', 
                                      background: 'var(--info-bg)', 
                                      color: 'var(--primary-text)', 
                                      borderRadius: 10,
                                      fontWeight: 600
                                    }}>
                                      ✓ Done
                                    </span>
                                  </div>
                                  {study.last_completed_at && (
                                    <div style={{ fontSize: 11, color: 'var(--primary-text)', marginTop: 6 }}>
                                      Completed: {new Date(study.last_completed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}>
                              <div style={{ fontSize: 32, marginBottom: 8 }}>📋</div>
                              <div style={{ fontSize: 13 }}>No completed studies yet</div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        ⚡ Quick Actions
                      </h4>
                      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        <button
                          onClick={() => setSelectedPanel('studies')}
                          style={{
                            padding: '12px 20px',
                            background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                            color: 'white',
                            border: 'none',
                            borderRadius: 10,
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: 14,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
                          }}
                        >
                          <span>📚</span> View My Studies
                        </button>
                        {invitations.length > 0 && (
                          <button
                            onClick={() => setSelectedPanel('invitations')}
                            style={{
                              padding: '12px 20px',
                              background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                              color: 'white',
                              border: 'none',
                              borderRadius: 10,
                              cursor: 'pointer',
                              fontWeight: 600,
                              fontSize: 14,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
                            }}
                          >
                            <span>📩</span> View Invitations ({invitations.length})
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedPanel('profile')}
                          style={{
                            padding: '12px 20px',
                            background: 'var(--bg)',
                            color: 'var(--text)',
                            border: '1px solid var(--border)',
                            borderRadius: 10,
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: 14,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8
                          }}
                        >
                          <span>👤</span> Update Profile
                        </button>
                      </div>
                    </div>
                  </>
                )}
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
                                        let badge = { bg: 'var(--hover-bg)', color: 'var(--muted)', text: 'Enrolled' };

                                        switch(status) {
                                            case 'active':
                                                badge = { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Active' };
                                                break;
                                            case 'approved':
                                                badge = { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Approved - Join Now' };
                                                break;
                                            case 'quiz_completed':
                                                badge = { bg: 'var(--warning-bg)', color: 'var(--warning-text)', text: 'Pending Approval' };
                                                break;
                                            case 'completed':
                                                badge = { bg: 'var(--hover-bg)', color: 'var(--text-secondary)', text: 'Completed' };
                                                break;
                                            case 'rejected':
                                                badge = { bg: 'var(--danger-bg)', color: 'var(--danger-text)', text: 'Rejected' };
                                                break;
                                            case 'dropped':
                                                badge = { bg: 'var(--warning-bg)', color: 'var(--warning-text)', text: 'Dropped' };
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
                  onCancel={() => setSelectedPanel('welcome')}
                  onSaved={() => setSelectedPanel('welcome')}
                />
              </div>
            )}

            {selectedPanel === 'background' && (
              <div style={contentStyles.panelCard}>
                {/* Background Info Header */}
                <div style={{ 
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 50%, var(--primary-dark) 100%)',
                  margin: -16,
                  marginBottom: 24,
                  padding: '24px',
                  borderRadius: '8px 8px 0 0',
                  color: 'white',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span>📋</span> Background Information
                    </h2>
                    <p style={{ margin: '6px 0 0', opacity: 0.9, fontSize: 14 }}>
                      Your skills, education, and experience profile
                    </p>
                  </div>
                  <Link href="/participant/background-questionnaire?edit=true">
                    <a
                      onClick={() => {
                        try {
                          console.log('Edit button clicked');
                          router.push('/participant/background-questionnaire');
                        } catch (e) {
                          console.error('Router push error:', e);
                        }
                      }}
                      style={{
                        padding: '10px 20px',
                        background: 'rgba(255,255,255,0.2)',
                        color: 'white',
                        border: '1px solid rgba(255,255,255,0.3)',
                        borderRadius: 8,
                        cursor: 'pointer',
                        fontWeight: 600,
                        backdropFilter: 'blur(4px)',
                        textDecoration: 'none',
                        display: 'inline-block'
                      }}
                    >
                      ✏️ Edit
                    </a>
                  </Link>
                </div>

                {backgroundLoading ? (
                  <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                    <div style={{ fontSize: 40, marginBottom: 16 }}>⏳</div>
                    Loading background information...
                  </div>
                ) : backgroundInfo ? (
                  <div style={{ display: 'grid', gap: 24 }}>
                    {/* Education Section */}
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                        🎓 Education
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Education Level</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.education_level?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Not specified'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Field of Study</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.field_of_study || 'Not specified'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Institution</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.institution || 'Not specified'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Graduation Year</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.graduation_year || 'Not specified'}</div>
                        </div>
                      </div>
                    </div>

                    {/* Programming Skills Section */}
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                        💻 Programming Skills
                      </h4>
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Years of Experience: <strong>{backgroundInfo.years_of_programming_experience || 0}</strong></div>
                      </div>
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Programming Languages</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {backgroundInfo.programming_languages && backgroundInfo.programming_languages.length > 0 ? backgroundInfo.programming_languages.map((pl, i) => (
                            <span key={i} style={{
                              padding: '6px 12px',
                              background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                              border: '1px solid var(--primary-border)',
                              borderRadius: 20,
                              fontSize: 13
                            }}>
                              <strong>{pl.language}</strong> <span style={{ color: 'var(--primary-text)', fontSize: 11 }}>({pl.level}, {pl.years}yr)</span>
                            </span>
                          )) : <span style={{ color: 'var(--muted)' }}>No programming languages added</span>}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Frameworks & Tools</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {backgroundInfo.frameworks_tools && backgroundInfo.frameworks_tools.length > 0 ? backgroundInfo.frameworks_tools.map((ft, i) => (
                            <span key={i} style={{
                              padding: '6px 12px',
                              background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                              border: '1px solid var(--primary-border)',
                              borderRadius: 20,
                              fontSize: 13
                            }}>
                              <strong>{ft.name}</strong> <span style={{ color: 'var(--primary-dark)', fontSize: 11 }}>({ft.level})</span>
                            </span>
                          )) : <span style={{ color: 'var(--muted)' }}>No frameworks added</span>}
                        </div>
                      </div>
                    </div>

                    {/* Expertise Areas Section */}
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                        🎯 Areas of Expertise
                      </h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {backgroundInfo.expertise_areas && backgroundInfo.expertise_areas.length > 0 ? backgroundInfo.expertise_areas.map((area, i) => (
                          <span key={i} style={{
                            padding: '6px 12px',
                            background: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)',
                            border: '1px solid var(--warning-border)',
                            borderRadius: 20,
                            fontSize: 13,
                            fontWeight: 500
                          }}>
                            {area}
                          </span>
                        )) : <span style={{ color: 'var(--muted)' }}>No expertise areas specified</span>}
                      </div>
                    </div>

                    {/* Languages Section */}
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                        🌍 Spoken Languages
                      </h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {backgroundInfo.spoken_languages && backgroundInfo.spoken_languages.length > 0 ? backgroundInfo.spoken_languages.map((sl, i) => (
                          <span key={i} style={{
                            padding: '6px 12px',
                            background: 'linear-gradient(135deg, var(--purple-bg) 0%, var(--purple-bg) 100%)',
                            border: '1px solid var(--primary-border)',
                            borderRadius: 20,
                            fontSize: 13
                          }}>
                            <strong>{sl.language}</strong> <span style={{ color: 'var(--primary)', fontSize: 11 }}>({sl.proficiency})</span>
                          </span>
                        )) : <span style={{ color: 'var(--muted)' }}>No languages added</span>}
                      </div>
                    </div>

                    {/* Professional Background */}
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                        💼 Professional Background
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Current Occupation</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.current_occupation || 'Not specified'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Industry</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.industry || 'Not specified'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Years of Professional Experience</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.years_of_professional_experience || 'Not specified'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Research Experience</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.has_research_experience ? `Yes (${backgroundInfo.publications_count} publications)` : 'No'}</div>
                        </div>
                      </div>
                    </div>

                    {/* Study Preferences */}
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12 }}>
                      <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                        ⚙️ Study Preferences
                      </h4>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Preferred Study Types</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {backgroundInfo.preferred_study_types && backgroundInfo.preferred_study_types.length > 0 ? backgroundInfo.preferred_study_types.map((type, i) => (
                              <span key={i} style={{
                                padding: '4px 10px',
                                background: 'var(--hover-bg)',
                                borderRadius: 12,
                                fontSize: 12,
                                fontWeight: 500
                              }}>
                                {type}
                              </span>
                            )) : <span style={{ color: 'var(--muted)' }}>Not specified</span>}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Availability</div>
                          <div style={{ fontWeight: 500 }}>{backgroundInfo.availability_hours_per_week ? `${backgroundInfo.availability_hours_per_week} hours/week` : 'Not specified'}</div>
                        </div>
                      </div>
                      {backgroundInfo.bio && (
                        <div style={{ marginTop: 16 }}>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Bio</div>
                          <div style={{ fontWeight: 400, lineHeight: 1.6 }}>{backgroundInfo.bio}</div>
                        </div>
                      )}
                    </div>

                    {/* Profile Completion Status */}
                    <div style={{ 
                      padding: 16, 
                      background: backgroundInfo.questionnaire_completed ? 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)' : 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)', 
                      borderRadius: 12,
                      border: backgroundInfo.questionnaire_completed ? '1px solid var(--primary-border)' : '1px solid var(--warning)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 24 }}>{backgroundInfo.questionnaire_completed ? '✅' : '⚠️'}</span>
                        <div>
                          <div style={{ fontWeight: 600, color: backgroundInfo.questionnaire_completed ? 'var(--primary-text)' : 'var(--warning-text)' }}>
                            {backgroundInfo.questionnaire_completed ? 'Profile Complete' : 'Profile Incomplete'}
                          </div>
                          {backgroundInfo.questionnaire_completed_at && (
                            <div style={{ fontSize: 12, color: backgroundInfo.questionnaire_completed ? 'var(--primary-text)' : 'var(--warning-text)' }}>
                              Completed on {new Date(backgroundInfo.questionnaire_completed_at).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: 40 }}>
                    <div style={{ fontSize: 60, marginBottom: 16 }}>📝</div>
                    <h3 style={{ marginBottom: 8 }}>Complete Your Background Profile</h3>
                    <p style={{ color: 'var(--muted)', marginBottom: 24 }}>
                      Help researchers match you with the right studies by completing your background questionnaire.
                    </p>
                    <button
                      onClick={() => router.push('/participant/background-questionnaire')}
                      style={{
                        padding: '12px 24px',
                        background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                        color: 'white',
                        border: 'none',
                        borderRadius: 8,
                        cursor: 'pointer',
                        fontWeight: 600,
                        boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
                      }}
                    >
                      Complete Questionnaire →
                    </button>
                  </div>
                )}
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
                      <div style={{ marginBottom: 32, padding: 20, background: 'var(--primary-bg)', borderRadius: 12, border: '1px solid var(--primary-border)' }}>
                          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px 0', color: 'var(--primary-text)' }}>You have been approved!</h3>
                          <p style={{ margin: '0 0 16px 0', color: 'var(--primary-text)' }}>The researcher has approved your participation. You can now join the study to start tasks.</p>
                          <button 
                              onClick={() => joinStudy(openedStudy.id)}
                              style={{ padding: '10px 20px', background: 'var(--primary-dark)', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}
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
                        <div style={{ height: 8, background: 'var(--border)', borderRadius: 4, overflow: 'hidden' }}>
                          <div style={{ 
                            height: '100%', 
                            background: 'var(--primary)', 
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
                                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, background: 'var(--info-bg)', color: 'var(--primary-text)', fontWeight: 600 }}>Completed</span>
                                ) : task.evaluation_status === 'in_progress' ? (
                                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, background: 'var(--warning-bg)', color: 'var(--warning-text)', fontWeight: 600 }}>In Progress</span>
                                ) : (
                                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, background: 'var(--hover-bg)', color: 'var(--muted)', fontWeight: 600 }}>Not Started</span>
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
  header: { padding: '10px 12px', borderBottom: '1px solid var(--border)', fontWeight: 700, color: 'var(--text)' } as React.CSSProperties,
  body: { padding: 12, minHeight: 120 } as React.CSSProperties,
}
