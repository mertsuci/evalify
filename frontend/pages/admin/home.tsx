import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../../contexts/AuthContext'
import { useNotification } from '../../contexts/NotificationContext'
import { useTheme } from '../../contexts/ThemeContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import { io, Socket } from 'socket.io-client'
import { saveAs } from 'file-saver'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type PanelType = 'dashboard' | 'users' | 'audit' | 'profile' | 'account';

export default function AdminHome() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { addNotification } = useNotification()
  const { theme, toggleTheme } = useTheme()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('dashboard')
  const [users, setUsers] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ account: false })
  
  // Dashboard state
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [socket, setSocket] = useState<Socket | null>(null)
  const [studiesFilter, setStudiesFilter] = useState<string>('')
  const [notificationsFilter, setNotificationsFilter] = useState<string>('')
  
  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<any[]>([])
  const [auditFilter, setAuditFilter] = useState<string>('')
  
  // Refs for click outside
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Check if user is admin
    if (user && user.role !== 'admin') {
      router.push('/')
    }
  }, [user, router])

  // Initialize SocketIO connection
  useEffect(() => {
    if (user && user.role === 'admin') {
      const token = localStorage.getItem('userId')
      const newSocket = io(API, {
        auth: { token }
      })

      newSocket.on('connect', () => {
        console.log('Connected to server')
        newSocket.emit('join_admin_dashboard', { token })
      })

      newSocket.on('dashboard_update', () => {
        fetchDashboardData()
      })

      setSocket(newSocket)

      return () => {
        newSocket.emit('leave_admin_dashboard')
        newSocket.disconnect()
      }
    }
  }, [user])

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

  const fetchDashboardData = async () => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/dashboard/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setDashboardData(data)
      } else {
        addNotification('Failed to fetch dashboard data', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching dashboard data', 'error')
    }
  }

  const toggleSection = (section: string) => {
    setExpanded(prev => ({ ...prev, [section]: !prev[section] }))
  }

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/users/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setUsers(data.users.filter(u => u.email !== user.email))
      } else {
        addNotification('Failed to fetch users', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching users', 'error')
    } finally {
      setLoading(false)
    }
  }

  const fetchAuditLogs = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/study-audit/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setAuditLogs(data.audit_logs)
      } else {
        addNotification('Failed to fetch audit logs', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error fetching audit logs', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (selectedPanel === 'users') {
      fetchUsers()
    } else if (selectedPanel === 'dashboard') {
      fetchDashboardData()
    } else if (selectedPanel === 'audit') {
      fetchAuditLogs()
    }
  }, [selectedPanel])

  const handleDeleteUser = async (userId: number) => {
    if (!confirm('Are you sure you want to delete this user?')) return
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/users/${userId}/`, {
        method: 'DELETE',
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        addNotification('User deleted', 'success')
        fetchUsers()
      } else {
        addNotification('Failed to delete user', 'error')
      }
    } catch (e) {
      addNotification('Error deleting user', 'error')
    }
  }

  const handleUpdateUser = async (userId: number, updates: any) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/users/${userId}/`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify(updates)
      })
      if (res.ok) {
        addNotification('User updated', 'success')
        fetchUsers()
      } else {
        addNotification('Failed to update user', 'error')
      }
    } catch (e) {
      addNotification('Error updating user', 'error')
    }
  }

  const exportStudies = async (format: 'csv' | 'json') => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/export/studies/?format=${format}`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        if (format === 'json') {
          const data = await res.json()
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
          saveAs(blob, 'studies_export.json')
        } else {
          const blob = await res.blob()
          saveAs(blob, 'studies_export.csv')
        }
        addNotification('Export completed successfully', 'success')
      } else {
        addNotification('Failed to export studies', 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification('Error exporting studies', 'error')
    }
  }

  const isActive = (panel: PanelType) => selectedPanel === panel

  const subItemStyle = (panel: PanelType) => ({
    ...sideStyles.subItem,
    ...(isActive(panel) ? { background: 'var(--accent)', color: 'white' } : {}),
  })

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Admin Dashboard</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/admin/home')}> 
            <Image src={logo} alt="Evalify" width={90} height={45} />
            <span style={{ marginLeft: 12, fontWeight: 'bold', fontSize: 18 }}>Admin Dashboard</span>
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
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
          <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 12 }}>Menu</div>
            
            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('dashboard') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('dashboard')}
            >
              <span>Dashboard</span>
            </div>

            <div style={{ height: 8 }} />

            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('users') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('users')}
            >
              <span>User Management</span>
            </div>

            <div style={{ height: 8 }} />

            <div
              style={{
                ...sideStyles.sectionTitle,
                ...(isActive('audit') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('audit')}
            >
              <span>Study Audit Logs</span>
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
                  <button onClick={() => { clearUser(); router.push('/?logged_out=1') }} style={{ ...sideStyles.subItem, background: 'var(--danger)', color: 'white', border: '1px solid var(--danger-border)' }}>Logout</button>
                </div>
              )}
            </div>
          </nav>
        </aside>

        <div style={mainStyles.content}>
          {selectedPanel === 'users' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>User Management</h2>
                <button onClick={fetchUsers} style={contentStyles.secondaryBtn}>Refresh</button>
              </div>

              {loading ? (
                <div>Loading...</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: 12 }}>ID</th>
                        <th style={{ padding: 12 }}>Email</th>
                        <th style={{ padding: 12 }}>Name</th>
                        <th style={{ padding: 12 }}>Role</th>
                        <th style={{ padding: 12 }}>Status</th>
                        <th style={{ padding: 12 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map(u => (
                        <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: 12 }}>{u.id}</td>
                          <td style={{ padding: 12 }}>{u.email}</td>
                          <td style={{ padding: 12 }}>{u.first_name} {u.last_name}</td>
                          <td style={{ padding: 12 }}>
                            <select 
                                value={u.role} 
                                onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                                style={{ padding: 4, borderRadius: 4 }}
                            >
                                <option value="admin">Admin</option>
                                <option value="researcher">Researcher</option>
                                <option value="participant">Participant</option>
                                <option value="reviewer">Reviewer</option>
                            </select>
                          </td>
                          <td style={{ padding: 12 }}>
                            <span 
                                style={{ 
                                    cursor: 'pointer',
                                    padding: '4px 8px', 
                                    borderRadius: 12, 
                                    background: u.is_active ? 'var(--success-bg)' : 'var(--danger-bg)',
                                    color: u.is_active ? 'var(--success-text)' : 'var(--danger-text)',
                                    fontSize: 12
                                }}
                                onClick={() => handleUpdateUser(u.id, { is_active: !u.is_active })}
                            >
                                {u.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td style={{ padding: 12 }}>
                            <button 
                                onClick={() => handleDeleteUser(u.id)}
                                style={{ ...contentStyles.secondaryBtn, color: 'var(--danger)', borderColor: 'var(--danger)' }}
                            >
                                Delete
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

          {selectedPanel === 'audit' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>Study Audit Logs</h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={fetchAuditLogs} style={contentStyles.secondaryBtn}>Refresh</button>
                  <select 
                    value={auditFilter} 
                    onChange={(e) => setAuditFilter(e.target.value)}
                    style={{ padding: '4px 8px', borderRadius: 4, border: '1px solid var(--border)' }}
                  >
                    <option value="">All Actions</option>
                    <option value="created">Created</option>
                    <option value="updated">Updated</option>
                    <option value="status_changed">Status Changed</option>
                  </select>
                </div>
              </div>

              {loading ? (
                <div>Loading audit logs...</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: 12 }}>Timestamp</th>
                        <th style={{ padding: 12 }}>Study</th>
                        <th style={{ padding: 12 }}>User</th>
                        <th style={{ padding: 12 }}>Action</th>
                        <th style={{ padding: 12 }}>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs
                        .filter((log: any) => !auditFilter || log.action === auditFilter)
                        .map((log: any) => (
                        <tr key={log.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: 12 }}>{new Date(log.created_at).toLocaleString()}</td>
                          <td style={{ padding: 12 }}>{log.study_title}</td>
                          <td style={{ padding: 12 }}>{log.user_email}</td>
                          <td style={{ padding: 12 }}>
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: 12,
                              fontSize: 12,
                              background: log.action === 'created' ? 'var(--success-bg)' : log.action === 'updated' ? 'var(--info-bg)' : 'var(--hover-bg)',
                              color: log.action === 'created' ? 'var(--success-text)' : log.action === 'updated' ? 'var(--info-text)' : 'var(--text)'
                            }}>
                              {log.action}
                            </span>
                          </td>
                          <td style={{ padding: 12 }}>
                            {log.new_values && (
                              <details>
                                <summary style={{ cursor: 'pointer', fontSize: 12 }}>View Changes</summary>
                                <pre style={{ fontSize: 11, marginTop: 4, whiteSpace: 'pre-wrap' }}>
                                  {JSON.stringify(log.new_values, null, 2)}
                                </pre>
                              </details>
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

          {selectedPanel === 'dashboard' && (
            <div style={contentStyles.panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
                <div>
                  <h2 style={{ margin: 0 }}>System Dashboard</h2>
                  <p style={{ color: 'var(--muted)', margin: '4px 0 0 0' }}>Monitor studies, participants, and system notifications</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={fetchDashboardData} style={contentStyles.secondaryBtn}>Refresh</button>
                  <button onClick={() => exportStudies('csv')} style={contentStyles.secondaryBtn}>Export CSV</button>
                  <button onClick={() => exportStudies('json')} style={contentStyles.secondaryBtn}>Export JSON</button>
                </div>
              </div>

              {!dashboardData ? (
                <div>Loading dashboard...</div>
              ) : (
                <>
                  {/* Metrics Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20, marginBottom: 30 }}>
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                        <div style={{ fontSize: 24, fontWeight: 'bold' }}>{dashboardData.metrics.total_users}</div>
                        <div style={{ color: 'var(--muted)' }}>Total Users</div>
                    </div>
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                        <div style={{ fontSize: 24, fontWeight: 'bold' }}>{dashboardData.metrics.active_users}</div>
                        <div style={{ color: 'var(--muted)' }}>Active Users</div>
                    </div>
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                        <div style={{ fontSize: 24, fontWeight: 'bold' }}>{dashboardData.metrics.total_studies}</div>
                        <div style={{ color: 'var(--muted)' }}>Total Studies</div>
                    </div>
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                        <div style={{ fontSize: 24, fontWeight: 'bold' }}>{dashboardData.metrics.ongoing_studies}</div>
                        <div style={{ color: 'var(--muted)' }}>Ongoing Studies</div>
                    </div>
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                        <div style={{ fontSize: 24, fontWeight: 'bold' }}>{dashboardData.metrics.total_participants}</div>
                        <div style={{ color: 'var(--muted)' }}>Total Participants</div>
                    </div>
                    <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                        <div style={{ fontSize: 24, fontWeight: 'bold' }}>{dashboardData.metrics.completed_evaluations}</div>
                        <div style={{ color: 'var(--muted)' }}>Completed Evaluations</div>
                    </div>
                  </div>

                  {/* Studies Overview */}
                  <div style={{ marginBottom: 30 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <h3 style={{ margin: 0 }}>Recent Studies</h3>
                      <select 
                        value={studiesFilter} 
                        onChange={(e) => setStudiesFilter(e.target.value)}
                        style={{ padding: '4px 8px', borderRadius: 4, border: '1px solid var(--border)' }}
                      >
                        <option value="">All Status</option>
                        <option value="active">Active</option>
                        <option value="draft">Draft</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                            <th style={{ padding: 12 }}>Title</th>
                            <th style={{ padding: 12 }}>Status</th>
                            <th style={{ padding: 12 }}>Creator</th>
                            <th style={{ padding: 12 }}>Start Date</th>
                            <th style={{ padding: 12 }}>End Date</th>
                            <th style={{ padding: 12 }}>Min/Max Participants</th>
                            <th style={{ padding: 12 }}>Enrolled</th>
                            <th style={{ padding: 12 }}>Completed</th>
                            <th style={{ padding: 12 }}>Completion Rate</th>
                            <th style={{ padding: 12 }}>Created</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dashboardData.studies
                            .filter((s: any) => !studiesFilter || s.status === studiesFilter)
                            .map((study: any) => (
                            <tr key={study.id} style={{ borderBottom: '1px solid var(--border)' }}>
                              <td style={{ padding: 12 }}>{study.title}</td>
                              <td style={{ padding: 12 }}>
                                <span style={{
                                  padding: '2px 8px',
                                  borderRadius: 12,
                                  fontSize: 12,
                                  background: study.status === 'active' ? 'var(--success-bg)' : study.status === 'completed' ? 'var(--info-bg)' : 'var(--hover-bg)',
                                  color: study.status === 'active' ? 'var(--success-text)' : study.status === 'completed' ? 'var(--info-text)' : 'var(--text)'
                                }}>
                                  {study.status}
                                </span>
                              </td>
                              <td style={{ padding: 12 }}>{study.creator_email}</td>
                              <td style={{ padding: 12 }}>{study.start_date ? new Date(study.start_date).toLocaleDateString() : '-'}</td>
                              <td style={{ padding: 12 }}>{study.end_date ? new Date(study.end_date).toLocaleDateString() : '-'}</td>
                              <td style={{ padding: 12 }}>{study.min_participants || 0}/{study.max_participants || '∞'}</td>
                              <td style={{ padding: 12 }}>{study.enrolled_participants}</td>
                              <td style={{ padding: 12 }}>{study.completed_participants}</td>
                              <td style={{ padding: 12 }}>{study.completion_rate}%</td>
                              <td style={{ padding: 12 }}>{new Date(study.created_at).toLocaleDateString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Notifications */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <h3 style={{ margin: 0 }}>Recent Notifications</h3>
                      <select 
                        value={notificationsFilter} 
                        onChange={(e) => setNotificationsFilter(e.target.value)}
                        style={{ padding: '4px 8px', borderRadius: 4, border: '1px solid var(--border)' }}
                      >
                        <option value="">All Types</option>
                        <option value="system_error">System Error</option>
                        <option value="study_deadline">Study Deadline</option>
                        <option value="admin_alert">Admin Alert</option>
                      </select>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {dashboardData.recent_notifications
                        .filter((n: any) => !notificationsFilter || n.type === notificationsFilter)
                        .map((notification: any) => (
                        <div key={notification.id} style={{
                          padding: 16,
                          background: 'var(--bg)',
                          borderRadius: 8,
                          border: '1px solid var(--border)'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                            <div style={{ fontWeight: 'bold' }}>{notification.title}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              {new Date(notification.created_at).toLocaleString()}
                            </div>
                          </div>
                          <div style={{ color: 'var(--muted)' }}>{notification.message}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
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
