import React, { useState, useEffect, useRef, useCallback } from 'react'
import PdfAnnotationViewer from './PdfAnnotationViewer'

/**
 * TaskParticipantPreview
 * A TRUE full-page participant view experience.
 * This is what participants will see when completing the evaluation task.
 * 
 * Features:
 * - Full viewport height content
 * - Artifacts displayed prominently with synchronized scrolling
 * - Instructions with placeholder substitution
 * - All questions rendered with proper styling
 */

interface Artifact {
  id: number
  title: string
  filename: string
  type: string
  description?: string
}

interface RatingCriterion {
  id?: string
  prompt: string
  type?: 'rating' | 'text' | 'multiple_choice' | 'annotation'
  scale_min?: number
  scale_max?: number
  scale_labels?: { [key: number]: string }
  options?: string[]
  allow_multiple?: boolean
  placeholder?: string
  annotation_hint?: string
  is_required?: boolean
  weight?: number
}

interface Task {
  id: number
  title: string
  description?: string
  task_type: 'side_by_side' | 'three_way' | 'four_way' | 'single_artifact' | 'sequential' | 'comparative'
  evaluation_method?: string
  instructions?: string
  rating_criteria?: RatingCriterion[]
  time_limit_minutes?: number
  is_required?: boolean
  randomize_artifacts?: boolean
  allow_skip?: boolean
  blinded?: boolean
  artifacts?: Artifact[]
}

interface TaskParticipantPreviewProps {
  task: Task
  artifactContents?: { [key: number]: string }
  onLoadArtifactContent?: (artifact: Artifact) => void
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

// Get grid columns based on task type
const getGridColumns = (taskType: string): number => {
  switch (taskType) {
    case 'single_artifact': return 1
    case 'side_by_side': return 2
    case 'three_way': return 3
    case 'four_way': return 2
    case 'sequential': return 1
    case 'comparative': return 2
    default: return 2
  }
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

export default function TaskParticipantPreview({
  task,
  artifactContents: externalContents = {},
  onLoadArtifactContent
}: TaskParticipantPreviewProps) {
  const [artifactContents, setArtifactContents] = useState<{ [key: number]: string }>(externalContents)
  const [loadingArtifacts, setLoadingArtifacts] = useState<Set<number>>(new Set())
  const [activeArtifact, setActiveArtifact] = useState<number | null>(null)
  const scrollRefs = useRef<(HTMLDivElement | null)[]>([])

  // Use safe defaults if task is null - ensure arrays
  const artifacts = Array.isArray(task?.artifacts) ? task.artifacts : []
  const columns = getGridColumns(task?.task_type || 'side_by_side')
  const taskConfig = getTaskTypeConfig(task?.task_type || 'side_by_side')
  const questions = Array.isArray(task?.rating_criteria) ? task.rating_criteria : []

  // Sync external contents
  useEffect(() => {
    setArtifactContents(prev => ({ ...prev, ...externalContents }))
  }, [externalContents])

  // Load artifact content
  const loadArtifactContent = useCallback(async (artifact: Artifact) => {
    if (artifactContents[artifact.id] !== undefined || loadingArtifacts.has(artifact.id)) return

    if (onLoadArtifactContent) {
      onLoadArtifactContent(artifact)
      return
    }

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
  }, [artifactContents, loadingArtifacts, onLoadArtifactContent])

  // Load all artifacts on mount
  useEffect(() => {
    artifacts.forEach(artifact => {
      if (!artifactContents[artifact.id] && !loadingArtifacts.has(artifact.id)) {
        loadArtifactContent(artifact)
      }
    })
  }, [artifacts])

  // Substitute placeholders in text
  const substituteText = (text: string): string => {
    if (!text) return ''
    let result = text
    artifacts.forEach((artifact, idx) => {
      const placeholder1 = `{artifact${idx + 1}}`
      const placeholder2 = `{artifact_${idx + 1}}`
      const filename = artifact.filename || artifact.title || `Artifact ${idx + 1}`
      const replacement = `<span style="color: ${taskConfig.color}; font-weight: 600; background: ${taskConfig.color}15; padding: 2px 6px; border-radius: 4px;">${filename}</span>`
      result = result.replace(new RegExp(placeholder1.replace(/[{}]/g, '\\$&'), 'g'), replacement)
      result = result.replace(new RegExp(placeholder2.replace(/[{}]/g, '\\$&'), 'g'), replacement)
    })
    return result
  }

  // Null safety check - MUST be after all hooks
  if (!task) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--muted)' }}>
        No task data available
      </div>
    )
  }

  // Synchronized scrolling
  const handleScroll = (index: number) => (e: React.UIEvent<HTMLDivElement>) => {
    const scrollTop = e.currentTarget.scrollTop
    scrollRefs.current.forEach((ref, i) => {
      if (i !== index && ref) ref.scrollTop = scrollTop
    })
  }

  // Render artifact content
  const renderArtifactContent = (artifact: Artifact, content: string | undefined) => {
    const filename = artifact.filename || artifact.title || ''
    const ext = filename.split('.').pop()?.toLowerCase() || ''
    const isLoading = loadingArtifacts.has(artifact.id)

    if (isLoading) {
      return (
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          height: '100%',
          background: 'var(--bg)'
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ 
              width: '40px', 
              height: '40px', 
              borderRadius: '50%',
              border: '3px solid var(--border)',
              borderTopColor: taskConfig.color,
              animation: 'spin 1s linear infinite',
              margin: '0 auto 12px'
            }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Loading...</div>
          </div>
        </div>
      )
    }

    if (!content || content === 'ERROR_LOADING_CONTENT') {
      return (
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          height: '100%',
          background: 'var(--danger-bg)'
        }}>
          <div style={{ textAlign: 'center', padding: '20px' }}>
            <div style={{ fontSize: '36px', marginBottom: '8px', opacity: 0.5 }}>⚠️</div>
            <div style={{ color: 'var(--danger)', fontWeight: '600', fontSize: '14px' }}>Unable to Load</div>
          </div>
        </div>
      )
    }

    // PDF
    if (content.startsWith('blob:') && (ext === 'pdf' || artifact.type === 'application/pdf')) {
      return (
        <div style={{ width: '100%', minHeight: '100%', display: 'flex', justifyContent: 'center', background: 'var(--code-bg)', padding: '20px' }}>
          <PdfAnnotationViewer
            artifactId={artifact.id}
            fileUrl={content}
          />
        </div>
      )
    }

    // Image
    if (content.startsWith('blob:') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
      return (
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          height: '100%',
          padding: '20px',
          background: 'var(--bg)'
        }}>
          <img
            src={content.startsWith('blob:') ? content : `${API}/api/artifacts/${artifact.id}/preview`}
            alt={filename}
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: '8px' }}
          />
        </div>
      )
    }

    // Code/text with line numbers
    const lines = content.split('\n')
    return (
      <div style={{ display: 'flex', height: '100%', background: 'var(--code-bg)' }}>
        {/* Line numbers */}
        <div style={{
          padding: '16px 0',
          minWidth: '48px',
          textAlign: 'right',
          background: 'var(--code-bg)',
          color: 'var(--muted)',
          fontSize: '12px',
          fontFamily: '"SF Mono", ui-monospace, monospace',
          lineHeight: '1.5',
          userSelect: 'none',
          borderRight: '1px solid var(--border)',
          overflow: 'hidden'
        }}>
          {lines.map((_, i) => <div key={i} style={{ paddingRight: '10px' }}>{i + 1}</div>)}
        </div>
        {/* Code content */}
        <pre style={{
          margin: 0,
          padding: '16px',
          fontSize: '13px',
          fontFamily: '"SF Mono", ui-monospace, monospace',
          lineHeight: '1.5',
          whiteSpace: 'pre',
          color: 'var(--code-text)',
          flex: 1,
          overflow: 'auto'
        }}>
          {content}
        </pre>
      </div>
    )
  }

  // Get artifact height based on type
  const getArtifactHeight = () => {
    if (task.task_type === 'single_artifact') return '60vh'
    if (task.task_type === 'four_way') return '40vh'
    return '50vh'
  }

  return (
    <div style={{ 
      minHeight: '100%',
      padding: '0 32px 32px 32px'
    }}>
      {/* Task Header */}
      <div style={{
        background: 'var(--panel-bg)',
        borderRadius: '20px',
        padding: '32px 36px',
        marginBottom: '28px',
        border: '1px solid var(--border)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '24px' }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
              <div style={{
                width: '52px',
                height: '52px',
                borderRadius: '14px',
                background: taskConfig.gradient,
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                fontWeight: '700',
                boxShadow: `0 4px 12px ${taskConfig.color}40`
              }}>
                {taskConfig.icon}
              </div>
              <div>
                <h1 style={{ 
                  margin: 0, 
                  fontSize: '28px', 
                  fontWeight: '700', 
                  color: 'var(--text)',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.2
                }}>
                  {task.title}
                </h1>
                <div style={{ 
                  fontSize: '14px', 
                  color: 'var(--muted)', 
                  marginTop: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <span style={{
                    padding: '4px 10px',
                    background: `${taskConfig.color}15`,
                    color: taskConfig.color,
                    borderRadius: '6px',
                    fontWeight: '600',
                    fontSize: '12px'
                  }}>
                    {taskConfig.label}
                  </span>
                  <span>{artifacts.length} artifact{artifacts.length !== 1 ? 's' : ''}</span>
                  <span>•</span>
                  <span>{questions.length} question{questions.length !== 1 ? 's' : ''}</span>
                </div>
              </div>
            </div>
            {task.description && (
              <p style={{ 
                margin: 0, 
                color: 'var(--muted)', 
                fontSize: '15px', 
                lineHeight: '1.6',
                marginTop: '16px'
              }}>
                {task.description}
              </p>
            )}
          </div>
          
          {/* Time and Settings badges */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {task.time_limit_minutes && (
              <div style={{
                padding: '10px 16px',
                background: 'var(--danger-bg)',
                color: 'var(--danger)',
                borderRadius: '10px',
                fontSize: '14px',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                ⏱️ {task.time_limit_minutes} min
              </div>
            )}
            {task.is_required && (
              <div style={{
                padding: '10px 16px',
                background: 'var(--info-bg)',
                color: 'var(--primary-text)',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '600'
              }}>
                ✓ Required
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Artifacts Section */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '16px',
          paddingLeft: '4px'
        }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: taskConfig.gradient,
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '16px'
          }}>
            📄
          </div>
          <h2 style={{ 
            margin: 0, 
            fontSize: '20px', 
            fontWeight: '700',
            color: 'var(--text)'
          }}>
            Artifacts
          </h2>
        </div>

        {artifacts.length > 0 ? (
          <div style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.min(columns, 2)}, 1fr)`,
            gap: '20px'
          }}>
            {artifacts.map((artifact, idx) => (
              <div
                key={artifact.id}
                style={{
                  background: 'var(--panel-bg)',
                  borderRadius: '16px',
                  border: activeArtifact === artifact.id 
                    ? `2px solid ${taskConfig.color}` 
                    : '1px solid var(--border)',
                  overflow: 'hidden',
                  height: getArtifactHeight(),
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'all 0.2s ease',
                  boxShadow: activeArtifact === artifact.id 
                    ? `0 0 0 4px ${taskConfig.color}20` 
                    : '0 2px 8px rgba(0,0,0,0.04)'
                }}
                onMouseEnter={() => setActiveArtifact(artifact.id)}
                onMouseLeave={() => setActiveArtifact(null)}
              >
                {/* Artifact Header */}
                <div style={{
                  padding: '14px 18px',
                  background: 'var(--bg)',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  flexShrink: 0
                }}>
                  <div style={{ 
                    background: taskConfig.gradient, 
                    color: 'white',
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '14px',
                    fontWeight: '700'
                  }}>
                    {task.blinded ? '?' : String.fromCharCode(65 + idx)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ 
                      fontWeight: '600', 
                      fontSize: '15px', 
                      color: 'var(--text)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}>
                      {task.blinded ? `Artifact ${String.fromCharCode(65 + idx)}` : (artifact.filename || artifact.title)}
                    </div>
                  </div>
                </div>

                {/* Artifact Content */}
                <div
                  ref={el => scrollRefs.current[idx] = el}
                  onScroll={handleScroll(idx)}
                  style={{ flex: 1, overflow: 'auto' }}
                >
                  {renderArtifactContent(artifact, artifactContents[artifact.id])}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{
            background: 'var(--panel-bg)',
            padding: '64px 32px',
            borderRadius: '16px',
            border: '2px dashed var(--border)',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '48px', marginBottom: '12px', opacity: 0.4 }}>📄</div>
            <div style={{ fontWeight: '600', color: 'var(--text)', fontSize: '16px' }}>No Artifacts</div>
            <div style={{ color: 'var(--muted)', fontSize: '14px', marginTop: '6px' }}>
              Artifacts will appear here during evaluation
            </div>
          </div>
        )}
      </div>

      {/* Instructions Section */}
      {task.instructions && (
        <div style={{
          background: 'var(--panel-bg)',
          borderRadius: '16px',
          border: '1px solid var(--border)',
          padding: '28px 32px',
          marginBottom: '28px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            marginBottom: '18px'
          }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, var(--indigo) 0%, var(--indigo) 100%)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '16px'
            }}>
              📋
            </div>
            <h2 style={{ 
              margin: 0, 
              fontSize: '20px', 
              fontWeight: '700',
              color: 'var(--text)'
            }}>
              Instructions
            </h2>
          </div>
          <div
            style={{ 
              color: 'var(--text)', 
              fontSize: '16px', 
              lineHeight: '1.8',
              whiteSpace: 'pre-wrap'
            }}
            dangerouslySetInnerHTML={{ __html: substituteText(task.instructions) }}
          />
        </div>
      )}

      {/* Questions Section */}
      {questions.length > 0 && (
        <div style={{ marginBottom: '28px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            marginBottom: '20px',
            paddingLeft: '4px'
          }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, var(--purple) 0%, var(--purple) 100%)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '16px'
            }}>
              ❓
            </div>
            <h2 style={{ 
              margin: 0, 
              fontSize: '20px', 
              fontWeight: '700',
              color: 'var(--text)'
            }}>
              Questions
              <span style={{ marginLeft: '10px', fontSize: '14px', fontWeight: '500', color: 'var(--muted)' }}>
                ({questions.length})
              </span>
            </h2>
          </div>

          {/* Question Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {questions.map((q, idx) => {
              const questionType = q.type || 'rating'
              const isRequired = q.is_required !== false

              return (
                <div
                  key={q.id || idx}
                  style={{
                    background: 'var(--panel-bg)',
                    borderRadius: '16px',
                    border: '1px solid var(--border)',
                    padding: '28px 32px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                  }}
                >
                  {/* Question Header */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', marginBottom: '24px' }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      background: taskConfig.gradient,
                      color: 'white',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: '700',
                      fontSize: '16px',
                      flexShrink: 0
                    }}>
                      {idx + 1}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ 
                        fontSize: '17px',
                        fontWeight: '600', 
                        color: 'var(--text)',
                        lineHeight: '1.5'
                      }}>
                        <span dangerouslySetInnerHTML={{ __html: substituteText(q.prompt) }} />
                        {isRequired && <span style={{ color: 'var(--danger)', marginLeft: '6px' }}>*</span>}
                      </div>
                      <div style={{
                        marginTop: '8px',
                        fontSize: '13px',
                        color: 'var(--muted)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px'
                      }}>
                        <span style={{
                          padding: '4px 10px',
                          background: 'var(--bg)',
                          borderRadius: '6px',
                          fontWeight: '500'
                        }}>
                          {questionType === 'rating' && '⭐ Rating Scale'}
                          {questionType === 'multiple_choice' && '🔘 Multiple Choice'}
                          {questionType === 'text' && '📝 Open Response'}
                          {questionType === 'annotation' && '✏️ Annotation'}
                        </span>
                        {q.weight && q.weight !== 1 && <span>Weight: {q.weight}×</span>}
                      </div>
                    </div>
                  </div>

                  {/* Question Input - Based on Type */}
                  <div style={{ paddingLeft: '56px' }}>
                    {/* Rating Scale */}
                    {questionType === 'rating' && (
                      <div>
                        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                          {Array.from({ length: (q.scale_max || 5) - (q.scale_min || 1) + 1 }).map((_, i) => {
                            const value = (q.scale_min || 1) + i
                            const label = q.scale_labels?.[value]
                            return (
                              <button
                                key={i}
                                disabled
                                title={label}
                                style={{
                                  width: '56px',
                                  height: '56px',
                                  borderRadius: '14px',
                                  border: '2px solid var(--border)',
                                  background: 'var(--bg)',
                                  cursor: 'default',
                                  fontWeight: '700',
                                  fontSize: '18px',
                                  color: 'var(--muted)',
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                {value}
                              </button>
                            )
                          })}
                        </div>
                        {q.scale_labels && Object.keys(q.scale_labels).length > 0 && (
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '13px',
                            color: 'var(--muted)',
                            marginTop: '10px',
                            paddingRight: '12px'
                          }}>
                            <span>{q.scale_labels[q.scale_min || 1]}</span>
                            <span>{q.scale_labels[q.scale_max || 5]}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Multiple Choice */}
                    {questionType === 'multiple_choice' && q.options && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {q.options.map((opt: string, i: number) => (
                          <label 
                            key={i} 
                            style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: '14px',
                              padding: '16px 18px',
                              background: 'var(--bg)',
                              borderRadius: '12px',
                              border: '1px solid var(--border)',
                              cursor: 'default'
                            }}
                          >
                            <div style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: q.allow_multiple ? '6px' : '50%',
                              border: '2px solid var(--border)',
                              background: 'var(--panel-bg)',
                              flexShrink: 0
                            }} />
                            <span style={{ color: 'var(--text)', fontSize: '15px' }}>{opt}</span>
                          </label>
                        ))}
                        <div style={{ fontSize: '13px', color: 'var(--muted)', fontStyle: 'italic', marginTop: '4px' }}>
                          {q.allow_multiple ? 'Select all that apply' : 'Select one option'}
                        </div>
                      </div>
                    )}

                    {/* Annotation */}
                    {questionType === 'annotation' && (
                      <div style={{
                        padding: '18px 22px',
                        background: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)',
                        borderRadius: '12px',
                        fontSize: '15px',
                        color: 'var(--warning-text)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '14px',
                        border: '1px solid var(--warning)'
                      }}>
                        <span style={{ fontSize: '22px' }}>✏️</span>
                        <div>
                          <div style={{ fontWeight: '600', marginBottom: '4px' }}>Annotation Required</div>
                          <div style={{ opacity: 0.9 }}>
                            {q.annotation_hint || 'Highlight relevant sections in the artifact above'}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Text Response */}
                    {questionType === 'text' && (
                      <textarea
                        disabled
                        placeholder={q.placeholder || 'Enter your response here...'}
                        rows={4}
                        style={{
                          width: '100%',
                          padding: '16px 18px',
                          border: '1px solid var(--border)',
                          borderRadius: '12px',
                          background: 'var(--bg)',
                          fontSize: '15px',
                          resize: 'vertical',
                          color: 'var(--muted)',
                          fontFamily: 'inherit',
                          lineHeight: '1.6'
                        }}
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* No Questions State */}
      {questions.length === 0 && !task.instructions && (
        <div style={{
          background: 'var(--panel-bg)',
          padding: '64px 32px',
          borderRadius: '16px',
          border: '2px dashed var(--border)',
          textAlign: 'center'
        }}>
          <div style={{ fontSize: '48px', marginBottom: '12px', opacity: 0.4 }}>❓</div>
          <div style={{ fontWeight: '600', color: 'var(--text)', fontSize: '16px' }}>No Questions</div>
          <div style={{ color: 'var(--muted)', fontSize: '14px', marginTop: '6px' }}>
            Add questions to this task to see them here
          </div>
        </div>
      )}

      {/* Task Settings Footer */}
      {(task.randomize_artifacts || task.blinded || task.allow_skip) && (
        <div style={{
          display: 'flex',
          gap: '12px',
          flexWrap: 'wrap',
          padding: '20px 24px',
          background: 'var(--panel-bg)',
          borderRadius: '12px',
          border: '1px solid var(--border)'
        }}>
          {task.randomize_artifacts && (
            <div style={{ padding: '8px 14px', background: 'var(--warning-bg)', color: 'var(--warning-text)', borderRadius: '8px', fontSize: '13px', fontWeight: '600' }}>
              🔀 Artifact order will be randomized
            </div>
          )}
          {task.blinded && (
            <div style={{ padding: '8px 14px', background: 'var(--purple-bg)', color: 'var(--indigo)', borderRadius: '8px', fontSize: '13px', fontWeight: '600' }}>
              🔒 Blinded evaluation - artifact names hidden
            </div>
          )}
          {task.allow_skip && (
            <div style={{ padding: '8px 14px', background: 'var(--success-bg)', color: 'var(--success-text)', borderRadius: '8px', fontSize: '13px', fontWeight: '600' }}>
              ⏭️ This task can be skipped
            </div>
          )}
        </div>
      )}
    </div>
  )
}
