import React, { useState, useEffect } from 'react'
import Head from 'next/head'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import logo from '../../Images/Logo.png'
import { useAuth } from '../../contexts/AuthContext'
import { useNotification } from '../../contexts/NotificationContext'
import { useTheme } from '../../contexts/ThemeContext'
import TemplateLabBuilder from '../../components/TemplateLabBuilder'
import { LabTemplate, TaskType, EvaluationMethod, ratingCriteriaToQuestions } from '../../types/templateLab'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

// Extended LabTemplate for UI display purposes
interface DisplayTemplate extends LabTemplate {
  is_owner?: boolean
}

// API response type (uses strings from backend)
interface ApiTemplate {
  id: number
  name: string
  description: string
  task_type: string
  evaluation_method: string
  instructions_template: string
  time_limit_minutes?: number
  is_required: boolean
  randomize_artifacts: boolean
  allow_skip: boolean
  rating_criteria: any[]
  is_public: boolean
  usage_count: number
  is_owner: boolean
  creator_name: string
  created_at: string
}

// Convert API response to DisplayTemplate
function apiToDisplayTemplate(api: ApiTemplate): DisplayTemplate {
  return {
    id: api.id,
    name: api.name,
    description: api.description,
    task_type: api.task_type as TaskType,
    evaluation_method: api.evaluation_method as EvaluationMethod,
    instructions_template: api.instructions_template,
    time_limit_minutes: api.time_limit_minutes,
    is_required: api.is_required,
    randomize_artifacts: api.randomize_artifacts,
    allow_skip: api.allow_skip,
    questions: ratingCriteriaToQuestions(api.rating_criteria || []),
    is_public: api.is_public,
    usage_count: api.usage_count,
    creator_name: api.creator_name,
    created_at: api.created_at,
    is_owner: api.is_owner,
  }
}

export default function TemplateLab() {
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { addNotification } = useNotification()
  const { theme } = useTheme()

  const [templates, setTemplates] = useState<DisplayTemplate[]>([])
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [showBuilder, setShowBuilder] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<DisplayTemplate | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    loadTemplates()
  }, [])

  const loadTemplates = async () => {
    setLoadingTemplates(true)
    try {
      const response = await fetch(`${API}/api/task-templates/`, {
        headers: { 'X-User-Id': getAuthToken() },
        credentials: 'include'
      })

      if (!response.ok) throw new Error('Failed to load templates')

      const data: ApiTemplate[] = await response.json()
      setTemplates(data.map(apiToDisplayTemplate))
    } catch (error: any) {
      addNotification(error.message || 'Failed to load templates', 'error')
    } finally {
      setLoadingTemplates(false)
    }
  }

  const handleDeleteTemplate = async (templateId: number) => {
    if (!confirm('Are you sure you want to delete this template?')) return

    try {
      const response = await fetch(`${API}/api/task-templates/${templateId}/`, {
        method: 'DELETE',
        headers: { 'X-User-Id': getAuthToken() },
        credentials: 'include'
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.detail || 'Failed to delete template')
      }

      addNotification('Template deleted successfully', 'success')
      loadTemplates()
    } catch (error: any) {
      addNotification(error.message || 'Failed to delete template', 'error')
    }
  }

  const handleEditTemplate = (template: LabTemplate) => {
    setEditingTemplate(template)
    setShowBuilder(true)
  }

  const handleCreateNew = () => {
    setEditingTemplate(null)
    setShowBuilder(true)
  }

  const handleBuilderClose = () => {
    setShowBuilder(false)
    setEditingTemplate(null)
  }

  const handleTemplateSaved = () => {
    setShowBuilder(false)
    setEditingTemplate(null)
    loadTemplates()
  }

  const handleLogout = () => {
    clearUser()
    localStorage.removeItem('userId')
    router.push('/')
  }

  const getTaskTypeIcon = (taskType: string) => {
    const icons: { [key: string]: string } = {
      single_artifact: '📄',
      side_by_side: '🔀',
      three_way: '🔱',
      four_way: '🔲',
      sequential: '➡️',
      comparative: '📊'
    }
    return icons[taskType] || '📋'
  }

  const getEvaluationMethodLabel = (method: string) => {
    const labels: { [key: string]: string } = {
      rating: '⭐ Rating',
      ranking: '🏆 Ranking',
      multiple_choice: '🔘 Multiple Choice',
      annotation: '✏️ Annotation',
      questionnaire: '📋 Questionnaire',
      mixed: '🔀 Mixed'
    }
    return labels[method] || method
  }

  return (
    <>
      <Head>
        <title>Template Lab | Evalify</title>
      </Head>

      <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg)' }}>
        {/* Header */}
        <header style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '64px',
          background: 'var(--panel-bg)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          zIndex: 100
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <Link href="/researcher/home">
              <Image src={logo} alt="Evalify" width={120} height={40} style={{ cursor: 'pointer' }} />
            </Link>
            <span style={{ fontSize: '20px', fontWeight: '600', color: 'var(--text)' }}>
              🧪 Template Lab
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <Link href="/researcher/home" style={{
              padding: '8px 16px',
              background: 'transparent',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              color: 'var(--text)',
              textDecoration: 'none',
              fontSize: '14px'
            }}>
              ← Back to Dashboard
            </Link>

            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                style={{
                  padding: '8px 16px',
                  background: 'var(--accent)',
                  border: 'none',
                  borderRadius: '6px',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                {user?.first_name || 'User'} ▼
              </button>

              {menuOpen && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '8px',
                  background: 'var(--panel-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  minWidth: '160px',
                  zIndex: 1000
                }}>
                  <button
                    onClick={handleLogout}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      background: 'transparent',
                      border: 'none',
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: 'var(--danger)',
                      fontSize: '14px'
                    }}
                  >
                    🚪 Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main style={{ paddingTop: '80px', padding: '80px 24px 24px' }}>
          {showBuilder ? (
            <TemplateLabBuilder
              existingTemplate={editingTemplate}
              mode={editingTemplate ? 'edit' : 'create'}
              onSaved={handleTemplateSaved}
              onCancel={handleBuilderClose}
            />
          ) : (
            <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
              {/* Header Section */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '32px'
              }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: '28px', fontWeight: '700', color: 'var(--text)' }}>
                    🧪 Template Lab
                  </h1>
                  <p style={{ margin: '8px 0 0', fontSize: '16px', color: 'var(--muted)' }}>
                    Create advanced evaluation templates with rich question types and participant preview
                  </p>
                </div>

                <button
                  onClick={handleCreateNew}
                  style={{
                    padding: '12px 24px',
                    background: 'linear-gradient(135deg, var(--purple) 0%, var(--purple-dark) 100%)',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontWeight: '600',
                    fontSize: '15px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(139, 92, 246, 0.3)'
                  }}
                >
                  ✨ Create New Template
                </button>
              </div>

              {/* Feature Highlights */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                gap: '16px',
                marginBottom: '32px'
              }}>
                {[
                  { icon: '🔲', title: 'Four-Way Comparison', desc: 'Compare 4 artifacts at once' },
                  { icon: '📝', title: 'Rich Question Types', desc: 'Rating, Multiple Choice, Annotation, Text' },
                  { icon: '👁️', title: 'Live Preview', desc: 'See exactly what participants will see' },
                  { icon: '🔄', title: 'Placeholder Variables', desc: 'Dynamic {artifact1}, {artifact2}... substitution' }
                ].map((feature, i) => (
                  <div key={i} style={{
                    background: 'var(--panel-bg)',
                    padding: '20px',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px'
                  }}>
                    <div style={{ fontSize: '32px' }}>{feature.icon}</div>
                    <div>
                      <div style={{ fontWeight: '600', color: 'var(--text)', marginBottom: '4px' }}>
                        {feature.title}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--muted)' }}>{feature.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Templates Grid */}
              <div style={{ marginBottom: '16px' }}>
                <h2 style={{ fontSize: '20px', fontWeight: '600', color: 'var(--text)', margin: 0 }}>
                  Your Templates ({templates.filter(t => t.is_owner).length})
                </h2>
              </div>

              {loadingTemplates ? (
                <div style={{ textAlign: 'center', padding: '60px', color: 'var(--muted)' }}>
                  Loading templates...
                </div>
              ) : templates.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '80px',
                  background: 'var(--panel-bg)',
                  borderRadius: '16px',
                  border: '2px dashed var(--border)'
                }}>
                  <div style={{ fontSize: '64px', marginBottom: '16px' }}>🧪</div>
                  <div style={{ fontSize: '20px', fontWeight: '600', marginBottom: '8px', color: 'var(--text)' }}>
                    No Templates Yet
                  </div>
                  <div style={{ fontSize: '15px', color: 'var(--muted)', marginBottom: '24px' }}>
                    Create your first advanced template with rich question types
                  </div>
                  <button
                    onClick={handleCreateNew}
                    style={{
                      padding: '12px 24px',
                      background: 'linear-gradient(135deg, var(--purple) 0%, var(--purple-dark) 100%)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      fontWeight: '600',
                      fontSize: '15px'
                    }}
                  >
                    ✨ Create Your First Template
                  </button>
                </div>
              ) : (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                  gap: '20px'
                }}>
                  {templates.map((template) => (
                    <div
                      key={template.id}
                      style={{
                        background: 'var(--panel-bg)',
                        borderRadius: '12px',
                        border: '1px solid var(--border)',
                        overflow: 'hidden',
                        transition: 'box-shadow 0.2s, transform 0.2s',
                        cursor: 'pointer'
                      }}
                      onClick={() => handleEditTemplate(template)}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.12)'
                        e.currentTarget.style.transform = 'translateY(-2px)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = 'none'
                        e.currentTarget.style.transform = 'none'
                      }}
                    >
                      {/* Template Header */}
                      <div style={{
                        padding: '20px',
                        borderBottom: '1px solid var(--border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start'
                      }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                            <span style={{ fontSize: '24px' }}>{getTaskTypeIcon(template.task_type)}</span>
                            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '600', color: 'var(--text)' }}>
                              {template.name}
                            </h3>
                          </div>
                          <p style={{
                            margin: 0,
                            fontSize: '13px',
                            color: 'var(--muted)',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          }}>
                            {template.description || 'No description'}
                          </p>
                        </div>

                        {template.is_public && (
                          <span style={{
                            padding: '4px 8px',
                            background: 'var(--info-bg)',
                            color: 'var(--info-text)',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: '600'
                          }}>
                            PUBLIC
                          </span>
                        )}
                      </div>

                      {/* Template Stats */}
                      <div style={{ padding: '16px 20px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                        <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                          <strong style={{ color: 'var(--text)' }}>{template.task_type.replace('_', ' ')}</strong>
                        </div>
                        <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                          {getEvaluationMethodLabel(template.evaluation_method)}
                        </div>
                        <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                          📊 Used {template.usage_count}×
                        </div>
                        {template.questions?.length > 0 && (
                          <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                            ❓ {template.questions.length} questions
                          </div>
                        )}
                      </div>

                      {/* Template Actions */}
                      {template.is_owner && (
                        <div style={{
                          padding: '12px 20px',
                          borderTop: '1px solid var(--border)',
                          display: 'flex',
                          gap: '8px'
                        }}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleEditTemplate(template)
                            }}
                            style={{
                              flex: 1,
                              padding: '8px',
                              background: 'var(--primary)',
                              color: 'white',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              fontWeight: '500'
                            }}
                          >
                            ✏️ Edit
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteTemplate(template.id)
                            }}
                            style={{
                              padding: '8px 12px',
                              background: 'transparent',
                              color: 'var(--danger)',
                              border: '1px solid var(--danger)',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              fontWeight: '500'
                            }}
                          >
                            🗑️
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* CSV Format Reference */}
              <div style={{
                marginTop: '48px',
                padding: '24px',
                background: 'var(--panel-bg)',
                borderRadius: '12px',
                border: '1px solid var(--border)'
              }}>
                <h3 style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: '600', color: 'var(--text)' }}>
                  📋 CSV Format Reference
                </h3>
                <p style={{ margin: '0 0 16px', fontSize: '14px', color: 'var(--muted)' }}>
                  When using bulk task creation, your CSV file should contain artifact filenames (no headers):
                </p>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '16px'
                }}>
                  {[
                    { type: 'single_artifact', example: 'artifact1.java\nartifact2.py' },
                    { type: 'side_by_side', example: 'artifact1.java,artifact2.java\ntest1.py,test2.py' },
                    { type: 'three_way', example: 'a1.java,a2.java,a3.java\nb1.py,b2.py,b3.py' },
                    { type: 'four_way', example: 'a1.java,a2.java,a3.java,a4.java\nb1.py,b2.py,b3.py,b4.py' }
                  ].map((item) => (
                    <div key={item.type} style={{
                      padding: '12px',
                      background: 'var(--bg)',
                      borderRadius: '8px',
                      border: '1px solid var(--border)'
                    }}>
                      <div style={{
                        fontWeight: '600',
                        marginBottom: '8px',
                        color: 'var(--text)',
                        textTransform: 'capitalize'
                      }}>
                        {item.type.replace(/_/g, ' ')}
                      </div>
                      <pre style={{
                        margin: 0,
                        padding: '8px',
                        background: 'var(--code-bg)',
                        color: 'var(--code-text)',
                        borderRadius: '4px',
                        fontSize: '12px',
                        overflow: 'auto'
                      }}>
                        {item.example}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </>
  )
}
