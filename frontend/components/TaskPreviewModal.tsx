import React, { useState, useEffect, useCallback } from 'react'
import TaskParticipantPreview from './TaskParticipantPreview'

/**
 * TaskPreviewModal
 * A full-screen experience with two views:
 * 1. Participant Preview - TRUE full-page immersive view (no modal container)
 * 2. Task Details - Configuration overview in a modal
 */

interface Artifact {
  id: number
  title: string
  filename: string
  type: string
  description?: string
}

interface Task {
  id: number
  title: string
  description?: string
  task_type: 'side_by_side' | 'three_way' | 'four_way' | 'single_artifact' | 'sequential' | 'comparative'
  evaluation_method?: string
  instructions?: string
  rating_criteria?: any[]
  time_limit_minutes?: number
  is_required?: boolean
  randomize_artifacts?: boolean
  allow_skip?: boolean
  blinded?: boolean
  artifacts?: Artifact[]
  study_id?: number
  study_title?: string
  study_status?: 'draft' | 'recruitment' | 'in_progress' | 'completed' | 'archived'
  created_at?: string
}

interface TaskPreviewModalProps {
  task: Task
  onClose: () => void
  onEdit?: (task: Task) => void
  allArtifacts?: Artifact[]
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

// Task type configurations
const TASK_TYPE_CONFIG: Record<string, { icon: string; label: string; color: string; gradient: string }> = {
  'single_artifact': { 
    icon: '◉', 
    label: 'Single Artifact', 
    color: 'var(--success)',
    gradient: 'linear-gradient(135deg, var(--success) 0%, var(--success) 100%)'
  },
  'side_by_side': { 
    icon: '◫', 
    label: 'Side by Side', 
    color: 'var(--primary)',
    gradient: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)'
  },
  'three_way': { 
    icon: '⬡', 
    label: 'Three Way', 
    color: 'var(--warning)',
    gradient: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)'
  },
  'four_way': { 
    icon: '⊞', 
    label: 'Four Way', 
    color: 'var(--purple)',
    gradient: 'linear-gradient(135deg, var(--purple) 0%, var(--purple) 100%)'
  },
  'sequential': { 
    icon: '→', 
    label: 'Sequential', 
    color: 'var(--indigo)',
    gradient: 'linear-gradient(135deg, var(--indigo) 0%, var(--indigo) 100%)'
  },
  'comparative': { 
    icon: '⇄', 
    label: 'Comparative', 
    color: 'var(--pink)',
    gradient: 'linear-gradient(135deg, var(--pink) 0%, var(--pink) 100%)'
  }
}

const getTaskTypeConfig = (taskType: string) => 
  TASK_TYPE_CONFIG[taskType] || TASK_TYPE_CONFIG['side_by_side']

export default function TaskPreviewModal({
  task,
  onClose,
  onEdit,
  allArtifacts = []
}: TaskPreviewModalProps) {
  const [viewMode, setViewMode] = useState<'details' | 'participant'>('participant')
  const [artifactContents, setArtifactContents] = useState<{ [key: number]: string }>({})
  const [loadingArtifacts, setLoadingArtifacts] = useState<Set<number>>(new Set())
  const [isClosing, setIsClosing] = useState(false)

  const taskConfig = getTaskTypeConfig(task?.task_type || 'side_by_side')
  const artifacts = Array.isArray(task?.artifacts) ? task.artifacts : []
  const questions = Array.isArray(task?.rating_criteria) ? task.rating_criteria : []

  // Handle close with animation
  const handleClose = useCallback(() => {
    setIsClosing(true)
    setTimeout(onClose, 200)
  }, [onClose])

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [handleClose])

  // Load artifact content - called by useEffect, not inside render
  const loadArtifactContent = useCallback(async (artifact: Artifact) => {
    if (artifactContents[artifact.id] !== undefined) return
    if (loadingArtifacts.has(artifact.id)) return

    setLoadingArtifacts(prev => new Set(prev).add(artifact.id))

    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
        headers: token ? { 'X-User-Id': token } : {},
      })

      if (!res.ok) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }))
        return
      }

      const contentType = (res.headers.get('Content-Type') || '').toLowerCase()

      if (contentType.includes('pdf') || contentType.startsWith('image/')) {
        const blob = await res.blob()
        const blobUrl = URL.createObjectURL(blob)
        setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }))
      } else {
        const text = await res.text()
        setArtifactContents(prev => ({ ...prev, [artifact.id]: text }))
      }
    } catch (err) {
      console.error('Error loading artifact content:', err)
      setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }))
    } finally {
      setLoadingArtifacts(prev => {
        const next = new Set(prev)
        next.delete(artifact.id)
        return next
      })
    }
  }, [artifactContents, loadingArtifacts])

  // Load all artifacts on mount - proper useEffect at component level
  useEffect(() => {
    artifacts.forEach(artifact => {
      if (!artifactContents[artifact.id] && !loadingArtifacts.has(artifact.id)) {
        loadArtifactContent(artifact)
      }
    })
  }, [artifacts, loadArtifactContent])

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(artifactContents).forEach(url => {
        if (typeof url === 'string' && url.startsWith('blob:')) {
          URL.revokeObjectURL(url)
        }
      })
    }
  }, [])

  // Null safety check - MUST be after all hooks
  if (!task) {
    return null
  }

  // Format question type helper
  const formatQuestionType = (type: string) => {
    const types: Record<string, { icon: string; label: string }> = {
      'rating': { icon: '⭐', label: 'Rating Scale' },
      'multiple_choice': { icon: '🔘', label: 'Multiple Choice' },
      'text': { icon: '📝', label: 'Open Response' },
      'annotation': { icon: '✏️', label: 'Annotation' }
    }
    return types[type] || { icon: '❓', label: type || 'rating' }
  }

  // Render artifact preview for details view - NO HOOKS inside
  const renderArtifactThumbnail = (artifact: Artifact) => {
    const content = artifactContents[artifact.id]
    const filename = artifact.filename || artifact.title || ''
    const ext = filename.split('.').pop()?.toLowerCase() || ''
    const isLoading = loadingArtifacts.has(artifact.id)

    if (isLoading) {
      return (
        <div style={{ 
          padding: '32px', 
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100px'
        }}>
          <div style={{ 
            width: '28px', 
            height: '28px', 
            borderRadius: '50%',
            border: '3px solid var(--border)',
            borderTopColor: taskConfig.color,
            animation: 'spin 1s linear infinite'
          }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )
    }

    if (!content || content === 'ERROR_LOADING_CONTENT') {
      return (
        <div style={{ 
          padding: '24px', 
          textAlign: 'center',
          minHeight: '100px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <div style={{ fontSize: '28px', marginBottom: '8px', opacity: 0.5 }}>📄</div>
          <div style={{ fontWeight: '500', color: 'var(--text)', fontSize: '12px' }}>{filename}</div>
        </div>
      )
    }

    // Image
    if (content.startsWith('blob:') && ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
      return (
        <div style={{ padding: '12px', display: 'flex', justifyContent: 'center' }}>
          <img 
            src={content} 
            alt={filename} 
            style={{ maxWidth: '100%', maxHeight: '100px', objectFit: 'contain', borderRadius: '6px' }} 
          />
        </div>
      )
    }

    // PDF
    if (content.startsWith('blob:') && ext === 'pdf') {
      return (
        <div style={{ padding: '24px', textAlign: 'center' }}>
          <div style={{ fontSize: '28px', marginBottom: '6px' }}>📑</div>
          <div style={{ fontSize: '11px', color: 'var(--muted)' }}>PDF</div>
        </div>
      )
    }

    // Code/text preview
    return (
      <div style={{ background: 'var(--code-bg)', borderRadius: '6px', margin: '8px', overflow: 'hidden' }}>
        <pre style={{
          margin: 0,
          padding: '10px',
          fontSize: '10px',
          fontFamily: 'ui-monospace, monospace',
          whiteSpace: 'pre-wrap',
          maxHeight: '80px',
          overflow: 'auto',
          color: 'var(--code-text)'
        }}>
          {content.substring(0, 200)}{content.length > 200 ? '...' : ''}
        </pre>
      </div>
    )
  }

  // PARTICIPANT VIEW - Full page immersive experience
  if (viewMode === 'participant') {
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'var(--bg)',
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
        opacity: isClosing ? 0 : 1,
        transition: 'opacity 0.2s ease'
      }}>
        {/* Floating Top Bar */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          padding: '16px 24px',
          background: 'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 100%)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          zIndex: 10
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={handleClose}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.15)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: 'white',
                fontSize: '18px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease'
              }}
            >
              ←
            </button>
            <div style={{ color: 'white' }}>
              <div style={{ fontSize: '14px', fontWeight: '600' }}>{task.title}</div>
              <div style={{ fontSize: '12px', opacity: 0.8 }}>Participant Preview</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => setViewMode('details')}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.15)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: 'white',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              ⚙️ View Details
            </button>
            {onEdit && task.study_status === 'draft' && (
              <button
                onClick={() => onEdit(task)}
                style={{
                  padding: '10px 18px',
                  borderRadius: '10px',
                  background: taskConfig.gradient,
                  border: 'none',
                  color: 'white',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                ✏️ Edit Task
              </button>
            )}
          </div>
        </div>

        {/* Full Page Preview Content */}
        <div style={{ 
          flex: 1, 
          overflow: 'auto',
          paddingTop: '80px'
        }}>
          <TaskParticipantPreview
            task={task}
            artifactContents={artifactContents}
            onLoadArtifactContent={loadArtifactContent}
          />
        </div>
      </div>
    )
  }

  // DETAILS VIEW - Modal style
  return (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0, 0, 0, 0.6)',
        backdropFilter: 'blur(8px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        opacity: isClosing ? 0 : 1,
        transition: 'opacity 0.2s ease'
      }}
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div style={{
        background: 'var(--panel-bg)',
        borderRadius: '20px',
        width: '100%',
        maxWidth: '1100px',
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 25px 80px rgba(0, 0, 0, 0.35)',
        transform: isClosing ? 'scale(0.95)' : 'scale(1)',
        transition: 'transform 0.2s ease'
      }}>
        {/* Header */}
        <div style={{
          padding: '24px 28px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--bg)',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: taskConfig.gradient,
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              fontWeight: '700'
            }}>
              {taskConfig.icon}
            </div>
            <div>
              <h2 style={{ 
                margin: 0, 
                fontSize: '22px', 
                fontWeight: '700',
                color: 'var(--text)',
                letterSpacing: '-0.02em'
              }}>
                {task.title}
              </h2>
              <div style={{ 
                fontSize: '14px', 
                color: 'var(--muted)',
                marginTop: '4px'
              }}>
                {taskConfig.label} • {artifacts.length} artifact{artifacts.length !== 1 ? 's' : ''} • {questions.length} question{questions.length !== 1 ? 's' : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => setViewMode('participant')}
              style={{
                padding: '12px 20px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, var(--purple) 0%, var(--purple) 100%)',
                border: 'none',
                color: 'white',
                fontSize: '14px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              👁️ Participant Preview
            </button>
            {onEdit && task.study_status === 'draft' && (
              <button
                onClick={() => onEdit(task)}
                style={{
                  padding: '12px 20px',
                  borderRadius: '10px',
                  background: taskConfig.gradient,
                  border: 'none',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                ✏️ Edit
              </button>
            )}
            <button
              onClick={handleClose}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                color: 'var(--muted)',
                fontSize: '18px',
                cursor: 'pointer'
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: '28px' }}>
          {/* Stats Row */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '14px',
            marginBottom: '28px'
          }}>
            <div style={{
              background: 'var(--bg)',
              padding: '18px',
              borderRadius: '14px',
              border: '1px solid var(--border)'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Task Type
              </div>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                background: taskConfig.gradient,
                color: 'white',
                borderRadius: '8px',
                fontWeight: '600',
                fontSize: '13px'
              }}>
                <span>{taskConfig.icon}</span>
                <span>{taskConfig.label}</span>
              </div>
            </div>

            <div style={{
              background: 'var(--bg)',
              padding: '18px',
              borderRadius: '14px',
              border: '1px solid var(--border)'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Evaluation Method
              </div>
              <div style={{ fontWeight: '600', fontSize: '15px', color: 'var(--text)', textTransform: 'capitalize' }}>
                {task.evaluation_method?.replace(/_/g, ' ') || 'Not set'}
              </div>
            </div>

            <div style={{
              background: 'var(--bg)',
              padding: '18px',
              borderRadius: '14px',
              border: '1px solid var(--border)'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Time Limit
              </div>
              <div style={{ fontWeight: '600', fontSize: '15px', color: 'var(--text)' }}>
                {task.time_limit_minutes ? `${task.time_limit_minutes} min` : 'No limit'}
              </div>
            </div>

            <div style={{
              background: 'var(--bg)',
              padding: '18px',
              borderRadius: '14px',
              border: '1px solid var(--border)'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Settings
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {task.is_required && <span style={{ padding: '4px 8px', background: 'var(--info-bg)', color: 'var(--primary-text)', borderRadius: '5px', fontSize: '11px', fontWeight: '600' }}>Required</span>}
                {task.randomize_artifacts && <span style={{ padding: '4px 8px', background: 'var(--warning-bg)', color: 'var(--warning-text)', borderRadius: '5px', fontSize: '11px', fontWeight: '600' }}>Random</span>}
                {task.blinded && <span style={{ padding: '4px 8px', background: 'var(--purple-bg)', color: 'var(--indigo)', borderRadius: '5px', fontSize: '11px', fontWeight: '600' }}>Blinded</span>}
                {task.allow_skip && <span style={{ padding: '4px 8px', background: 'var(--success-bg)', color: 'var(--success-text)', borderRadius: '5px', fontSize: '11px', fontWeight: '600' }}>Skippable</span>}
                {!task.is_required && !task.randomize_artifacts && !task.blinded && !task.allow_skip && (
                  <span style={{ fontSize: '13px', color: 'var(--muted)' }}>Default</span>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          {task.description && (
            <div style={{
              background: 'var(--bg)',
              padding: '20px 24px',
              borderRadius: '14px',
              border: '1px solid var(--border)',
              marginBottom: '20px'
            }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '15px', fontWeight: '700', color: 'var(--text)' }}>
                📝 Description
              </h3>
              <p style={{ margin: 0, color: 'var(--text)', fontSize: '14px', lineHeight: '1.6' }}>
                {task.description}
              </p>
            </div>
          )}

          {/* Instructions */}
          {task.instructions && (
            <div style={{
              background: 'var(--bg)',
              padding: '20px 24px',
              borderRadius: '14px',
              border: '1px solid var(--border)',
              marginBottom: '20px'
            }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '15px', fontWeight: '700', color: 'var(--text)' }}>
                📋 Instructions
              </h3>
              <div style={{ color: 'var(--text)', fontSize: '14px', lineHeight: '1.7', whiteSpace: 'pre-wrap' }}>
                {task.instructions}
              </div>
            </div>
          )}

          {/* Artifacts */}
          <div style={{
            background: 'var(--bg)',
            padding: '20px 24px',
            borderRadius: '14px',
            border: '1px solid var(--border)',
            marginBottom: '20px'
          }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '15px', fontWeight: '700', color: 'var(--text)' }}>
              📁 Artifacts ({artifacts.length})
            </h3>
            
            {artifacts.length === 0 ? (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                border: '2px dashed var(--border)',
                borderRadius: '10px'
              }}>
                <div style={{ fontSize: '36px', marginBottom: '8px', opacity: 0.4 }}>📄</div>
                <div style={{ color: 'var(--muted)', fontSize: '14px' }}>No artifacts assigned</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
                {artifacts.map((artifact, idx) => (
                  <div key={artifact.id} style={{
                    background: 'var(--panel-bg)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    overflow: 'hidden'
                  }}>
                    <div style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px'
                    }}>
                      <div style={{
                        background: taskConfig.gradient,
                        color: 'white',
                        width: '24px',
                        height: '24px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        fontWeight: '700'
                      }}>
                        {String.fromCharCode(65 + idx)}
                      </div>
                      <span style={{ 
                        fontWeight: '600', 
                        fontSize: '13px',
                        color: 'var(--text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1
                      }}>
                        {artifact.filename || artifact.title}
                      </span>
                    </div>
                    {renderArtifactThumbnail(artifact)}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Questions */}
          <div style={{
            background: 'var(--bg)',
            padding: '20px 24px',
            borderRadius: '14px',
            border: '1px solid var(--border)'
          }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '15px', fontWeight: '700', color: 'var(--text)' }}>
              ❓ Questions ({questions.length})
            </h3>
            
            {questions.length === 0 ? (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                border: '2px dashed var(--border)',
                borderRadius: '10px'
              }}>
                <div style={{ fontSize: '36px', marginBottom: '8px', opacity: 0.4 }}>❓</div>
                <div style={{ color: 'var(--muted)', fontSize: '14px' }}>No questions configured</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {questions.map((q: any, idx: number) => {
                  const qType = formatQuestionType(q.type)
                  return (
                    <div key={q.id || idx} style={{
                      background: 'var(--panel-bg)',
                      padding: '16px 18px',
                      borderRadius: '12px',
                      border: '1px solid var(--border)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                        <div style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '8px',
                          background: taskConfig.gradient,
                          color: 'white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: '700',
                          fontSize: '12px',
                          flexShrink: 0
                        }}>
                          {idx + 1}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: '600', color: 'var(--text)', fontSize: '14px', lineHeight: '1.5' }}>
                            {q.prompt}
                            {q.is_required !== false && <span style={{ color: 'var(--danger)', marginLeft: '4px' }}>*</span>}
                          </div>
                          <div style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '10px', 
                            marginTop: '8px', 
                            fontSize: '12px', 
                            color: 'var(--muted)' 
                          }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '3px 8px',
                              background: 'var(--bg)',
                              borderRadius: '5px',
                              fontWeight: '500'
                            }}>
                              {qType.icon} {qType.label}
                            </span>
                            {q.scale_min !== undefined && q.scale_max !== undefined && (
                              <span>Scale: {q.scale_min}–{q.scale_max}</span>
                            )}
                            {q.options && q.options.length > 0 && (
                              <span>{q.options.length} options</span>
                            )}
                            {q.weight && q.weight !== 1 && (
                              <span>Weight: {q.weight}×</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
