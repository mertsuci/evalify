import React, { useState, useEffect } from 'react'
import { useNotification } from '../contexts/NotificationContext'
import TaskTemplateBuilder from './TaskTemplateBuilder'
import TemplateLabBuilder from './TemplateLabBuilder'
import BulkTaskCreationWizard from './BulkTaskCreationWizard'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

type Template = {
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
  usage_count: number
  is_owner: boolean
  is_public: boolean
  creator_name: string
}

type Props = {
  studies: any[]
  editingTask?: any
  onTaskCreated?: () => void
  onBulkUploadComplete?: () => void
  onCloseEditing?: () => void
  initialStudyId?: number | null
}

export default function ConfigureEvaluationTasksPanel({ studies, editingTask, onTaskCreated, onBulkUploadComplete, onCloseEditing, initialStudyId }: Props) {
  const { addNotification } = useNotification()

  const [activeTab, setActiveTab] = useState<'templates' | 'bulk' | 'individual'>('templates')
  const [templates, setTemplates] = useState<Template[]>([])
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [selectedStudyId, setSelectedStudyId] = useState<number | null>(initialStudyId || null)

  // Template builder state (inline view)
  const [showTemplateBuilder, setShowTemplateBuilder] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null)

  // Bulk creation modal
  const [showBulkWizard, setShowBulkWizard] = useState(false)

  // Individual task creation modal
  const [showIndividualTaskPanel, setShowIndividualTaskPanel] = useState(false)

  useEffect(() => {
    loadTemplates()
  }, [])

  useEffect(() => {
    if (initialStudyId) {
      setSelectedStudyId(initialStudyId)
      setActiveTab('individual')
      setShowIndividualTaskPanel(true)
    }
  }, [initialStudyId])

  useEffect(() => {
    if (editingTask) {
      setSelectedStudyId(editingTask.study_id || (studies.length > 0 ? studies[0].id : null))
      setShowIndividualTaskPanel(true)
    }
  }, [editingTask, studies])

  const loadTemplates = async () => {
    setLoadingTemplates(true)
    try {
      const response = await fetch(`${API}/api/task-templates/`, {
        headers: {
          'X-User-Id': getAuthToken()
        },
        credentials: 'include'
      })

      if (!response.ok) {
        throw new Error('Failed to load templates')
      }

      const data = await response.json()
      setTemplates(data)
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
        headers: {
          'X-User-Id': getAuthToken()
        },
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

  const handleEditTemplate = (template: Template) => {
    setEditingTemplate(template)
    setShowTemplateBuilder(true)
  }

  const renderTemplates = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600' }}>Task Templates</h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--muted)' }}>
            Create reusable templates for bulk task creation
          </p>
        </div>
        <button
          onClick={() => {
            setEditingTemplate(null)
            setShowTemplateBuilder(true)
          }}
          style={{
            padding: '10px 20px',
            background: 'linear-gradient(135deg, var(--purple) 0%, var(--indigo) 100%)',
            color: 'var(--text)',
            border: '2px solid var(--border)',
            borderRadius: '8px',
            cursor: 'pointer',
            fontWeight: '600',
            fontSize: '14px'
          }}
        >
          ✨ Create New Template
        </button>
      </div>

      {loadingTemplates ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--muted)' }}>
          Loading templates...
        </div>
      ) : templates.length === 0 ? (
        <div style={{
          textAlign: 'center',
          padding: '60px',
          background: 'var(--panel-bg)',
          borderRadius: '12px',
          boxShadow: 'var(--card-shadow)'
        }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🎨</div>
          <div style={{ fontSize: '18px', fontWeight: '600', marginBottom: '8px' }}>No Templates Yet</div>
          <div style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '20px' }}>
            Create your first task template to streamline bulk task creation
          </div>
          <button
            onClick={() => {
              setEditingTemplate(null)
              setShowTemplateBuilder(true)
            }}
            style={{
              padding: '12px 24px',
              background: 'linear-gradient(135deg, var(--purple) 0%, var(--indigo) 100%)',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '14px'
            }}
          >
            ✨ Create First Template
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
          {templates.map((template) => (
            <div
              key={template.id}
              style={{
                background: 'var(--panel-bg)',
                borderRadius: '12px',
                padding: '20px',
                boxShadow: 'var(--card-shadow)',
                border: '1px solid var(--border)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <div style={{ flex: 1 }}>
                  <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>{template.name}</h4>
                  {template.is_owner && (
                    <span style={{
                      fontSize: '10px',
                      padding: '2px 6px',
                      backgroundColor: 'var(--info-bg)',
                      color: 'var(--primary-text)',
                      borderRadius: '4px',
                      fontWeight: '600',
                      marginTop: '4px',
                      display: 'inline-block'
                    }}>
                      OWNER
                    </span>
                  )}
                </div>
                {template.is_owner && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleEditTemplate(template)}
                      style={{
                        padding: '4px 8px',
                        background: 'var(--primary)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '12px'
                      }}
                      title="Edit Template"
                    >
                      ✏️
                    </button>
                    <button
                      onClick={() => handleDeleteTemplate(template.id)}
                      style={{
                        padding: '4px 8px',
                        background: 'var(--danger)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '12px'
                      }}
                      title="Delete Template"
                    >
                      🗑️
                    </button>
                  </div>
                )}
              </div>

              {template.description && (
                <p style={{ color: 'var(--muted)', fontSize: '14px', marginBottom: '16px', lineHeight: 1.4 }}>
                  {template.description}
                </p>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                <span style={{
                  padding: '4px 8px',
                  background: 'var(--info-bg)',
                  color: 'var(--primary-text)',
                  borderRadius: '4px',
                  fontSize: '11px',
                  fontWeight: '500'
                }}>
                  {template.task_type.replace('_', ' ')}
                </span>
                <span style={{
                  padding: '4px 8px',
                  background: 'var(--info-bg)',
                  color: 'var(--primary-text)',
                  borderRadius: '4px',
                  fontSize: '11px',
                  fontWeight: '500'
                }}>
                  {template.evaluation_method}
                </span>
                {template.is_public && (
                  <span style={{
                    padding: '4px 8px',
                    background: 'var(--warning-bg)',
                    color: 'var(--warning-text)',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: '500'
                  }}>
                    🌐 Public
                  </span>
                )}
              </div>

              <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                Used {template.usage_count} times • By {template.creator_name}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  const renderBulkCreation = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600' }}>Bulk Task Creation</h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--muted)' }}>
            Upload ZIP + CSV to create multiple tasks at once
          </p>
        </div>
        <button
            onClick={() => {
                setSelectedStudyId(null)
                setShowBulkWizard(true)
            }}
            style={{
                padding: '10px 20px',
                background: 'var(--warning)',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '14px'
            }}
        >
            Create Task
        </button>
      </div>

      {!selectedStudyId ? (
        <div>
          <p style={{ fontSize: '14px', marginBottom: '16px', color: 'var(--text)' }}>
            Select a study to create tasks for:
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '16px' }}>
            {studies.map((study) => (
              <div
                key={study.id}
                onClick={() => {
                  setSelectedStudyId(study.id)
                  setShowBulkWizard(true)
                }}
                style={{
                  padding: '20px',
                  background: 'var(--panel-bg)',
                  borderRadius: '12px',
                  boxShadow: 'var(--card-shadow)',
                  border: '2px solid var(--border)',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--primary)'
                  e.currentTarget.style.transform = 'translateY(-2px)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border)'
                  e.currentTarget.style.transform = 'translateY(0)'
                }}
              >
                <div style={{ fontWeight: '600', marginBottom: '8px' }}>{study.title}</div>
                <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                  {study.description || 'No description'}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )

  const renderIndividualTask = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600' }}>Individual Task Creation</h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--muted)' }}>
            Create a single evaluation task for a study
          </p>
        </div>
      </div>

      {/* Always show study selector */}
      {studies.length > 0 ? (
        <div>
          <p style={{ fontSize: '14px', marginBottom: '16px', color: 'var(--text)', fontWeight: '500' }}>
            📚 Select a study to create a task for:
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {studies.map((study) => (
              <div
                key={study.id}
                onClick={() => {
                  // Only allow creating tasks for draft studies
                  if (study.status && study.status !== 'draft') {
                    addNotification('Tasks can only be added to studies in draft status', 'info')
                    return
                  }
                  setSelectedStudyId(study.id)
                  setShowIndividualTaskPanel(true)
                }}
                style={{
                  padding: '20px',
                  background: 'var(--panel-bg)',
                  borderRadius: '12px',
                  boxShadow: 'var(--card-shadow)',
                  border: '2px solid var(--border)',
                  cursor: study.status && study.status !== 'draft' ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s',
                  opacity: study.status && study.status !== 'draft' ? 0.6 : 1
                }}
                onMouseEnter={(e) => {
                  if (!study.status || study.status === 'draft') {
                    e.currentTarget.style.borderColor = 'var(--primary)'
                    e.currentTarget.style.transform = 'translateY(-2px)'
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border)'
                  e.currentTarget.style.transform = 'translateY(0)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <div style={{ fontWeight: '600' }}>{study.title}</div>
                  {study.status && (
                    <span style={{
                      padding: '2px 8px',
                      borderRadius: '12px',
                      fontSize: '11px',
                      fontWeight: '600',
                      background: study.status === 'draft' ? 'var(--info-bg)' : 'var(--hover-bg)',
                      color: study.status === 'draft' ? 'var(--primary-text)' : 'var(--muted)'
                    }}>
                      {study.status}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                  {study.description || 'No description'}
                </div>
                {study.status && study.status !== 'draft' && (
                  <div style={{ fontSize: '12px', color: 'var(--danger)', marginTop: '8px' }}>
                    ⚠️ Only draft studies can have tasks added
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ 
          padding: '40px', 
          textAlign: 'center', 
          background: 'var(--panel-bg)', 
          borderRadius: '12px',
          border: '1px solid var(--border)'
        }}>
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            No studies available. Create a study first to add tasks.
          </p>
        </div>
      )}
    </div>
  )

  return (
    <div style={{ padding: '16px' }}>
      {/* Show TemplateLabBuilder inline when creating/editing templates */}
      {showTemplateBuilder ? (
        <TemplateLabBuilder
          existingTemplate={editingTemplate ? {
            ...editingTemplate,
            task_type: editingTemplate.task_type as any,
            evaluation_method: editingTemplate.evaluation_method as any
          } : null}
          mode={editingTemplate ? 'edit' : 'create'}
          onSaved={() => {
            setShowTemplateBuilder(false)
            setEditingTemplate(null)
            loadTemplates()
          }}
          onCancel={() => {
            setShowTemplateBuilder(false)
            setEditingTemplate(null)
          }}
        />
      ) : (
        <>
          {/* Tabs */}
          <div style={{
            display: 'flex',
            gap: '8px',
            marginBottom: '24px',
            borderBottom: '2px solid var(--border)',
            paddingBottom: '0'
          }}>
            <button
              onClick={() => setActiveTab('templates')}
              style={{
                padding: '12px 24px',
                background: activeTab === 'templates' ? 'var(--accent)' : 'transparent',
                color: activeTab === 'templates' ? 'var(--panel-bg)' : 'var(--text)',
                border: 'none',
                borderRadius: '8px 8px 0 0',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '14px',
                marginBottom: '-2px',
                borderBottom: activeTab === 'templates' ? '2px solid var(--accent)' : '2px solid transparent'
              }}
            >
              🎨 Templates
            </button>
            <button
              onClick={() => setActiveTab('bulk')}
              style={{
                padding: '12px 24px',
                background: activeTab === 'bulk' ? 'var(--warning)' : 'transparent',
                color: activeTab === 'bulk' ? 'white' : 'var(--text)',
                border: 'none',
                borderRadius: '8px 8px 0 0',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '14px',
                marginBottom: '-2px',
                borderBottom: activeTab === 'bulk' ? '2px solid var(--warning)' : '2px solid transparent'
              }}
            >
              🚀 Bulk Creation
            </button>
            <button
              onClick={() => setActiveTab('individual')}
              style={{
                padding: '12px 24px',
                background: activeTab === 'individual' ? 'var(--primary)' : 'transparent',
                color: activeTab === 'individual' ? 'white' : 'var(--text)',
                border: 'none',
                borderRadius: '8px 8px 0 0',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '14px',
                marginBottom: '-2px',
                borderBottom: activeTab === 'individual' ? '2px solid var(--primary)' : '2px solid transparent'
              }}
            >
              ➕ Individual Task
            </button>
          </div>

          {/* Content */}
          <div>
            {activeTab === 'templates' && renderTemplates()}
            {activeTab === 'bulk' && renderBulkCreation()}
            {activeTab === 'individual' && renderIndividualTask()}
          </div>
        </>
      )}

      {/* Bulk Creation Wizard Modal */}
      {showBulkWizard && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          overflow: 'auto',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: '12px',
            maxWidth: '1000px',
            width: '100%',
            maxHeight: '95vh',
            overflow: 'auto',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              position: 'sticky',
              top: 0,
              background: 'var(--panel-bg)',
              zIndex: 10
            }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Bulk Task Creation</h2>
              <button
                onClick={() => {
                  setShowBulkWizard(false)
                  setSelectedStudyId(null)
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: 'var(--text)',
                  padding: '0 8px'
                }}
              >
                ×
              </button>
            </div>
            <div style={{ padding: 20 }}>
              <BulkTaskCreationWizard
                studyId={selectedStudyId}
                studies={studies}
                onComplete={(result) => {
                  setShowBulkWizard(false)
                  setSelectedStudyId(null)
                  if (onTaskCreated) onTaskCreated()
                  // Trigger collections refresh
                  if (onBulkUploadComplete) onBulkUploadComplete()
                  // Show collection info
                  if (result.collection_name) {
                    addNotification(
                      `Artifacts added to collection "${result.collection_name}". View them in My Artifacts panel.`,
                      'success'
                    )
                  }
                }}
                onCancel={() => {
                  setShowBulkWizard(false)
                  setSelectedStudyId(null)
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Individual Task Creation Modal */}
      {showIndividualTaskPanel && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          overflow: 'auto',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: '12px',
            maxWidth: '1400px',
            width: '100%',
            maxHeight: '95vh',
            overflow: 'auto',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{ padding: 20 }}>
              <TemplateLabBuilder
                mode={editingTask ? 'edit-task' : 'create-task'}
                existingTask={editingTask ? {
                  ...editingTask,
                  task_type: editingTask.task_type as any,
                  study_status: editingTask.study_status || 'draft'
                } : null}
                studyId={selectedStudyId}
                studyTitle={studies.find(s => s.id === selectedStudyId)?.title || ''}
                onSaved={() => {
                  setShowIndividualTaskPanel(false)
                  setSelectedStudyId(null)
                  if (onTaskCreated) onTaskCreated()
                  if (onCloseEditing) onCloseEditing()
                }}
                onCancel={() => {
                  setShowIndividualTaskPanel(false)
                  setSelectedStudyId(null)
                  if (onCloseEditing) onCloseEditing()
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
