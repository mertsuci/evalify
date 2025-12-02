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
  
  // Refs for click outside
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Check if user is reviewer
    if (user && user.role !== 'reviewer') {
      router.push('/')
    }
  }, [user, router])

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

  // Fetch invitations
  const fetchInvitations = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/reviewer/invitations/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
    ...(isActive(panel) ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
  })

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return '#fbbf24'
      case 'in_progress': return '#3b82f6'
      case 'completed': return '#10b981'
      case 'rejected': return '#ef4444'
      default: return '#6b7280'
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
                background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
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
                ...(isActive('welcome') ? { 
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', 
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
                <span>Welcome & Statistics</span>
              </span>
            </div>

            <div style={{ height: 10 }} />

            {/* Invitations */}
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('invitations') ? { 
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', 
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
                <span>Invitations</span>
                {invitations.length > 0 && (
                  <span style={{
                    background: '#ef4444',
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

            {/* My Studies */}
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('studies') || isActive('study-detail') ? { 
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', 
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
                <span>My Studies</span>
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
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', 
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
                <span>My Reviews</span>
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
                  <span>Account</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['account'] ? '▼' : '▶'}</span>
              </div>
              {expanded['account'] && (
                <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(245, 158, 11, 0.3)', paddingLeft: 12 }}>
                  <button 
                    onClick={() => setSelectedPanel('profile')} 
                    style={{...subItemStyle('profile'), display: 'flex', alignItems: 'center', gap: 8}}
                  >
                    <span>✏️</span> Update profile
                  </button>
                  <button 
                    onClick={() => { clearUser(); router.push('/?logged_out=1') }} 
                    style={{ 
                      ...sideStyles.subItem, 
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', 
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
            <div style={contentStyles.panelCard}>
              <h2>Welcome to Reviewer Dashboard</h2>
              <p>As a reviewer, you can review evaluation submissions from participants in studies you've been invited to.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20, marginTop: 20 }}>
                <div style={{ padding: 20, background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)', borderRadius: 12, border: '1px solid #f59e0b' }}>
                    <div style={{ fontSize: 28, fontWeight: 'bold', color: '#92400e' }}>{invitations.length}</div>
                    <div style={{ color: '#b45309', fontWeight: 500 }}>Pending Invitations</div>
                </div>
                <div style={{ padding: 20, background: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)', borderRadius: 12, border: '1px solid #3b82f6' }}>
                    <div style={{ fontSize: 28, fontWeight: 'bold', color: '#1e40af' }}>{studies.length}</div>
                    <div style={{ color: '#1d4ed8', fontWeight: 500 }}>Active Studies</div>
                </div>
                <div style={{ padding: 20, background: 'linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%)', borderRadius: 12, border: '1px solid #10b981' }}>
                    <div style={{ fontSize: 28, fontWeight: 'bold', color: '#065f46' }}>{reviews.filter(r => r.status === 'completed').length}</div>
                    <div style={{ color: '#047857', fontWeight: 500 }}>Completed Reviews</div>
                </div>
                <div style={{ padding: 20, background: 'linear-gradient(135deg, #fce7f3 0%, #fbcfe8 100%)', borderRadius: 12, border: '1px solid #ec4899' }}>
                    <div style={{ fontSize: 28, fontWeight: 'bold', color: '#9d174d' }}>{reviews.filter(r => r.status === 'pending' || r.status === 'in_progress').length}</div>
                    <div style={{ color: '#be185d', fontWeight: 500 }}>Pending Reviews</div>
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
                              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', 
                              color: 'white', 
                              border: 'none', 
                              borderRadius: 8, 
                              cursor: 'pointer',
                              fontWeight: 500,
                              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
                            }}
                          >
                            ✓ Accept
                          </button>
                          <button 
                            onClick={() => declineInvitation(inv.id)}
                            style={{ 
                              padding: '10px 20px', 
                              background: 'var(--panel-bg)', 
                              color: '#ef4444', 
                              border: '1px solid #ef4444', 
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

          {/* My Studies Panel */}
          {selectedPanel === 'studies' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>My Studies</h2>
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
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#f59e0b'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(245, 158, 11, 0.2)'; }}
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
                          background: study.status === 'active' ? '#d1fae5' : '#e5e7eb',
                          color: study.status === 'active' ? '#065f46' : '#6b7280',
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

          {/* Study Detail Panel */}
          {selectedPanel === 'study-detail' && selectedStudy && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <div>
                  <button 
                    onClick={() => setSelectedPanel('studies')} 
                    style={{ background: 'none', border: 'none', color: 'var(--link)', cursor: 'pointer', marginBottom: 8, fontSize: 14 }}
                  >
                    ← Back to Studies
                  </button>
                  <h2 style={{ margin: 0 }}>{selectedStudy.title}</h2>
                </div>
                <button onClick={() => fetchStudyEvaluations(selectedStudy.id)} style={contentStyles.secondaryBtn}>Refresh</button>
              </div>

              <div style={{ background: 'var(--bg)', padding: 16, borderRadius: 8, marginBottom: 20 }}>
                <p style={{ margin: '0 0 8px 0' }}>{selectedStudy.description}</p>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  <span>Researcher: <strong>{selectedStudy.researcher_name || selectedStudy.researcher_email}</strong></span>
                  <span style={{ marginLeft: 20 }}>Status: <strong>{selectedStudy.status}</strong></span>
                </div>
              </div>

              <h3>Completed Evaluations (Anonymized)</h3>
              <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 16 }}>
                Review completed evaluations. Participant identities are hidden for blind review.
              </p>

              {loading ? (
                <div>Loading evaluations...</div>
              ) : studyEvaluations.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                  <span style={{ fontSize: 48 }}>📋</span>
                  <p>No completed evaluations yet</p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: 12 }}>Participant</th>
                        <th style={{ padding: 12 }}>Task</th>
                        <th style={{ padding: 12 }}>Completed</th>
                        <th style={{ padding: 12 }}>Time Spent</th>
                        <th style={{ padding: 12 }}>Review Status</th>
                        <th style={{ padding: 12 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studyEvaluations.map(ev => (
                        <tr key={ev.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: 12 }}>
                            <span style={{ 
                              background: 'linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%)', 
                              padding: '4px 10px', 
                              borderRadius: 6,
                              fontSize: 13 
                            }}>
                              🎭 {ev.participant_label}
                            </span>
                          </td>
                          <td style={{ padding: 12 }}>{ev.task_title}</td>
                          <td style={{ padding: 12 }}>
                            {ev.completed_at ? new Date(ev.completed_at).toLocaleDateString() : '-'}
                          </td>
                          <td style={{ padding: 12 }}>
                            {ev.time_spent_seconds ? `${Math.round(ev.time_spent_seconds / 60)} min` : '-'}
                          </td>
                          <td style={{ padding: 12 }}>
                            {ev.my_review_status ? (
                              <span style={{ 
                                padding: '4px 10px', 
                                borderRadius: 20, 
                                background: ev.my_review_status === 'completed' ? '#d1fae5' : '#fef3c7',
                                color: ev.my_review_status === 'completed' ? '#065f46' : '#92400e',
                                fontSize: 12,
                                fontWeight: 500
                              }}>
                                {ev.my_review_status}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--muted)', fontSize: 13 }}>Not reviewed</span>
                            )}
                          </td>
                          <td style={{ padding: 12 }}>
                            <button 
                              style={{ 
                                padding: '6px 12px', 
                                background: ev.my_review_id ? 'var(--bg)' : 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', 
                                color: ev.my_review_id ? 'var(--text)' : 'white', 
                                border: ev.my_review_id ? '1px solid var(--border)' : 'none',
                                borderRadius: 6, 
                                cursor: 'pointer',
                                fontSize: 13
                              }}
                            >
                              {ev.my_review_id ? 'View Review' : 'Start Review'}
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

          {selectedPanel === 'reviews' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>My Reviews</h2>
                <button onClick={fetchReviews} style={contentStyles.secondaryBtn}>Refresh</button>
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
                      <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: 12 }}>ID</th>
                        <th style={{ padding: 12 }}>Study</th>
                        <th style={{ padding: 12 }}>Task</th>
                        <th style={{ padding: 12 }}>Participant</th>
                        <th style={{ padding: 12 }}>Status</th>
                        <th style={{ padding: 12 }}>Quality</th>
                        <th style={{ padding: 12 }}>Consistency</th>
                        <th style={{ padding: 12 }}>Completeness</th>
                        <th style={{ padding: 12 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviews.map(r => (
                        <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: 12 }}>{r.id}</td>
                          <td style={{ padding: 12 }}>{r.evaluation.study_title}</td>
                          <td style={{ padding: 12 }}>{r.evaluation.title}</td>
                          <td style={{ padding: 12 }}>{r.evaluation.participant_name}</td>
                          <td style={{ padding: 12 }}>
                            <span 
                                style={{ 
                                    padding: '4px 8px', 
                                    borderRadius: 12, 
                                    background: getStatusColor(r.status),
                                    color: 'white',
                                    fontSize: 12
                                }}
                            >
                                {r.status}
                            </span>
                          </td>
                          <td style={{ padding: 12 }}>
                            {r.status === 'completed' ? r.quality_score : (
                              <input 
                                type="number" 
                                min="0" 
                                max="10" 
                                step="0.1"
                                placeholder="0-10"
                                style={{ width: 60, padding: 4, borderRadius: 4 }}
                                onChange={(e) => {
                                  const value = parseFloat(e.target.value)
                                  if (!isNaN(value)) {
                                    handleReviewUpdate(r.id, { quality_score: value })
                                  }
                                }}
                              />
                            )}
                          </td>
                          <td style={{ padding: 12 }}>
                            {r.status === 'completed' ? r.consistency_score : (
                              <input 
                                type="number" 
                                min="0" 
                                max="10" 
                                step="0.1"
                                placeholder="0-10"
                                style={{ width: 60, padding: 4, borderRadius: 4 }}
                                onChange={(e) => {
                                  const value = parseFloat(e.target.value)
                                  if (!isNaN(value)) {
                                    handleReviewUpdate(r.id, { consistency_score: value })
                                  }
                                }}
                              />
                            )}
                          </td>
                          <td style={{ padding: 12 }}>
                            {r.status === 'completed' ? r.completeness_score : (
                              <input 
                                type="number" 
                                min="0" 
                                max="10" 
                                step="0.1"
                                placeholder="0-10"
                                style={{ width: 60, padding: 4, borderRadius: 4 }}
                                onChange={(e) => {
                                  const value = parseFloat(e.target.value)
                                  if (!isNaN(value)) {
                                    handleReviewUpdate(r.id, { completeness_score: value })
                                  }
                                }}
                              />
                            )}
                          </td>
                          <td style={{ padding: 12 }}>
                            {r.status === 'pending' && (
                              <button 
                                onClick={() => handleReviewUpdate(r.id, { status: 'in_progress' })}
                                style={{ ...contentStyles.secondaryBtn, marginRight: 8 }}
                              >
                                Start Review
                              </button>
                            )}
                            {r.status === 'in_progress' && (
                              <button 
                                onClick={() => handleReviewUpdate(r.id, { status: 'completed' })}
                                style={{ ...contentStyles.secondaryBtn, background: '#10b981', color: 'white' }}
                              >
                                Complete
                              </button>
                            )}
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
