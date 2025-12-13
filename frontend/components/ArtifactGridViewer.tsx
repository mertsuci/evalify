import React, { useState, useEffect, useRef, useCallback } from 'react'
import PdfAnnotationViewer from './PdfAnnotationViewer'

/**
 * ArtifactGridViewer
 * A reusable component for displaying artifacts in a grid layout.
 * Used by both TaskParticipantPreview and TemplateLabBuilder for task editing.
 */

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

export interface Artifact {
  id: number
  title: string
  filename: string
  type: string
  description?: string
}

interface ArtifactGridViewerProps {
  artifacts: Artifact[]
  taskType: 'side_by_side' | 'three_way' | 'four_way' | 'single_artifact' | 'sequential' | 'comparative'
  blinded?: boolean
  externalContents?: { [key: number]: string }
  onLoadArtifactContent?: (artifact: Artifact) => void
  accentColor?: string
  height?: string
  compact?: boolean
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

export default function ArtifactGridViewer({
  artifacts,
  taskType,
  blinded = false,
  externalContents = {},
  onLoadArtifactContent,
  accentColor,
  height,
  compact = false
}: ArtifactGridViewerProps) {
  const [artifactContents, setArtifactContents] = useState<{ [key: number]: string }>(externalContents)
  const [loadingArtifacts, setLoadingArtifacts] = useState<Set<number>>(new Set())
  const [activeArtifact, setActiveArtifact] = useState<number | null>(null)
  const scrollRefs = useRef<(HTMLDivElement | null)[]>([])

  const columns = getGridColumns(taskType)
  const taskConfig = getTaskTypeConfig(taskType)
  const effectiveColor = accentColor || taskConfig.color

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
              borderTopColor: effectiveColor,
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
    if (height) return height
    if (compact) return '300px'
    if (taskType === 'single_artifact') return '60vh'
    if (taskType === 'four_way') return '40vh'
    return '50vh'
  }

  if (artifacts.length === 0) {
    return (
      <div style={{
        background: 'var(--panel-bg)',
        padding: compact ? '32px' : '64px 32px',
        borderRadius: '16px',
        border: '2px dashed var(--border)',
        textAlign: 'center'
      }}>
        <div style={{ fontSize: compact ? '32px' : '48px', marginBottom: '12px', opacity: 0.4 }}>📄</div>
        <div style={{ fontWeight: '600', color: 'var(--text)', fontSize: compact ? '14px' : '16px' }}>No Artifacts</div>
        <div style={{ color: 'var(--muted)', fontSize: compact ? '12px' : '14px', marginTop: '6px' }}>
          Artifacts will appear here during evaluation
        </div>
      </div>
    )
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: `repeat(${Math.min(columns, 2)}, 1fr)`,
      gap: compact ? '12px' : '20px'
    }}>
      {artifacts.map((artifact, idx) => (
        <div
          key={artifact.id}
          style={{
            background: 'var(--panel-bg)',
            borderRadius: compact ? '12px' : '16px',
            border: activeArtifact === artifact.id 
              ? `2px solid ${effectiveColor}` 
              : '1px solid var(--border)',
            overflow: 'hidden',
            height: getArtifactHeight(),
            display: 'flex',
            flexDirection: 'column',
            transition: 'all 0.2s ease',
            boxShadow: activeArtifact === artifact.id 
              ? `0 0 0 4px ${effectiveColor}20` 
              : '0 2px 8px rgba(0,0,0,0.04)'
          }}
          onMouseEnter={() => setActiveArtifact(artifact.id)}
          onMouseLeave={() => setActiveArtifact(null)}
        >
          {/* Artifact Header */}
          <div style={{
            padding: compact ? '10px 14px' : '14px 18px',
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
              width: compact ? '26px' : '30px',
              height: compact ? '26px' : '30px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: compact ? '12px' : '14px',
              fontWeight: '700'
            }}>
              {blinded ? '?' : String.fromCharCode(65 + idx)}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ 
                fontWeight: '600', 
                fontSize: compact ? '13px' : '15px', 
                color: 'var(--text)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}>
                {blinded ? `Artifact ${String.fromCharCode(65 + idx)}` : (artifact.filename || artifact.title)}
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
  )
}
