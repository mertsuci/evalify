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

type PanelType = 'welcome' | 'reviews' | 'profile' | 'account';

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

export default function ReviewerHome() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { addNotification } = useNotification()
  const { theme, toggleTheme } = useTheme()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('welcome')
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ account: false })
  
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

  useEffect(() => {
    if (selectedPanel === 'reviews') {
      fetchReviews()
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
                ...(isActive('reviews') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('reviews')}
            >
              <span>Review Management</span>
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
              <h2>Welcome to Reviewer Dashboard</h2>
              <p>As a reviewer, you can manage and review evaluation submissions from participants.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20, marginTop: 20 }}>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{reviews.filter(r => r.status === 'pending').length}</div>
                    <div style={{ color: 'var(--muted)' }}>Pending Reviews</div>
                </div>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{reviews.filter(r => r.status === 'completed').length}</div>
                    <div style={{ color: 'var(--muted)' }}>Completed Reviews</div>
                </div>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{reviews.length}</div>
                    <div style={{ color: 'var(--muted)' }}>Total Reviews</div>
                </div>
              </div>
            </div>
          )}

          {selectedPanel === 'reviews' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>Review Management</h2>
                <button onClick={fetchReviews} style={contentStyles.secondaryBtn}>Refresh</button>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: 12 }}>ID</th>
                        <th style={{ padding: 12 }}>Study</th>
                        <th style={{ padding: 12 }}>Evaluation</th>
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
