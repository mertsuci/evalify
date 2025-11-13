type PanelType = 'welcome' | 'projects' | 'create' | 'manage' | 'profile' | 'account' | 'configure' | 'study' | 'createQuiz' | 'quizBuilder';
import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { useAuth } from '../../contexts/AuthContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import CreateStudyPanel from '../../components/CreateStudyPanel'
import { useArtifacts } from '../../contexts/ArtifactsContext'
import StudyPanel from '../../components/StudyPanel'
import { useStudies } from '../../contexts/StudiesContext'
import { saveAs } from 'file-saver';
import CreateQuizPanel from '../../components/CreateQuizPanel'
import QuizBuilderPanel from '../../components/QuizBuilderPanel'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'


export default function ResearcherHome() {
  const { artifacts, refreshArtifacts } = useArtifacts();
  // State to hold artifacts for all projects
  const [projectArtifacts, setProjectArtifacts] = useState<any[]>([])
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
  }, []);
  const router = useRouter()
  const { user } = useAuth()
  const { studies, setStudies, setArtifactsForStudy } = useStudies()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>('welcome')
  const [openedStudy, setOpenedStudy] = useState<any | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [projects, setProjects] = useState<Array<any>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manageSearch, setManageSearch] = useState<string>('')
  const [manageTypeFilter, setManageTypeFilter] = useState<string>('')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  // Quiz states
  const [currentQuiz, setCurrentQuiz] = useState<{ title: string; description: string } | null>(null)
  const [quizQuestions, setQuizQuestions] = useState<any[]>([])
  // create state moved into CreateStudyPanel component

  // Load theme from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('theme') as 'light' | 'dark' | null
      if (saved) {
        setTheme(saved)
        document.documentElement.setAttribute('data-theme', saved)
      }
    } catch {}
  }, [])

  // Toggle theme
  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light'
    setTheme(newTheme)
    document.documentElement.setAttribute('data-theme', newTheme)
    try {
      localStorage.setItem('theme', newTheme)
    } catch {}
  }

  useEffect(() => {
    // Run once on mount: prefer context-provided studies (if set by login), otherwise fetch projects.
    let mounted = true
    const fetchProjects = async () => {
      setLoading(true)
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/projects/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) throw new Error(`Failed to load projects (${res.status})`)
        let data = await res.json()
        if (!mounted) return
        // Artifactler varsa her projede dizi olarak ekle
        data = Array.isArray(data) ? data.map(p => ({ ...p, artifacts: Array.isArray(p.artifacts) ? p.artifacts : (p.artifacts ? [p.artifacts] : []) })) : data
        setProjects(data)
        // Seed context if empty
        setStudies(prev => (prev && prev.length > 0) ? prev : data)
      } catch (e: any) {
        if (!mounted) return
        setError(e.message || 'Failed to load projects')
      } finally {
        if (!mounted) return
        setLoading(false)
      }
    }

    if (studies && studies.length > 0) {
      setProjects(studies as any)
    } else {
      fetchProjects()
    }

    return () => { mounted = false }
    // run only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // sidebar accordion state: which section keys are expanded
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ studies: true, account: false, welcome: false })

  const toggleSection = (key: string) => setExpanded(s => ({ ...s, [key]: !s[key] }))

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

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
};

const clearAuth = () => {
  try { localStorage.removeItem('authToken') } catch {}
  try { localStorage.removeItem('refreshToken') } catch {}
  try { localStorage.removeItem('userEmail') } catch {}
};

  // Helpers for sidebar active styling
  const isActive = (panel: typeof selectedPanel) => selectedPanel === panel
  const subItemStyle = (panel: typeof selectedPanel): React.CSSProperties => ({
    ...sideStyles.subItem,
    ...(isActive(panel) ? { background: 'var(--accent)', color: 'var(--contrast-text)', borderColor: 'var(--accent)' } : { color: 'var(--contrast-text)'}),
  })

  // avoid TypeScript narrowing inside JSX blocks
  const isCreate = selectedPanel === 'create'

  // file handlers moved into CreateStudyPanel

  const loadArtifactsForStudy = async (studyId: number) => {
    const token = getAuthToken()
    try {
        // Get the list of artifacts for the study (without downloading)
        const res = await fetch(`${API}/api/projects/${studyId}/artifacts/`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) {
            throw new Error(`Failed to get artifacts (${res.status})`)
        }

        const data = await res.json()

        // Update UI to show artifacts (without downloading)
        setArtifactsForStudy(studyId, data.artifacts)

    } catch (err) {
        console.error('Failed to load artifacts:', err)
        // Show error to user
        alert('Failed to load artifacts. Please try again.')
    }
}
  // Load artifacts for a study when opened
  // Study deletion function
  const handleDeleteStudy = async (studyId: number) => {
    if (!confirm('Are you sure you want to delete this study?')) return;
    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/projects/${studyId}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Deletion failed!');
      // Remove study from all related states
      setProjects(prev => prev.filter(p => p.id !== studyId));
      setStudies(prev => prev.filter((p: any) => p.id !== studyId));
      setProjectArtifacts(prev => prev.filter((p: any) => p.id !== studyId));

      // If currently viewing the deleted study, close it and return to Manage panel
      setOpenedStudy(curr => {
        if (curr && curr.id === studyId) {
          setSelectedPanel('manage')
          return null
        }
        return curr
      })
      alert('Study deleted.');
    } catch (err: any) {
      alert('Deletion failed: ' + (err.message || err));
    }
  };

  // Study panel functions
  const handleInviteParticipant = async () => {
    try {
      if (!openedStudy) {
        alert('Please open a study first.');
        return;
      }
      const email = (window.prompt('Enter participant email:') || '').trim().toLowerCase();
      if (!email) return; // cancelled or empty
      // Basic validation
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert('Please enter a valid email address.');
        return;
      }

      const token = getAuthToken();
      const res = await fetch(`${API}/api/projects/${openedStudy.id}/invite/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({} as any));
        throw new Error(d.detail || `Invite failed (${res.status})`);
      }
      const data = await res.json();

      // Optimistically update opened study participants in UI (if present)
      setOpenedStudy((curr) => {
        if (!curr) return curr;
        const next = {
          ...curr,
          participants: [
            ...(Array.isArray(curr.participants) ? curr.participants : []),
            { id: data.user_id ?? data.participant_user_id ?? email, email },
          ],
        } as any;
        return next;
      });

      alert('Invitation sent.');
    } catch (e: any) {
      alert(e.message || 'Invite failed');
    }
  };

  const handleDeleteArtifact = async (artifactId: number | string) => {
    if (!confirm('Are you sure you want to delete this artifact?')) return;
    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/artifacts/${artifactId}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Deletion failed!');
      
      // Remove artifact from state
      if (openedStudy) {
        const updatedStudy = {
          ...openedStudy,
          artifacts: openedStudy.artifacts.filter((a: any) => a.id !== artifactId)
        };
        setOpenedStudy(updatedStudy);
        
        // Update projectArtifacts as well
        setProjectArtifacts(prev => prev.map(p => 
          p.id === openedStudy.id ? updatedStudy : p
        ));
      }
      
      alert('Artifact deleted.');
    } catch (err: any) {
      alert('Deletion failed: ' + (err.message || err));
    }
  };

  const handlePreviewArtifact = async (artifact: any) => {
    // Open artifact in new tab for preview
    if (artifact.url) {
      window.open(artifact.url, '_blank', 'noopener,noreferrer');
    } else {
      // If no direct URL, try to get it from API
      try {
        const token = getAuthToken();
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          if (data.url) {
            window.open(data.url, '_blank', 'noopener,noreferrer');
          } else {
            alert('Preview not available for this artifact type');
          }
        } else {
          alert('Failed to load artifact preview');
        }
      } catch (err) {
        alert('Error loading preview: ' + (err.message || err));
      }
    }
  };

  const handleDownloadArtifact = async (artifact: any) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/download/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (!res.ok) throw new Error('Download failed');
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = artifact.filename || artifact.title || `artifact_${artifact.id}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      alert('Download failed: ' + (err.message || err));
    }
  };

  // Quiz handlers
  const handleCreateQuiz = () => {
    if (!openedStudy) {
      alert('Please open a study first.');
      return;
    }
    setSelectedPanel('createQuiz');
  };

  const handleQuizCreated = (quizData: { title: string; description: string }) => {
    setCurrentQuiz(quizData);
    setQuizQuestions([]);
    setSelectedPanel('quizBuilder');
  };

  const handleQuizCreatedWithAI = async (quizData: { title: string; description: string }) => {
    try {
      // Set quiz data
      setCurrentQuiz(quizData);
      
      // Generate AI questions
      const aiQuestions = await generateAIQuestions(quizData);
      setQuizQuestions(aiQuestions);
      
      // Navigate to quiz builder with pre-filled questions
      setSelectedPanel('quizBuilder');
    } catch (err: any) {
      alert('Failed to generate AI quiz: ' + (err.message || err));
    }
  };

  const generateAIQuestions = async (quizData: { title: string; description: string }) => {
    // Simulate AI generation with sample questions
    // In production, this would call your AI API
    
    const sampleQuestions = [
      {
        id: `q-${Date.now()}-1`,
        type: 'multiple-choice' as const,
        question: `What is the main focus of "${quizData.title}"?`,
        options: [
          quizData.description.split(' ')[0] || 'Option A',
          'Understanding core concepts',
          'Practical application',
          'All of the above'
        ],
        correctAnswer: 3
      },
      {
        id: `q-${Date.now()}-2`,
        type: 'true-false' as const,
        question: `The topic "${quizData.title}" requires practical understanding.`,
        correctAnswer: 'true'
      },
      {
        id: `q-${Date.now()}-3`,
        type: 'open-ended' as const,
        question: `Explain your understanding of ${quizData.title} based on the following: ${quizData.description}`,
      },
      {
        id: `q-${Date.now()}-4`,
        type: 'multiple-choice' as const,
        question: `Which approach best describes the methodology in "${quizData.title}"?`,
        options: [
          'Theoretical framework',
          'Empirical analysis',
          'Mixed methods',
          'Case study approach'
        ],
        correctAnswer: 2
      }
    ];

    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    return sampleQuestions;
  };

  const handleSaveQuiz = async (questions: any[]) => {
    try {
      if (!openedStudy || !currentQuiz) {
        alert('Invalid quiz data');
        return;
      }

      const token = getAuthToken();
      const quizPayload = {
        study_id: openedStudy.id,
        title: currentQuiz.title,
        description: currentQuiz.description,
        questions: questions
      };

      // TODO: Implement API call to save quiz
      console.log('Quiz to be saved:', quizPayload);
      
      // For now, just show success and go back to study
      alert('Quiz created successfully!');
      setCurrentQuiz(null);
      setQuizQuestions([]);
      setSelectedPanel('study');
    } catch (err: any) {
      alert('Failed to save quiz: ' + (err.message || err));
    }
  };

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Researcher Home</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/researcher/home')}> 
            <Image src={logo} alt="Evalify" width={90} height={45} />
          <div style={{ marginLeft: 12 }}>
          </div>
        </div>

        <div style={headerStyles.center}>
          <input placeholder="Search or jump to..." style={headerStyles.search} />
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
          <div style={{ position: 'relative' }} ref={notifRef}>
            <button
              style={headerStyles.iconBtn}
              onClick={(e) => { e.stopPropagation(); setShowNotifications(s => !s) }}
              aria-label="Notifications"
            >🔔</button>
            {showNotifications && (
              <div style={notificationStyles.panel} role="dialog" aria-label="Notifications">
                <div style={notificationStyles.header}>Notifications</div>
                <div style={notificationStyles.body}><div style={{ color: 'var(--muted)' }}>No notifications yet.</div></div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
          <nav style={sideStyles.navCard}>
            <div style={{ fontWeight: 700, marginBottom: 12 }}>Menu</div>

            {/* Welcome & Statistics as a top-level clickable section */}
            <div>
              <div
                style={{
                  ...sideStyles.sectionTitle,
                  ...(isActive('welcome') ? { background: 'var(--accent)', color: 'var(--panel-bg)' } : {}),
                }}
                onClick={() => { toggleSection('welcome'); setSelectedPanel('welcome') }}
              >
                <span>Welcome & Statistics</span>
                <span>{expanded['welcome'] ? '▾' : '▸'}</span>
              </div>
            </div>

            <div style={{ height: 12 }} />

            {/* Studies accordion */}
            <div>
              <div style={sideStyles.sectionTitle} onClick={() => toggleSection('studies')}>
                <span>Studies</span>
                <span>{expanded['studies'] ? '▾' : '▸'}</span>
              </div>
              {expanded['studies'] && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button onClick={() => setSelectedPanel('create')} style={subItemStyle('create')}>Create Study</button>
                  <button onClick={() => setSelectedPanel('manage')} style={subItemStyle('manage')}>Manage Study</button>
                  <button onClick={() => setSelectedPanel('configure')} style={subItemStyle('configure')}>Configure Artifact Evaluation Tasks</button>
                </div>
              )}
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
                  <button onClick={() => { clearAuth(); router.push('/?logged_out=1') }} style={{ ...sideStyles.subItem, background: 'var(--danger)', color: 'white', border: '1px solid var(--text)' }}>Logout</button>
                </div>
              )}
            </div>

            <div style={{ height: 20 }} />

            <div style={{ fontWeight: 700, marginTop: 6 }}>Your Projects</div>
            <ul style={{ paddingLeft: 16, marginTop: 8 }}>
              {projects.slice(0, 8).map((r: any) => <li key={r.id} style={{ marginBottom: 8 }}>{r.title}</li>)}
              {projects.length === 0 && <li style={{ color: 'var(--muted)' }}>No projects yet</li>}
            </ul>
          </nav>
        </aside>

        <section style={mainStyles.content}>
          {/* Panel area: left-side small menu is the aside; this content shows the selected panel */}
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>
              {selectedPanel === 'projects' ? 'Projects'
                : selectedPanel === 'create' ? 'Create Study'
                : selectedPanel === 'manage' ? 'Manage Study'
                : selectedPanel === 'configure' ? 'Configure Artifact Evaluation Tasks'
                : 'Account'}
            </h2>
            {selectedPanel === 'manage' && (
              <button
                aria-label="Create Study"
                title="Create Study"
                style={{ padding: '6px 12px', background: 'var(--accent)', color: 'var(--panel-bg)', border: 'none', borderRadius: 6, cursor: 'pointer' }}
                onClick={() => setSelectedPanel('create')}
              >
                +
              </button>
            )}
          </div>

          {/* Center-top filters for Manage panel */}
          {selectedPanel === 'manage' && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
              <div style={{ maxWidth: 920, width: '100%', display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  aria-label="Search for study"
                  placeholder="Search for study..."
                  value={manageSearch}
                  onChange={(e) => setManageSearch(e.target.value)}
                  style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border)', flex: 1 }}
                />
                <select
                  aria-label="Study filter (artifact type)"
                  value={manageTypeFilter}
                  onChange={(e) => setManageTypeFilter(e.target.value)}
                  style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border)' }}
                >
                  <option value="">All artifact types</option>
                  <option value="image">Has image</option>
                  <option value="text">Has text</option>
                  <option value="audio">Has audio</option>
                  <option value="video">Has video</option>
                  <option value="code">Has code</option>
                </select>
                <button onClick={() => { setManageSearch(''); setManageTypeFilter('') }}>Clear</button>
              </div>
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            {selectedPanel === 'welcome' && (
              <div style={contentStyles.panelCard}>
                <h3>Welcome{user?.first_name ? `, ${user.first_name}` : user?.email ? `, ${user.email}` : ''}!</h3>
                <p>Welcome back to Evalify. Here's a quick overview of your workspace.</p>
                <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                  <div style={{ padding: 12, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{studies.length}</div>
                    <div style={{ color: 'var(--muted)' }}>Projects</div>
                  </div>
                  <div style={{ padding: 12, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{projectArtifacts.reduce((total, study) => total + (Array.isArray(study.artifacts) ? study.artifacts.length : 0), 0)}</div>
                    <div style={{ color: 'var(--muted)' }}>Artifacts</div>
                  </div>
                  <div style={{ padding: 12, background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{studies.reduce((s, p) => s + (p.participants_count || 0), 0)}</div>
                    <div style={{ color: 'var(--muted)' }}>Participants</div>
                  </div>
                </div>
              </div>
            )}

            {selectedPanel === 'create' && (
              <div style={contentStyles.panelCard}>
                <h3>Create a new study</h3>
                <p>Fill in the details and upload artifacts for your study.</p>
                <CreateStudyPanel
                  onCancel={() => setSelectedPanel('manage')}
                  onCreated={async (c) => {
                    if (c) setProjects(prev => [c, ...prev]);
                    setSelectedPanel('manage');
                    // Yeni study eklenince contextleri güncelle
                    await refreshArtifacts();
                    // Manage paneldeki projeleri de güncelle
                    try {
                      const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : '';
                      const res = await fetch(`${API}/api/projects/artifacts/`, {
                        headers: token ? { Authorization: `Bearer ${token}` } : {},
                      });
                      if (res.ok) {
                        const data = await res.json();
                        if (data && Array.isArray(data.studies)) {
                          setProjectArtifacts(data.studies);
                        }
                      }
                    } catch {}
                  }}
                />
              </div>
            )}

            {selectedPanel === 'manage' && (
              <div style={{ padding: 16 }}>
                <h3 style={{ margin: '0 0 16px' }}>Manage Studies</h3>
                {loading && <div>Loading studies...</div>}
                {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}
                {!loading && !error && (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
                      {/* Create New Study Card */}
                      <div
                        onClick={() => setSelectedPanel('create')}
                        style={{
                          ...contentStyles.studyCard,
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          minHeight: 160,
                          ...(isCreate
                            ? { background: 'var(--accent)', color: 'var(--panel-bg)', border: '2px solid var(--accent)' }
                            : { border: '2px dashed var(--border)' }),
                        }}
                      >
                        <div style={{ fontSize: 48, marginBottom: 8, color: 'inherit' }}>+</div>
                        <div style={{ fontWeight: 600, color: 'inherit' }}>Create Study</div>
                      </div>

                      {/* Existing Studies (filtered) */}
                      {projectArtifacts
                        .filter((p: any) => {
                          // search by title
                          const q = manageSearch.trim().toLowerCase()
                          if (q && !(p.title || '').toLowerCase().includes(q)) return false
                          // filter by artifact type if set (check project.artifacts types if available, or artifacts_count fallback)
                          if (manageTypeFilter) {
                            if (Array.isArray(p.artifacts) && p.artifacts.length > 0) {
                              return p.artifacts.some((a: any) => (a.type || '').toLowerCase().includes(manageTypeFilter))
                            }
                            return true
                          }
                          return true
                        })
                        .map((p: any) => (
                          <div key={p.id} style={contentStyles.studyCard}>
                            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</div>
                            <div style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                              {p.description || 'No description available'}
                            </div>
                            <div style={{ marginTop: 'auto', paddingTop: 8, fontSize: 12, color: 'var(--muted)' }}>
                              {(Array.isArray(p.artifacts) ? p.artifacts.length : (p.artifact_count || 0))} artifacts
                            </div>
                            {/* Artifactleri göster */}
                            {Array.isArray(p.artifacts) && p.artifacts.length > 0 && (
                              <ul style={{ marginTop: 8 }}>
                                {p.artifacts.map((a: any) => (
                                  <li key={a.id}>{a.title || a.name || a.id} <span style={{ color: '#888', fontSize: 12 }}>({a.type})</span></li>
                                ))}
                              </ul>
                            )}
                            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                              <button style={contentStyles.secondaryBtn} onClick={async () => { 
                                await loadArtifactsForStudy(p.id); 
                                setOpenedStudy(p); 
                                setSelectedPanel('study'); 
                              }}>Open</button>
                              <button style={{ ...contentStyles.secondaryBtn, background: 'var(--danger)', color: 'white' }} onClick={() => handleDeleteStudy(p.id)}>Delete</button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}


            {selectedPanel === 'profile' && (
              <div style={contentStyles.panelCard}>
                <h3>Update Profile</h3>
                <UpdateProfileForm 
                  onCancel={() => setSelectedPanel('welcome')} 
                  onSaved={() => setSelectedPanel('welcome')} 
                />
              </div>
            )}

            {selectedPanel === 'study' && openedStudy && (
              <div style={contentStyles.panelCard}>
                <StudyPanel
                  study={openedStudy}
                  onClose={() => { setSelectedPanel('manage'); setOpenedStudy(null); }}
                  onInviteParticipant={handleInviteParticipant}
                  onCreateQuiz={handleCreateQuiz}
                  onDeleteArtifact={handleDeleteArtifact}
                  onPreviewArtifact={handlePreviewArtifact}
                  onDownloadArtifact={handleDownloadArtifact}
                />
              </div>
            )}

            {selectedPanel === 'createQuiz' && openedStudy && (
              <div style={contentStyles.panelCard}>
                <CreateQuizPanel
                  studyId={openedStudy.id}
                  onClose={() => setSelectedPanel('study')}
                  onCreateQuiz={handleQuizCreated}
                  onCreateQuizWithAI={handleQuizCreatedWithAI}
                />
              </div>
            )}

            {selectedPanel === 'quizBuilder' && currentQuiz && (
              <QuizBuilderPanel
                quizTitle={currentQuiz.title}
                quizDescription={currentQuiz.description}
                initialQuestions={quizQuestions}
                onClose={() => {
                  if (confirm('Are you sure you want to close? Unsaved changes will be lost.')) {
                    setCurrentQuiz(null);
                    setQuizQuestions([]);
                    setSelectedPanel('study');
                  }
                }}
                onSaveQuiz={handleSaveQuiz}
              />
            )}

            {selectedPanel === 'configure' && (
              <div style={contentStyles.panelCard}>
                <h3>Configure Artifact Evaluation Tasks</h3>
                <p>All artifacts in the system:</p>
                <div style={{ marginTop: 12 }}>
                  {artifacts.length > 0 ? (
                    <ul style={{ marginLeft: 18 }}>
                      {artifacts.map((a: any) => {
                        // Artifactin study'sini bul
                        const study = projectArtifacts.find(s => Array.isArray(s.artifacts) && s.artifacts.some(art => art.id === a.id));
                        return (
                          <li key={a.id} style={{ marginBottom: 10 }}>
                            <span style={{ fontWeight: 600 }}>{a.title || a.name || a.id}</span>
                            <span style={{ color: '#888', fontSize: 12 }}> ({a.type})</span>
                            {study && <span style={{ marginLeft: 8, color: '#B0003A', fontWeight: 500 }}>Study: {study.title}</span>}
                            <button
                              style={{ marginLeft: 12, background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}
                              onClick={() => window.open(`${API}/api/artifacts/${a.id}/download`, '_blank')}
                            >Download Artifact</button>
                            <button
                              style={{ marginLeft: 8, background: '#B0003A', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}
                              disabled
                            >Configure Evaluation Task</button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div style={{ color: '#6b7280', fontSize: 13 }}>
                      No artifacts loaded.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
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
  center: { flex: 1, display: 'flex', justifyContent: 'center' } as React.CSSProperties,
  right: { display: 'flex', gap: 12, alignItems: 'center' } as React.CSSProperties,
  search: { width: 480, padding: 8, borderRadius: 6, border: 'none' } as React.CSSProperties,
  newBtn: { background: 'var(--success)', color: 'var(--panel-bg)', padding: '6px 10px', borderRadius: 6, border: 'none' } as React.CSSProperties,
  avatar: { width: 32, height: 32, borderRadius: 6, background: 'rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties,
  iconBtn: { background: 'transparent', border: 'none', color: 'var(--menu-text)', fontSize: 18, cursor: 'pointer' } as React.CSSProperties,
}

const mainStyles = {
  container: { display: 'flex', gap: 20, padding: 20 } as React.CSSProperties,
  sidebar: { width: 260 } as React.CSSProperties,
  content: { flex: 1 } as React.CSSProperties,
}

const sideStyles = {
  navCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)' } as React.CSSProperties,
  navBtn: { padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--panel-bg)', cursor: 'pointer', textAlign: 'left' } as React.CSSProperties,
  sectionTitle: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', cursor: 'pointer', borderRadius: 6, background: 'var(--bg)' } as React.CSSProperties,
  subItem: { padding: '8px 10px', borderRadius: 6, background: 'var(--panel-bg)', border: '1px solid var(--border)', textAlign: 'left', cursor: 'pointer' } as React.CSSProperties,
}

const contentStyles = {
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as React.CSSProperties,
  filterBtn: { marginLeft: 8, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--panel-bg)' } as React.CSSProperties,
  repoCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, marginBottom: 12, boxShadow: 'var(--card-shadow)' } as React.CSSProperties,
  panelCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)', marginBottom: 12 } as React.CSSProperties,
  primaryBtn: { padding: '8px 12px', background: 'var(--link)', color: 'var(--panel-bg)', border: 'none', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
  secondaryBtn: { padding: '8px 12px', background: 'var(--bg)', color: 'var(--link)', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
  studyCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)', cursor: 'pointer', display: 'flex', flexDirection: 'column', minHeight: 160, transition: 'box-shadow 0.2s, transform 0.2s' } as React.CSSProperties,
}

const profileMenuStyles = {
  menu: {
    position: 'absolute',
    right: 0,
    top: 40,
    background: 'var(--panel-bg)',
    borderRadius: 8,
    boxShadow: 'var(--card-shadow)',
    padding: 8,
    minWidth: 180,
    zIndex: 40,
  } as React.CSSProperties,
  item: {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    padding: '8px 10px',
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
  } as React.CSSProperties,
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

