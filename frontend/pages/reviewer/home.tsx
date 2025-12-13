import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../../contexts/AuthContext'
import { useNotification } from '../../contexts/NotificationContext'
import { useTheme } from '../../contexts/ThemeContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import ReviewerEvaluationViewer from '../../components/ReviewerEvaluationViewer'
import InfoButton from '../../components/InfoButton'
import { saveAs } from 'file-saver'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'welcome' | 'invitations' | 'studies' | 'study-detail' | 'reviews' | 'profile' | 'account';

interface Review {
  id: number;
  evaluation_id: number;
  status: string;
  quality_score?: number;
  consistency_score?: number;
  completeness_score?: number;
  review_notes?: string;
  reviewed_at?: string;
  created_at: string;
  evaluation: {
    id: number;
    title: string;
    study_title: string;
    participant_name: string;
  };
}

interface Invitation {
  id: number;
  study_id: number;
  study_title: string;
  study_description: string;
  objectives: string;
  study_status: string;
  researcher_email: string;
  researcher_name: string;
  status: string;
  invitation_sent_at: string;
  notes: string;
}

interface Study {
  id: number;
  title: string;
  description: string;
  objectives: string;
  status: string;
  start_date: string;
  end_date: string;
  created_at: string;
  accepted_at: string;
  reviewer_status: string;
  researcher_email: string;
  researcher_name: string;
  completed_evaluations: number;
  my_reviews: number;
}

interface StudyEvaluation {
  id: number;
  task_id: number;
  task_title: string;
  task_description: string;
  status: string;
  completed_at: string;
  time_spent_seconds: number;
  participant_label: string;
  my_review_id: number | null;
  my_review_status: string | null;
}

export default function ReviewerHome() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { addNotification } = useNotification()
  const { theme, toggleTheme } = useTheme()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('welcome')
  const [reviews, setReviews] = useState<Review[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [studies, setStudies] = useState<Study[]>([])
  const [selectedStudy, setSelectedStudy] = useState<Study | null>(null)
  const [studyEvaluations, setStudyEvaluations] = useState<StudyEvaluation[]>([])
  const [loading, setLoading] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ account: false, studies: true })
  
  // Evaluation viewer state
  const [viewingEvaluationId, setViewingEvaluationId] = useState<number | null>(null)
  
  // Notification state
  const [notifications, setNotifications] = useState<any[]>([])
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  
  // Refs for click outside
  const menuRef = useRef<HTMLDivElement>(null)
  const notificationRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Check if user is reviewer
    if (user && user.role !== 'reviewer') {
      router.push('/')
    }
  }, [user, router])

  const logout = () => {
    clearUser()
    try { localStorage.removeItem('userId') } catch {}
    try { localStorage.removeItem('refreshToken') } catch {}
    try { localStorage.removeItem('userEmail') } catch {}
    router.push('/')
  }

  const getAuthToken = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  };

  const toggleSection = (section: string) => {
    setExpanded(prev => ({ ...prev, [section]: !prev[section] }))
  }

  // Fetch invitations
  const fetchInvitations = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/invitations/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setInvitations(data.invitations || [])
      } else {
        addNotification('Failed to fetch invitations', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching invitations', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Fetch studies
  const fetchStudies = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/studies/`, {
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
  }

  // Fetch study evaluations
  const fetchStudyEvaluations = async (studyId: number) => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/studies/${studyId}/evaluations/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setStudyEvaluations(data.evaluations || [])
      } else {
        addNotification('Failed to fetch evaluations', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching evaluations', 'error')
    } finally {
      setLoading(false)
    }
  }

  const fetchReviews = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/reviews/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setReviews(data.reviews || [])
      } else {
        addNotification('Failed to fetch reviews', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching reviews', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Accept invitation
  const acceptInvitation = async (invitationId: number) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/invitations/${invitationId}/accept/`, {
        method: 'POST',
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        addNotification('Invitation accepted! Study added to your list.', 'success')
        fetchInvitations()
        fetchStudies()
      } else {
        const data = await res.json()
        addNotification(data.detail || 'Failed to accept invitation', 'error')
      }
    } catch (e) {
      addNotification('Error accepting invitation', 'error')
    }
  }

  // Decline invitation
  const declineInvitation = async (invitationId: number) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/invitations/${invitationId}/decline/`, {
        method: 'POST',
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        addNotification('Invitation declined', 'info')
        fetchInvitations()
      } else {
        const data = await res.json()
        addNotification(data.detail || 'Failed to decline invitation', 'error')
      }
    } catch (e) {
      addNotification('Error declining invitation', 'error')
    }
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
        setNotifications(data || [])
        setUnreadCount(data.filter((n: any) => !n.is_read).length)
      }
    } catch (e) {
      console.error('Error fetching notifications:', e)
    }
  }

  // Mark notification as read
  const markNotificationRead = async (notificationId: number) => {
    try {
      const token = getAuthToken()
      await fetch(`${API}/api/notifications/${notificationId}/read/`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      fetchNotifications()
    } catch (e) {
      console.error('Error marking notification as read:', e)
    }
  }

  // Handle notification click
  const handleNotificationClick = (notification: any) => {
    markNotificationRead(notification.id)
    setShowNotificationDropdown(false)
    
    // If it's a reviewer invitation, go to invitations panel
    if (notification.type === 'reviewer_invitation') {
      setSelectedPanel('invitations')
      fetchInvitations()
    } else if (notification.action_url) {
      router.push(notification.action_url)
    }
  }

  // Open study detail
  const openStudyDetail = (study: Study) => {
    setSelectedStudy(study)
    setSelectedPanel('study-detail')
    fetchStudyEvaluations(study.id)
  }

  // Initial data fetch
  useEffect(() => {
    fetchInvitations()
    fetchStudies()
    fetchNotifications()
  }, [])

  // Close notification dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) {
        setShowNotificationDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (selectedPanel === 'reviews') {
      fetchReviews()
    } else if (selectedPanel === 'invitations') {
      fetchInvitations()
    } else if (selectedPanel === 'studies') {
      fetchStudies()
    }
  }, [selectedPanel])

  const handleReviewUpdate = async (reviewId: number, updates: any) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/reviews/${reviewId}/`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify(updates)
      })
      if (res.ok) {
        addNotification('Review updated', 'success')
        fetchReviews()
      } else {
        addNotification('Failed to update review', 'error')
      }
    } catch (e) {
      addNotification('Error updating review', 'error')
    }
  }

  const isActive = (panel: PanelType) => selectedPanel === panel

  const subItemStyle = (panel: PanelType) => ({
    ...sideStyles.subItem,
    ...(isActive(panel) ? { background: 'var(--accent)', color: 'white' } : {}),
  })

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'var(--star-active)'
      case 'in_progress': return 'var(--primary)'
      case 'completed': return 'var(--primary)'
      case 'rejected': return 'var(--danger)'
      default: return 'var(--muted)'
    }
  }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Reviewer Dashboard</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/reviewer/home')}> 
            <Image src={logo} alt="Evalify" width={90} height={45} />
            <span style={{ marginLeft: 12, fontWeight: 'bold', fontSize: 18 }}>Reviewer Dashboard</span>
        </div>
        <div style={headerStyles.right}>
          {/* Notification Button */}
          <div ref={notificationRef} style={{ position: 'relative' }}>
            <button
              onClick={() => setShowNotificationDropdown(!showNotificationDropdown)}
              style={{ 
                padding: '6px 12px', 
                borderRadius: 6, 
                border: 'none', 
                background: 'var(--panel-bg)', 
                color: 'var(--text)', 
                cursor: 'pointer', 
                marginRight: 12,
                position: 'relative'
              }}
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
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            
            {/* Notification Dropdown */}
            {showNotificationDropdown && (
              <div style={{
                position: 'absolute',
                top: '100%',
                right: 0,
                marginTop: 8,
                width: 350,
                maxHeight: 400,
                overflowY: 'auto',
                background: 'var(--panel-bg)',
                border: '1px solid var(--border)',
                borderRadius: 12,
                boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
                zIndex: 1000
              }}>
                <div style={{ padding: 16, borderBottom: '1px solid var(--border)', fontWeight: 600, color: 'var(--text)' }}>
                  Notifications
                </div>
                {notifications.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>
                    No notifications
                  </div>
                ) : (
                  notifications.slice(0, 10).map((notif: any) => (
                    <div
                      key={notif.id}
                      onClick={() => handleNotificationClick(notif)}
                      style={{
                        padding: 12,
                        borderBottom: '1px solid var(--border)',
                        cursor: 'pointer',
                        background: notif.is_read ? 'transparent' : 'rgba(245, 158, 11, 0.05)',
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = notif.is_read ? 'transparent' : 'rgba(245, 158, 11, 0.05)'}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 20 }}>
                          {notif.type === 'reviewer_invitation' ? '📬' : '🔔'}
                        </span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: notif.is_read ? 400 : 600, fontSize: 13, color: 'var(--text)' }}>
                            {notif.title}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                            {notif.message?.substring(0, 80)}...
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                            {new Date(notif.created_at).toLocaleDateString()}
                          </div>
                        </div>
                        {!notif.is_read && (
                          <span style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: 'var(--warning)',
                            flexShrink: 0
                          }} />
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
          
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
                background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
              }}>📋</span>
              <span>Menu</span>
              <InfoButton
                title="Reviewer Navigation"
                content={
                  <div>
                    <p style={{ marginTop: 0 }}><strong>Dashboard:</strong> View your review statistics and pending tasks.</p>
                    <p><strong>Study Invitations:</strong> Accept or decline study review invitations from researchers.</p>
                    <p><strong>Active Studies:</strong> Access studies you're reviewing and view participant evaluations.</p>
                    <p><strong>Review History:</strong> See all reviews you've completed and their status.</p>
                    <p style={{ marginBottom: 0 }}><strong>Settings:</strong> Update your personal information and preferences.</p>
                  </div>
                }
                position="right"
              />
            </div>
            
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('welcome') ? { 
                  background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)',
                } : {}),
              }}
              onClick={() => setSelectedPanel('welcome')}
              onMouseEnter={(e) => { if (!isActive('welcome')) e.currentTarget.style.background = 'rgba(245, 158, 11, 0.1)'; }}
              onMouseLeave={(e) => { if (!isActive('welcome')) e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📊</span>
                <span>Dashboard</span>
              </span>
            </div>

            <div style={{ height: 10 }} />

            {/* Invitations */}
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('invitations') ? { 
                  background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)',
                } : {}),
              }}
              onClick={() => setSelectedPanel('invitations')}
              onMouseEnter={(e) => { if (!isActive('invitations')) e.currentTarget.style.background = 'rgba(245, 158, 11, 0.1)'; }}
              onMouseLeave={(e) => { if (!isActive('invitations')) e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📬</span>
                <span>Study Invitations</span>
                {invitations.length > 0 && (
                  <span style={{
                    background: 'var(--danger)',
                    color: 'white',
                    padding: '2px 8px',
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 600,
                  }}>{invitations.length}</span>
                )}
              </span>
            </div>

            <div style={{ height: 10 }} />

            {/* Active Studies */}
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('studies') || isActive('study-detail') ? { 
                  background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)',
                } : {}),
              }}
              onClick={() => setSelectedPanel('studies')}
              onMouseEnter={(e) => { if (!isActive('studies') && !isActive('study-detail')) e.currentTarget.style.background = 'rgba(245, 158, 11, 0.1)'; }}
              onMouseLeave={(e) => { if (!isActive('studies') && !isActive('study-detail')) e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📁</span>
                <span>Active Studies</span>
                <span style={{
                  background: 'rgba(245, 158, 11, 0.2)',
                  color: 'var(--text)',
                  padding: '2px 8px',
                  borderRadius: 12,
                  fontSize: 11,
                }}>{studies.length}</span>
              </span>
            </div>

            <div style={{ height: 10 }} />

            {/* Reviews */}
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('reviews') ? { 
                  background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)', 
                  color: 'white',
                  boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)',
                } : {}),
              }}
              onClick={() => setSelectedPanel('reviews')}
              onMouseEnter={(e) => { if (!isActive('reviews')) e.currentTarget.style.background = 'rgba(245, 158, 11, 0.1)'; }}
              onMouseLeave={(e) => { if (!isActive('reviews')) e.currentTarget.style.background = 'var(--bg)'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>📝</span>
                <span>Review History</span>
              </span>
            </div>

            <div style={{ height: 10 }} />

            {/* Account accordion */}
            <div>
              <div 
                style={{
                  ...sideStyles.sectionTitle,
                  ...(expanded['account'] ? { 
                    background: 'rgba(245, 158, 11, 0.08)',
                    borderColor: 'rgba(245, 158, 11, 0.2)',
                  } : {}),
                }} 
                onClick={() => toggleSection('account')}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(245, 158, 11, 0.1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = expanded['account'] ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>👤</span>
                  <span>Settings</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['account'] ? '▼' : '▶'}</span>
              </div>
              {expanded['account'] && (
                <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(245, 158, 11, 0.3)', paddingLeft: 12 }}>
                  <button 
                    onClick={() => setSelectedPanel('profile')} 
                    style={{...subItemStyle('profile'), display: 'flex', alignItems: 'center', gap: 8}}
                  >
                    <span>✏️</span> Profile
                  </button>
                  <button 
                    onClick={() => { clearUser(); router.push('/?logged_out=1') }} 
                    style={{ 
                      ...sideStyles.subItem, 
                      background: 'linear-gradient(135deg, var(--danger) 0%, var(--danger) 100%)', 
                      color: 'white', 
                      border: 'none',
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: 8,
                      boxShadow: '0 2px 8px rgba(239, 68, 68, 0.3)',
                    }}
                  >
                    <span>🚪</span> Logout
                  </button>
                </div>
              )}
            </div>
          </nav>
        </aside>

        <div style={mainStyles.content}>
          {selectedPanel === 'welcome' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              {/* Welcome Header */}
              <div style={{
                ...contentStyles.panelCard,
                background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                color: 'white',
                border: 'none'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h1 style={{ margin: '0 0 8px', fontSize: 28, fontWeight: 700 }}>
                      👋 Welcome back, {user?.first_name || user?.email?.split('@')[0] || 'Reviewer'}!
                    </h1>
                    <p style={{ margin: 0, opacity: 0.9, fontSize: 15 }}>
                      Here's your review activity overview
                    </p>
                  </div>
                  <div style={{ fontSize: 48, opacity: 0.3 }}>📊</div>
                </div>
              </div>

              {/* Stats Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
                <div 
                  style={{ 
                    padding: 24, 
                    background: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)', 
                    borderRadius: 16, 
                    border: '1px solid var(--warning)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onClick={() => setSelectedPanel('invitations')}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(245, 158, 11, 0.3)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: 36, fontWeight: 'bold', color: 'var(--warning-text)' }}>{invitations.length}</div>
                      <div style={{ color: 'var(--warning-text)', fontWeight: 600, fontSize: 14 }}>Pending Invitations</div>
                    </div>
                    <div style={{ fontSize: 32, opacity: 0.5 }}>📬</div>
                  </div>
                  {invitations.length > 0 && (
                    <div style={{ marginTop: 12, padding: '6px 12px', background: 'rgba(146, 64, 14, 0.1)', borderRadius: 8, fontSize: 12, color: 'var(--warning-text)' }}>
                      Action required
                    </div>
                  )}
                </div>

                <div 
                  style={{ 
                    padding: 24, 
                    background: 'linear-gradient(135deg, var(--info-bg) 0%, var(--info-bg) 100%)', 
                    borderRadius: 16, 
                    border: '1px solid var(--primary)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onClick={() => setSelectedPanel('studies')}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(59, 130, 246, 0.3)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: 36, fontWeight: 'bold', color: 'var(--primary-text)' }}>{studies.length}</div>
                      <div style={{ color: 'var(--primary-text)', fontWeight: 600, fontSize: 14 }}>Active Studies</div>
                    </div>
                    <div style={{ fontSize: 32, opacity: 0.5 }}>📚</div>
                  </div>
                </div>

                <div 
                  style={{ 
                    padding: 24, 
                    background: 'linear-gradient(135deg, var(--success-bg) 0%, var(--success-light) 100%)', 
                    borderRadius: 16, 
                    border: '1px solid var(--primary)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onClick={() => setSelectedPanel('reviews')}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(59, 130, 246, 0.3)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: 36, fontWeight: 'bold', color: 'var(--success-text)' }}>{reviews.filter(r => r.status === 'approved' || r.status === 'completed').length}</div>
                      <div style={{ color: 'var(--primary-text)', fontWeight: 600, fontSize: 14 }}>Completed Reviews</div>
                    </div>
                    <div style={{ fontSize: 32, opacity: 0.5 }}>✅</div>
                  </div>
                </div>

                <div 
                  style={{ 
                    padding: 24, 
                    background: 'linear-gradient(135deg, var(--pink-bg) 0%, var(--pink-light) 100%)', 
                    borderRadius: 16, 
                    border: '1px solid var(--pink)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onClick={() => setSelectedPanel('reviews')}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(236, 72, 153, 0.3)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: 36, fontWeight: 'bold', color: 'var(--pink-text)' }}>{reviews.filter(r => r.status === 'pending' || r.status === 'in_progress' || r.status === 'in_review').length}</div>
                      <div style={{ color: 'var(--pink-text)', fontWeight: 600, fontSize: 14 }}>Pending Reviews</div>
                    </div>
                    <div style={{ fontSize: 32, opacity: 0.5 }}>⏳</div>
                  </div>
                </div>
              </div>

              {/* Two Column Layout */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 24 }}>
                {/* Recent Invitations */}
                <div style={contentStyles.panelCard}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>📬 Recent Invitations</h3>
                    <button 
                      onClick={() => setSelectedPanel('invitations')}
                      style={{ 
                        background: 'none', 
                        border: 'none', 
                        color: 'var(--accent)', 
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 500
                      }}
                    >
                      View All →
                    </button>
                  </div>
                  {invitations.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
                      <span style={{ fontSize: 40, display: 'block', marginBottom: 8 }}>📭</span>
                      <p style={{ margin: 0 }}>No pending invitations</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {invitations.slice(0, 3).map(inv => (
                        <div 
                          key={inv.id}
                          style={{
                            padding: 16,
                            background: 'var(--bg)',
                            borderRadius: 10,
                            border: '1px solid var(--border)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                        >
                          <div>
                            <h4 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600 }}>{inv.study_title}</h4>
                            <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                              From: {inv.researcher_name || inv.researcher_email}
                            </p>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button 
                              onClick={() => acceptInvitation(inv.id)}
                              style={{
                                padding: '6px 12px',
                                background: 'var(--primary)',
                                color: 'white',
                                border: 'none',
                                borderRadius: 6,
                                cursor: 'pointer',
                                fontSize: 12,
                                fontWeight: 500
                              }}
                            >
                              Accept
                            </button>
                            <button 
                              onClick={() => declineInvitation(inv.id)}
                              style={{
                                padding: '6px 12px',
                                background: 'transparent',
                                color: 'var(--danger)',
                                border: '1px solid var(--danger)',
                                borderRadius: 6,
                                cursor: 'pointer',
                                fontSize: 12,
                                fontWeight: 500
                              }}
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Active Studies Quick Access */}
                <div style={contentStyles.panelCard}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>📚 Active Studies</h3>
                    <button 
                      onClick={() => setSelectedPanel('studies')}
                      style={{ 
                        background: 'none', 
                        border: 'none', 
                        color: 'var(--accent)', 
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 500
                      }}
                    >
                      View All →
                    </button>
                  </div>
                  {studies.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
                      <span style={{ fontSize: 40, display: 'block', marginBottom: 8 }}>📋</span>
                      <p style={{ margin: 0 }}>No studies yet. Accept invitations to start!</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {studies.slice(0, 3).map(study => (
                        <div 
                          key={study.id}
                          onClick={() => openStudyDetail(study)}
                          style={{
                            padding: 16,
                            background: 'var(--bg)',
                            borderRadius: 10,
                            border: '1px solid var(--border)',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                              <h4 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600 }}>{study.title}</h4>
                              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                                {study.completed_evaluations} evaluations • {study.my_reviews || 0} reviewed
                              </p>
                            </div>
                            <span style={{ 
                              padding: '4px 10px', 
                              borderRadius: 20, 
                              background: study.status === 'active' ? 'var(--success-bg)' : 'var(--border)',
                              color: study.status === 'active' ? 'var(--success-text)' : 'var(--muted)',
                              fontSize: 11,
                              fontWeight: 500
                            }}>
                              {study.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Actions */}
              <div style={contentStyles.panelCard}>
                <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 600 }}>⚡ Quick Actions</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <button
                    onClick={() => setSelectedPanel('invitations')}
                    style={{
                      padding: 20,
                      background: 'var(--bg)',
                      border: '2px dashed var(--border)',
                      borderRadius: 12,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.background = 'rgba(245, 158, 11, 0.05)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <div style={{ fontSize: 24, marginBottom: 8 }}>📬</div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>Check Invitations</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Review pending study invitations</div>
                  </button>
                  
                  <button
                    onClick={() => setSelectedPanel('studies')}
                    style={{
                      padding: 20,
                      background: 'var(--bg)',
                      border: '2px dashed var(--border)',
                      borderRadius: 12,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.background = 'rgba(245, 158, 11, 0.05)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <div style={{ fontSize: 24, marginBottom: 8 }}>🔍</div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>Browse Studies</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>View and review study evaluations</div>
                  </button>
                  
                  <button
                    onClick={() => setSelectedPanel('reviews')}
                    style={{
                      padding: 20,
                      background: 'var(--bg)',
                      border: '2px dashed var(--border)',
                      borderRadius: 12,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.background = 'rgba(245, 158, 11, 0.05)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <div style={{ fontSize: 24, marginBottom: 8 }}>📝</div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>Review History</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>View your completed reviews</div>
                  </button>
                  
                  <button
                    onClick={() => setSelectedPanel('profile')}
                    style={{
                      padding: 20,
                      background: 'var(--bg)',
                      border: '2px dashed var(--border)',
                      borderRadius: 12,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.background = 'rgba(245, 158, 11, 0.05)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <div style={{ fontSize: 24, marginBottom: 8 }}>👤</div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>Settings</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Update your personal information and preferences</div>
                  </button>
                </div>
              </div>

              {/* Tips Section */}
              <div style={{
                ...contentStyles.panelCard,
                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.05) 0%, rgba(147, 51, 234, 0.05) 100%)',
                border: '1px solid rgba(59, 130, 246, 0.2)'
              }}>
                <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                  💡 Reviewer Tips
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{ 
                      width: 32, 
                      height: 32, 
                      borderRadius: '50%', 
                      background: 'rgba(59, 130, 246, 0.1)', 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontSize: 14
                    }}>1</div>
                    <div>
                      <h4 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600 }}>Blind Review Process</h4>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                        Participant identities are hidden to ensure unbiased evaluation.
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{ 
                      width: 32, 
                      height: 32, 
                      borderRadius: '50%', 
                      background: 'rgba(59, 130, 246, 0.1)', 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontSize: 14
                    }}>2</div>
                    <div>
                      <h4 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600 }}>Scoring Criteria</h4>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                        Rate quality, consistency, and completeness on a scale of 0-10.
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{ 
                      width: 32, 
                      height: 32, 
                      borderRadius: '50%', 
                      background: 'rgba(59, 130, 246, 0.1)', 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontSize: 14
                    }}>3</div>
                    <div>
                      <h4 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600 }}>Code Edits</h4>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                        View participant code changes with side-by-side diff view.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Invitations Panel */}
          {selectedPanel === 'invitations' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>Study Invitations</h2>
                <button onClick={fetchInvitations} style={contentStyles.secondaryBtn}>Refresh</button>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : invitations.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                  <span style={{ fontSize: 48 }}>📭</span>
                  <p>No pending invitations</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {invitations.map(inv => (
                    <div key={inv.id} style={{ 
                      background: 'var(--bg)', 
                      padding: 20, 
                      borderRadius: 12, 
                      border: '1px solid var(--border)',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <h3 style={{ margin: '0 0 8px 0' }}>{inv.study_title}</h3>
                          <p style={{ margin: '0 0 8px 0', color: 'var(--muted)', fontSize: 14 }}>{inv.study_description}</p>
                          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                            <span>From: <strong>{inv.researcher_name || inv.researcher_email}</strong></span>
                            {inv.invitation_sent_at && (
                              <span style={{ marginLeft: 16 }}>
                                Sent: {new Date(inv.invitation_sent_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button 
                            onClick={() => acceptInvitation(inv.id)}
                            style={{ 
                              padding: '10px 20px', 
                              background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
                              color: 'white', 
                              border: 'none', 
                              borderRadius: 8, 
                              cursor: 'pointer',
                              fontWeight: 500,
                              boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
                            }}
                          >
                            ✓ Accept
                          </button>
                          <button 
                            onClick={() => declineInvitation(inv.id)}
                            style={{ 
                              padding: '10px 20px', 
                              background: 'var(--panel-bg)', 
                              color: 'var(--danger)', 
                              border: '1px solid var(--danger)', 
                              borderRadius: 8, 
                              cursor: 'pointer',
                              fontWeight: 500
                            }}
                          >
                            ✗ Decline
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Active Studies Panel */}
          {selectedPanel === 'studies' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>Active Studies</h2>
                <button onClick={fetchStudies} style={contentStyles.secondaryBtn}>Refresh</button>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : studies.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                  <span style={{ fontSize: 48 }}>📚</span>
                  <p>No studies yet. Accept invitations to start reviewing!</p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
                  {studies.map(study => (
                    <div 
                      key={study.id} 
                      style={{ 
                        background: 'var(--bg)', 
                        padding: 20, 
                        borderRadius: 12, 
                        border: '1px solid var(--border)',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                      }}
                      onClick={() => openStudyDetail(study)}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--warning)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(245, 158, 11, 0.2)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.05)'; }}
                    >
                      <h3 style={{ margin: '0 0 8px 0' }}>{study.title}</h3>
                      <p style={{ margin: '0 0 12px 0', color: 'var(--muted)', fontSize: 14, lineHeight: 1.5 }}>
                        {study.description?.substring(0, 100)}{study.description?.length > 100 ? '...' : ''}
                      </p>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                        <span style={{ 
                          padding: '4px 10px', 
                          borderRadius: 20, 
                          background: study.status === 'active' ? 'var(--success-bg)' : 'var(--border)',
                          color: study.status === 'active' ? 'var(--success-text)' : 'var(--muted)',
                          fontWeight: 500
                        }}>
                          {study.status}
                        </span>
                        <span style={{ color: 'var(--muted)' }}>
                          {study.completed_evaluations} evaluations
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Study Detail Panel - Improved UX */}
          {selectedPanel === 'study-detail' && selectedStudy && (
            <div style={contentStyles.panelCard}>
              {/* Header with Back Button */}
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'flex-start', 
                marginBottom: 24,
                paddingBottom: 20,
                borderBottom: '1px solid var(--border)'
              }}>
                <div>
                  <button 
                    onClick={() => setSelectedPanel('studies')} 
                    style={{ 
                      background: 'none', 
                      border: 'none', 
                      color: 'var(--accent)', 
                      cursor: 'pointer', 
                      marginBottom: 12, 
                      fontSize: 14,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: 0
                    }}
                  >
                    <span style={{ fontSize: 18 }}>←</span> Back to Studies
                  </button>
                  <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{selectedStudy.title}</h2>
                  <p style={{ margin: '8px 0 0', color: 'var(--muted)', fontSize: 14 }}>
                    {selectedStudy.description}
                  </p>
                </div>
                <button 
                  onClick={() => fetchStudyEvaluations(selectedStudy.id)} 
                  style={{
                    ...contentStyles.secondaryBtn,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  🔄 Refresh
                </button>
              </div>

              {/* Study Stats Cards */}
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
                gap: 16, 
                marginBottom: 28 
              }}>
                <div style={{
                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(217, 119, 6, 0.05) 100%)',
                  border: '1px solid rgba(245, 158, 11, 0.2)',
                  borderRadius: 12,
                  padding: 20,
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--warning)' }}>
                    {studyEvaluations.length}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Total Evaluations</div>
                </div>
                <div style={{
                  background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(5, 150, 105, 0.05) 100%)',
                  border: '1px solid rgba(59, 130, 246, 0.2)',
                  borderRadius: 12,
                  padding: 20,
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)' }}>
                    {studyEvaluations.filter(e => e.my_review_status === 'approved').length}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Reviewed</div>
                </div>
                <div style={{
                  background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(37, 99, 235, 0.05) 100%)',
                  border: '1px solid rgba(59, 130, 246, 0.2)',
                  borderRadius: 12,
                  padding: 20,
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)' }}>
                    {studyEvaluations.filter(e => !e.my_review_id).length}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Pending Review</div>
                </div>
                <div style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 20,
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>
                    {selectedStudy.researcher_name || selectedStudy.researcher_email}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Researcher</div>
                </div>
              </div>

              {/* Section Title */}
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                marginBottom: 16 
              }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>📋 Evaluations to Review</h3>
                  <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4, marginBottom: 0 }}>
                    Participant identities are hidden for blind review
                  </p>
                </div>
              </div>

              {loading ? (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{ 
                    width: 40, 
                    height: 40, 
                    border: '3px solid var(--border)',
                    borderTopColor: 'var(--accent)',
                    borderRadius: '50%',
                    margin: '0 auto 12px',
                    animation: 'spin 1s linear infinite'
                  }} />
                  <p style={{ color: 'var(--muted)' }}>Loading evaluations...</p>
                </div>
              ) : studyEvaluations.length === 0 ? (
                <div style={{ 
                  textAlign: 'center', 
                  padding: 60, 
                  color: 'var(--muted)',
                  background: 'var(--bg)',
                  borderRadius: 12,
                  border: '1px solid var(--border)'
                }}>
                  <span style={{ fontSize: 56, display: 'block', marginBottom: 16 }}>📋</span>
                  <h3 style={{ margin: '0 0 8px', fontWeight: 600 }}>No Evaluations Yet</h3>
                  <p style={{ margin: 0 }}>Completed evaluations will appear here for review</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {studyEvaluations.map(ev => {
                    const isReviewed = ev.my_review_status === 'approved';
                    const isPending = !ev.my_review_id;
                    
                    return (
                      <div 
                        key={ev.id} 
                        style={{ 
                          background: 'var(--bg)',
                          border: `1px solid ${isPending ? 'rgba(245, 158, 11, 0.3)' : 'var(--border)'}`,
                          borderRadius: 12,
                          padding: 20,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          transition: 'all 0.2s ease',
                          cursor: 'pointer'
                        }}
                        onClick={() => setViewingEvaluationId(ev.id)}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = 'translateY(-2px)';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'translateY(0)';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                          {/* Status Icon */}
                          <div style={{
                            width: 48,
                            height: 48,
                            borderRadius: '50%',
                            background: isReviewed 
                              ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)'
                              : isPending
                                ? 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)'
                                : 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'white',
                            fontSize: 20
                          }}>
                            {isReviewed ? '✓' : isPending ? '!' : '⏳'}
                          </div>
                          
                          {/* Info */}
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                              <span style={{ 
                                background: 'linear-gradient(135deg, var(--hover-bg) 0%, var(--border) 100%)', 
                                padding: '4px 12px', 
                                borderRadius: 20,
                                fontSize: 13,
                                fontWeight: 500
                              }}>
                                🎭 {ev.participant_label}
                              </span>
                              <span style={{ 
                                padding: '4px 10px', 
                                borderRadius: 20, 
                                background: isReviewed ? 'var(--success-bg)' : isPending ? 'var(--warning-bg)' : 'var(--info-bg)',
                                color: isReviewed ? 'var(--success-text)' : isPending ? 'var(--warning-text)' : 'var(--primary-text)',
                                fontSize: 11,
                                fontWeight: 600,
                                textTransform: 'uppercase',
                                letterSpacing: '0.5px'
                              }}>
                                {isReviewed ? '✓ Reviewed' : isPending ? 'Pending' : 'In Progress'}
                              </span>
                            </div>
                            <h4 style={{ margin: '0 0 4px', fontWeight: 600, fontSize: 15 }}>{ev.task_title}</h4>
                            <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 16 }}>
                              <span>📅 {ev.completed_at ? new Date(ev.completed_at).toLocaleDateString() : 'N/A'}</span>
                              <span>⏱️ {ev.time_spent_seconds ? `${Math.round(ev.time_spent_seconds / 60)} min` : 'N/A'}</span>
                            </div>
                          </div>
                        </div>
                        
                        {/* Action Button */}
                        <button 
                          onClick={(e) => { e.stopPropagation(); setViewingEvaluationId(ev.id); }}
                          style={{ 
                            padding: '10px 20px', 
                            background: isPending 
                              ? 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)' 
                              : 'var(--panel-bg)', 
                            color: isPending ? 'white' : 'var(--text)', 
                            border: isPending ? 'none' : '1px solid var(--border)',
                            borderRadius: 8, 
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: 13,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            transition: 'all 0.2s ease'
                          }}
                        >
                          {isPending ? (
                            <>🔍 Start Review</>
                          ) : (
                            <>📄 View Details</>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {selectedPanel === 'reviews' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
                <h2 style={{ margin: 0 }}>Review History</h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  {reviews.length > 0 && (
                    <>
                      <button
                        onClick={() => {
                          // Export to CSV
                          const csvContent = [
                            ['Study', 'Task', 'Participant', 'Status', 'Quality', 'Consistency', 'Completeness', 'Average', 'Date'].join(','),
                            ...reviews.map(r => {
                              const avg = (r.quality_score !== null && r.consistency_score !== null && r.completeness_score !== null)
                                ? ((r.quality_score + r.consistency_score + r.completeness_score) / 3).toFixed(1)
                                : 'N/A';
                              return [
                                `"${r.evaluation.study_title}"`,
                                `"${r.evaluation.title}"`,
                                `"${r.evaluation.participant_name}"`,
                                r.status === 'approved' || r.status === 'completed' ? 'Completed' : r.status,
                                r.quality_score ?? 'N/A',
                                r.consistency_score ?? 'N/A',
                                r.completeness_score ?? 'N/A',
                                avg,
                                r.reviewed_at ? new Date(r.reviewed_at).toLocaleDateString() : 'N/A'
                              ].join(',');
                            })
                          ].join('\n');
                          const blob = new Blob([csvContent], { type: 'text/csv' });
                          saveAs(blob, `my_reviews_${new Date().toISOString().split('T')[0]}.csv`);
                        }}
                        style={{
                          padding: '8px 14px',
                          background: 'var(--bg)',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          color: 'var(--text)',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        📄 CSV
                      </button>
                      <button
                        onClick={async () => {
                          // Export to PDF - dynamic import for client-side only
                          const jsPDF = (await import('jspdf')).default;
                          const { default: autoTable } = await import('jspdf-autotable');
                          
                          const doc = new jsPDF();
                          const pageWidth = doc.internal.pageSize.getWidth();
                          
                          // Title
                          doc.setFontSize(18);
                          doc.setTextColor(245, 158, 11);
                          doc.text('Review History Report', pageWidth / 2, 20, { align: 'center' });
                          
                          // Export date
                          doc.setFontSize(10);
                          doc.setTextColor(100);
                          doc.text(`Exported: ${new Date().toLocaleString()}`, pageWidth / 2, 28, { align: 'center' });
                          
                          // Summary
                          const completedCount = reviews.filter(r => r.status === 'approved' || r.status === 'completed').length;
                          const pendingCount = reviews.length - completedCount;
                          const avgScores = reviews
                            .filter(r => r.quality_score !== null && r.consistency_score !== null && r.completeness_score !== null)
                            .map(r => (r.quality_score! + r.consistency_score! + r.completeness_score!) / 3);
                          const overallAvg = avgScores.length > 0 
                            ? (avgScores.reduce((a, b) => a + b, 0) / avgScores.length).toFixed(1) 
                            : 'N/A';
                          
                          doc.setFontSize(12);
                          doc.setTextColor(0);
                          doc.text('Summary', 14, 42);
                          
                          doc.setFontSize(10);
                          doc.text(`Total Reviews: ${reviews.length}`, 14, 50);
                          doc.text(`Completed: ${completedCount}`, 14, 57);
                          doc.text(`Pending: ${pendingCount}`, 14, 64);
                          doc.text(`Overall Average Score: ${overallAvg}`, 14, 71);
                          
                          // Reviews table
                          autoTable(doc, {
                            startY: 82,
                            head: [['Study', 'Task', 'Status', 'Quality', 'Consistency', 'Completeness', 'Avg']],
                            body: reviews.map(r => {
                              const avg = (r.quality_score !== null && r.consistency_score !== null && r.completeness_score !== null)
                                ? ((r.quality_score + r.consistency_score + r.completeness_score) / 3).toFixed(1)
                                : '-';
                              return [
                                r.evaluation.study_title.substring(0, 25),
                                r.evaluation.title.substring(0, 20),
                                r.status === 'approved' || r.status === 'completed' ? 'Done' : 'Pending',
                                r.quality_score ?? '-',
                                r.consistency_score ?? '-',
                                r.completeness_score ?? '-',
                                avg
                              ];
                            }),
                            styles: { fontSize: 8 },
                            headStyles: { fillColor: [245, 158, 11] }
                          });
                          
                          doc.save(`my_reviews_${new Date().toISOString().split('T')[0]}.pdf`);
                        }}
                        style={{
                          padding: '8px 14px',
                          background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                          border: 'none',
                          borderRadius: 8,
                          color: 'white',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        📕 PDF
                      </button>
                    </>
                  )}
                  <button onClick={fetchReviews} style={contentStyles.secondaryBtn}>Refresh</button>
                </div>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : reviews.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                  <span style={{ fontSize: 48 }}>📝</span>
                  <p>No reviews yet. Start reviewing evaluations from your studies!</p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: 12 }}>Study</th>
                        <th style={{ padding: 12 }}>Task</th>
                        <th style={{ padding: 12 }}>Participant</th>
                        <th style={{ padding: 12 }}>Status</th>
                        <th style={{ padding: 12, textAlign: 'center' }}>Quality</th>
                        <th style={{ padding: 12, textAlign: 'center' }}>Consistency</th>
                        <th style={{ padding: 12, textAlign: 'center' }}>Completeness</th>
                        <th style={{ padding: 12, textAlign: 'center' }}>Average</th>
                        <th style={{ padding: 12 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviews.map(r => {
                        const hasAllScores = r.quality_score !== null && r.quality_score !== undefined &&
                                            r.consistency_score !== null && r.consistency_score !== undefined &&
                                            r.completeness_score !== null && r.completeness_score !== undefined;
                        const avgScore = hasAllScores 
                          ? ((Number(r.quality_score) + Number(r.consistency_score) + Number(r.completeness_score)) / 3).toFixed(1)
                          : '-';
                        return (
                          <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: 12 }}>{r.evaluation.study_title}</td>
                            <td style={{ padding: 12 }}>{r.evaluation.title}</td>
                            <td style={{ padding: 12 }}>
                              <span style={{ 
                                background: 'var(--bg)', 
                                padding: '4px 8px', 
                                borderRadius: 6,
                                fontSize: 13 
                              }}>
                                🎭 {r.evaluation.participant_name}
                              </span>
                            </td>
                            <td style={{ padding: 12 }}>
                              <span 
                                  style={{ 
                                      padding: '4px 10px', 
                                      borderRadius: 12, 
                                      background: (r.status === 'approved' || r.status === 'completed') ? 'var(--success)' : r.status === 'in_review' ? 'var(--primary)' : 'var(--star-active)',
                                      color: 'white',
                                      fontSize: 12,
                                      fontWeight: 500
                                  }}
                              >
                                  {(r.status === 'approved' || r.status === 'completed') ? '✓ Completed' : r.status === 'in_review' ? 'In Progress' : r.status}
                              </span>
                            </td>
                            <td style={{ padding: 12, textAlign: 'center' }}>
                              <span style={{ 
                                fontWeight: 600, 
                                color: r.quality_score !== null && r.quality_score !== undefined ? (r.quality_score >= 7 ? 'var(--primary)' : r.quality_score >= 4 ? 'var(--warning)' : 'var(--danger)') : 'var(--muted)'
                              }}>
                                {r.quality_score !== null && r.quality_score !== undefined ? r.quality_score : '-'}
                              </span>
                            </td>
                            <td style={{ padding: 12, textAlign: 'center' }}>
                              <span style={{ 
                                fontWeight: 600, 
                                color: r.consistency_score !== null && r.consistency_score !== undefined ? (r.consistency_score >= 7 ? 'var(--primary)' : r.consistency_score >= 4 ? 'var(--warning)' : 'var(--danger)') : 'var(--muted)'
                              }}>
                                {r.consistency_score !== null && r.consistency_score !== undefined ? r.consistency_score : '-'}
                              </span>
                            </td>
                            <td style={{ padding: 12, textAlign: 'center' }}>
                              <span style={{ 
                                fontWeight: 600, 
                                color: r.completeness_score !== null && r.completeness_score !== undefined ? (r.completeness_score >= 7 ? 'var(--primary)' : r.completeness_score >= 4 ? 'var(--warning)' : 'var(--danger)') : 'var(--muted)'
                              }}>
                                {r.completeness_score !== null && r.completeness_score !== undefined ? r.completeness_score : '-'}
                              </span>
                            </td>
                            <td style={{ padding: 12, textAlign: 'center' }}>
                              <span style={{ 
                                fontWeight: 700, 
                                fontSize: 15,
                                color: avgScore !== '-' ? (parseFloat(avgScore as string) >= 7 ? 'var(--primary)' : parseFloat(avgScore as string) >= 4 ? 'var(--warning)' : 'var(--danger)') : 'var(--muted)'
                              }}>
                                {avgScore}
                              </span>
                            </td>
                            <td style={{ padding: 12 }}>
                              <button 
                                onClick={() => setViewingEvaluationId(r.evaluation_id)}
                                style={{ 
                                  padding: '6px 14px', 
                                  background: (r.status === 'approved' || r.status === 'completed') ? 'var(--bg)' : 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)', 
                                  color: (r.status === 'approved' || r.status === 'completed') ? 'var(--text)' : 'white', 
                                  border: (r.status === 'approved' || r.status === 'completed') ? '1px solid var(--border)' : 'none',
                                  borderRadius: 6, 
                                  cursor: 'pointer',
                                  fontSize: 13,
                                  fontWeight: 500
                                }}
                              >
                                {(r.status === 'approved' || r.status === 'completed') ? '👁 View Review' : '✏️ Continue Review'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {selectedPanel === 'profile' && (
            <div style={contentStyles.panelCard}>
              <h2>Settings</h2>
              <UpdateProfileForm />
            </div>
          )}
        </div>
      </main>

      {/* Evaluation Viewer Modal */}
      {viewingEvaluationId && (
        <ReviewerEvaluationViewer
          evaluationId={viewingEvaluationId}
          onClose={() => setViewingEvaluationId(null)}
          onReviewSubmitted={() => {
            // Refresh evaluations after review is submitted
            if (selectedStudy) {
              fetchStudyEvaluations(selectedStudy.id)
            }
            fetchReviews()
          }}
        />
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
    marginBottom: 4,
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
  panelCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)', marginBottom: 12 } as React.CSSProperties,
  secondaryBtn: { padding: '8px 12px', background: 'var(--bg)', color: 'var(--link)', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
}
