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

type PanelType = 'users' | 'system' | 'profile' | 'account';

export default function AdminHome() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { addNotification } = useNotification()
  const { theme, toggleTheme } = useTheme()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('users')
  const [users, setUsers] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ account: false })
  
  // Refs for click outside
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Check if user is admin
    if (user && user.role !== 'admin') {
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

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/users/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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

  useEffect(() => {
    if (selectedPanel === 'users') {
      fetchUsers()
    }
  }, [selectedPanel])

  const handleDeleteUser = async (userId: number) => {
    if (!confirm('Are you sure you want to delete this user?')) return
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/admin/users/${userId}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

  const isActive = (panel: PanelType) => selectedPanel === panel

  const subItemStyle = (panel: PanelType) => ({
    ...sideStyles.subItem,
    ...(isActive(panel) ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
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
                ...(isActive('system') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
              }}
              onClick={() => setSelectedPanel('system')}
            >
              <span>System Status</span>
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
                                    background: u.is_active ? '#d1fae5' : '#fee2e2',
                                    color: u.is_active ? '#065f46' : '#991b1b',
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
                                style={{ ...contentStyles.secondaryBtn, color: '#ef4444', borderColor: '#ef4444' }}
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

          {selectedPanel === 'system' && (
            <div style={contentStyles.panelCard}>
              <h2>System Status</h2>
              <p>System is running normally.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20, marginTop: 20 }}>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>{users.length}</div>
                    <div style={{ color: 'var(--muted)' }}>Total Users</div>
                </div>
                <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 8 }}>
                    <div style={{ fontSize: 24, fontWeight: 'bold' }}>Active</div>
                    <div style={{ color: 'var(--muted)' }}>Database Status</div>
                </div>
              </div>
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
