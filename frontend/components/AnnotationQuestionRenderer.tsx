import React, { useState, useCallback, useEffect, useRef } from 'react'
import { 
  AnnotationColor, 
  ANNOTATION_COLORS, 
  AnnotationEntry, 
  AnnotationHQuestion,
  AnnotationHColorDefinitions,
  AnnotationLocation
} from '../types/templateLab'
import AnnotationCommentPopup, { ColorPaletteSelector, CommentInputModal, FloatingAnnotationToolbar, HighlightToast } from './AnnotationCommentPopup'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Artifact {
  id: number
  title: string
  filename?: string
  file_path?: string
  type?: string
  mime_type?: string
  file_extension?: string
  content?: string
}

interface AnnotationQuestionRendererProps {
  question: AnnotationHQuestion
  artifacts: Artifact[]
  artifactContents?: { [id: number]: string }  // Pre-loaded artifact contents
  annotations: AnnotationEntry[]
  onAnnotationsChange: (annotations: AnnotationEntry[]) => void
  readOnly?: boolean
}

// Helper to determine file type from artifact
function getFileType(artifact: Artifact): 'pdf' | 'code' | 'text' | 'image' | 'unknown' {
  const ext = artifact.file_extension?.toLowerCase() || 
              artifact.filename?.split('.').pop()?.toLowerCase() ||
              artifact.file_path?.split('.').pop()?.toLowerCase() || ''
  
  const mime = artifact.mime_type?.toLowerCase() || ''

  // PDF
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf'

  // Code files
  const codeExtensions = [
    'py', 'java', 'js', 'jsx', 'ts', 'tsx', 'cpp', 'c', 'h', 'hpp',
    'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala', 'r',
    'sql', 'sh', 'bash', 'ps1', 'json', 'xml', 'yaml', 'yml',
    'html', 'css', 'scss', 'less', 'vue', 'svelte'
  ]
  if (codeExtensions.includes(ext)) return 'code'
  if (mime.includes('javascript') || mime.includes('python') || 
      mime.includes('java') || mime.includes('json') ||
      mime.includes('xml') || mime.includes('html')) return 'code'

  // Images
  const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp']
  if (imageExtensions.includes(ext)) return 'image'
  if (mime.startsWith('image/')) return 'image'

  // Text files
  const textExtensions = ['txt', 'md', 'markdown', 'rst', 'log', 'csv']
  if (textExtensions.includes(ext)) return 'text'
  if (mime.startsWith('text/')) return 'text'

  return 'unknown'
}

// Get language for syntax highlighting
function getLanguage(artifact: Artifact): string {
  const ext = artifact.file_extension?.toLowerCase() || 
              artifact.filename?.split('.').pop()?.toLowerCase() || ''
  
  const languageMap: { [key: string]: string } = {
    'py': 'python',
    'js': 'javascript',
    'jsx': 'javascript',
    'ts': 'typescript',
    'tsx': 'typescript',
    'java': 'java',
    'cpp': 'cpp',
    'c': 'c',
    'h': 'c',
    'hpp': 'cpp',
    'cs': 'csharp',
    'go': 'go',
    'rs': 'rust',
    'rb': 'ruby',
    'php': 'php',
    'swift': 'swift',
    'kt': 'kotlin',
    'scala': 'scala',
    'r': 'r',
    'sql': 'sql',
    'sh': 'shell',
    'bash': 'shell',
    'ps1': 'powershell',
    'json': 'json',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml',
    'html': 'html',
    'css': 'css',
    'scss': 'scss',
    'less': 'less',
    'md': 'markdown',
    'markdown': 'markdown'
  }

  return languageMap[ext] || 'plaintext'
}

export default function AnnotationQuestionRenderer({
  question,
  artifacts = [],
  artifactContents: preloadedContents,
  annotations = [],
  onAnnotationsChange,
  readOnly = false
}: AnnotationQuestionRendererProps) {
  const [selectedArtifactId, setSelectedArtifactId] = useState<number | null>(
    artifacts && artifacts.length > 0 ? artifacts[0].id : null
  )
  const [artifactContent, setArtifactContent] = useState<string | null>(null)
  const [loadingContent, setLoadingContent] = useState(false)
  const [selectedColor, setSelectedColor] = useState<AnnotationColor>('red')
  const [showCommentModal, setShowCommentModal] = useState(false)
  const [pendingAnnotation, setPendingAnnotation] = useState<Partial<AnnotationEntry> | null>(null)
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null)
  const [hoveredAnnotation, setHoveredAnnotation] = useState<AnnotationEntry | null>(null)
  const [popupPosition, setPopupPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 })

  const selectedArtifact = artifacts.find(a => a.id === selectedArtifactId)
  const fileType = selectedArtifact ? getFileType(selectedArtifact) : 'unknown'
  const artifactAnnotations = annotations.filter(a => a.artifact_id === selectedArtifactId)
  
  const allowedColors = question.validation?.allowed_colors || ['red', 'yellow', 'green', 'blue', 'purple']
  const requireComments = question.validation?.require_comments !== false

  // Use pre-loaded content if available, otherwise fetch
  useEffect(() => {
    if (!selectedArtifact) return
    
    // Check if pre-loaded content is available
    if (preloadedContents && preloadedContents[selectedArtifact.id]) {
      setArtifactContent(preloadedContents[selectedArtifact.id])
      setLoadingContent(false)
      return
    }

    // For code and text files, we need to fetch the content
    if (fileType === 'code' || fileType === 'text') {
      const fetchContent = async () => {
        setLoadingContent(true)
        try {
          const token = localStorage.getItem('userId') || ''
          // Use preview endpoint - returns actual file content inline (not ZIP)
          const res = await fetch(`${API}/api/artifacts/${selectedArtifact.id}/preview`, {
            headers: token ? { 'X-User-Id': token } : {}
          })
          if (res.ok) {
            const contentType = res.headers.get('Content-Type') || ''
            if (contentType.includes('json')) {
              const data = await res.json()
              setArtifactContent(data.content || '')
            } else {
              const text = await res.text()
              setArtifactContent(text)
            }
          } else {
            console.error('Failed to fetch artifact preview:', res.status, res.statusText)
            setArtifactContent(null)
          }
        } catch (err) {
          console.error('Failed to load artifact content:', err)
          setArtifactContent(null)
        } finally {
          setLoadingContent(false)
        }
      }
      fetchContent()
    } else {
      // For PDF/image, content will be loaded by their respective viewers
      setArtifactContent(preloadedContents?.[selectedArtifact.id] || null)
      setLoadingContent(false)
    }
  }, [selectedArtifact, fileType, preloadedContents])

  // Generate unique annotation ID
  const generateAnnotationId = () => {
    return `ann_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  // Add a new annotation (opens comment modal)
  const addAnnotation = useCallback((location: AnnotationLocation, selectedText?: string) => {
    setPendingAnnotation({
      annotation_id: generateAnnotationId(),
      artifact_id: selectedArtifactId!,
      color: selectedColor,
      location,
      created_at: new Date().toISOString()
    })
    setShowCommentModal(true)
  }, [selectedArtifactId, selectedColor])

  // Quick highlight - instantly save annotation without comment modal
  const quickHighlight = useCallback((location: AnnotationLocation, selectedText: string, color: AnnotationColor) => {
    const newAnnotation: AnnotationEntry = {
      annotation_id: generateAnnotationId(),
      artifact_id: selectedArtifactId!,
      color,
      location,
      comment: '', // Empty comment for quick highlights
      created_at: new Date().toISOString()
    }
    onAnnotationsChange([...annotations, newAnnotation])
  }, [selectedArtifactId, annotations, onAnnotationsChange])

  // Save annotation with comment
  const saveAnnotation = useCallback((comment: string) => {
    if (!pendingAnnotation) return

    const newAnnotation: AnnotationEntry = {
      ...pendingAnnotation,
      comment
    } as AnnotationEntry

    if (editingAnnotationId) {
      // Update existing
      onAnnotationsChange(
        annotations.map(a => a.annotation_id === editingAnnotationId 
          ? { ...newAnnotation, annotation_id: editingAnnotationId, updated_at: new Date().toISOString() }
          : a
        )
      )
    } else {
      // Add new
      onAnnotationsChange([...annotations, newAnnotation])
    }

    setShowCommentModal(false)
    setPendingAnnotation(null)
    setEditingAnnotationId(null)
  }, [pendingAnnotation, editingAnnotationId, annotations, onAnnotationsChange])

  // Edit an annotation
  const editAnnotation = useCallback((annotationId: string) => {
    const annotation = annotations.find(a => a.annotation_id === annotationId)
    if (!annotation) return

    setEditingAnnotationId(annotationId)
    setPendingAnnotation(annotation)
    setSelectedColor(annotation.color)
    setShowCommentModal(true)
    setHoveredAnnotation(null)
  }, [annotations])

  // Delete an annotation
  const deleteAnnotation = useCallback((annotationId: string) => {
    if (!confirm('Are you sure you want to delete this annotation?')) return
    onAnnotationsChange(annotations.filter(a => a.annotation_id !== annotationId))
    setHoveredAnnotation(null)
  }, [annotations, onAnnotationsChange])

  // Show annotation popup on hover
  const handleAnnotationHover = (annotation: AnnotationEntry, event: React.MouseEvent) => {
    setHoveredAnnotation(annotation)
    setPopupPosition({ x: event.clientX + 10, y: event.clientY + 10 })
  }

  // Validate annotations against question requirements
  const validationStatus = {
    minMet: !question.validation?.min_highlights || 
            annotations.length >= question.validation.min_highlights,
    maxMet: !question.validation?.max_highlights || 
            question.validation.max_highlights === 0 ||
            annotations.length <= question.validation.max_highlights
  }

  return (
    <div style={{
      border: '1px solid var(--border)',
      borderRadius: '12px',
      overflow: 'hidden',
      background: 'var(--panel-bg)'
    }}>
      {/* Header with artifact tabs */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '1px solid var(--border)',
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.05) 0%, rgba(59, 130, 246, 0.05) 100%)'
      }}>
        <div style={{ 
          fontSize: '14px', 
          fontWeight: '600', 
          color: 'var(--text)',
          marginBottom: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          🎨 {question.prompt}
        </div>

        {/* Artifact tabs */}
        {artifacts.length > 1 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {artifacts.map(artifact => (
              <button
                key={artifact.id}
                onClick={() => setSelectedArtifactId(artifact.id)}
                style={{
                  padding: '8px 14px',
                  background: selectedArtifactId === artifact.id 
                    ? 'var(--primary)' 
                    : 'var(--bg)',
                  color: selectedArtifactId === artifact.id 
                    ? 'white' 
                    : 'var(--text)',
                  border: '1px solid',
                  borderColor: selectedArtifactId === artifact.id 
                    ? 'var(--primary)' 
                    : 'var(--border)',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: '500',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {getFileTypeIcon(getFileType(artifact))}
                {artifact.filename || artifact.title}
                <span style={{
                  padding: '2px 6px',
                  background: selectedArtifactId === artifact.id 
                    ? 'rgba(255,255,255,0.2)' 
                    : 'var(--primary-bg)',
                  borderRadius: '4px',
                  fontSize: '11px'
                }}>
                  {annotations.filter(a => a.artifact_id === artifact.id).length}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Color palette (non-readonly mode) */}
        {!readOnly && (
          <div style={{ 
            marginTop: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}>
            <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Highlight color:</span>
            <ColorPaletteSelector
              selectedColor={selectedColor}
              onColorSelect={setSelectedColor}
              allowedColors={allowedColors}
              customDefinitions={question.color_definitions}
            />
          </div>
        )}
      </div>

      {/* Artifact Viewer Area */}
      <div style={{ 
        minHeight: '400px', 
        maxHeight: '600px',
        overflow: 'auto',
        position: 'relative'
      }}>
        {!selectedArtifact ? (
          <div style={{ 
            padding: '60px', 
            textAlign: 'center', 
            color: 'var(--muted)' 
          }}>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>📄</div>
            <div>No artifact selected</div>
          </div>
        ) : loadingContent ? (
          <div style={{ 
            padding: '60px', 
            textAlign: 'center', 
            color: 'var(--muted)' 
          }}>
            <div style={{ fontSize: '24px', marginBottom: '12px' }}>⏳</div>
            <div>Loading content...</div>
          </div>
        ) : fileType === 'code' ? (
          <CodeAnnotationView
            content={artifactContent || ''}
            language={getLanguage(selectedArtifact)}
            annotations={artifactAnnotations}
            selectedColor={selectedColor}
            allowedColors={allowedColors}
            colorDefinitions={question.color_definitions}
            onAddAnnotation={!readOnly ? addAnnotation : undefined}
            onQuickHighlight={!readOnly ? quickHighlight : undefined}
            onAnnotationHover={handleAnnotationHover}
            onAnnotationLeave={() => setHoveredAnnotation(null)}
          />
        ) : fileType === 'text' ? (
          <TextAnnotationView
            content={artifactContent || ''}
            annotations={artifactAnnotations}
            selectedColor={selectedColor}
            allowedColors={allowedColors}
            colorDefinitions={question.color_definitions}
            onAddAnnotation={!readOnly ? addAnnotation : undefined}
            onQuickHighlight={!readOnly ? quickHighlight : undefined}
            onAnnotationHover={handleAnnotationHover}
            onAnnotationLeave={() => setHoveredAnnotation(null)}
          />
        ) : fileType === 'pdf' ? (
          <PdfAnnotationView
            artifactId={selectedArtifact.id}
            annotations={artifactAnnotations}
            selectedColor={selectedColor}
            onAddAnnotation={!readOnly ? addAnnotation : undefined}
            onAnnotationHover={handleAnnotationHover}
            onAnnotationLeave={() => setHoveredAnnotation(null)}
          />
        ) : fileType === 'image' ? (
          <ImageAnnotationView
            artifactId={selectedArtifact.id}
            artifactFilename={selectedArtifact.filename || selectedArtifact.title}
            annotations={artifactAnnotations}
            selectedColor={selectedColor}
            onAddAnnotation={!readOnly ? addAnnotation : undefined}
            onAnnotationHover={handleAnnotationHover}
            onAnnotationLeave={() => setHoveredAnnotation(null)}
          />
        ) : (
          <div style={{ 
            padding: '40px', 
            textAlign: 'center', 
            color: 'var(--muted)',
            background: 'var(--bg)' 
          }}>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>❓</div>
            <div style={{ fontWeight: '600', marginBottom: '8px' }}>Unknown File Type</div>
            <div style={{ fontSize: '13px' }}>
              This file type is not yet supported for annotation
            </div>
          </div>
        )}
      </div>

      {/* Annotation Summary */}
      <div style={{
        padding: '16px 20px',
        borderTop: '1px solid var(--border)',
        background: 'var(--bg)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span style={{ 
            fontSize: '14px', 
            fontWeight: '600',
            color: 'var(--text)'
          }}>
            {annotations.length} annotation{annotations.length !== 1 ? 's' : ''}
          </span>

          {/* Color breakdown */}
          <div style={{ display: 'flex', gap: '8px' }}>
            {allowedColors.map(color => {
              const count = annotations.filter(a => a.color === color).length
              if (count === 0) return null
              return (
                <span
                  key={color}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 8px',
                    background: `${ANNOTATION_COLORS[color].hex}20`,
                    borderRadius: '4px',
                    fontSize: '12px'
                  }}
                >
                  <span style={{
                    width: '10px',
                    height: '10px',
                    background: ANNOTATION_COLORS[color].hex,
                    borderRadius: '2px'
                  }} />
                  {count}
                </span>
              )
            })}
          </div>
        </div>

        {/* Validation status */}
        <div style={{ fontSize: '12px' }}>
          {question.validation?.min_highlights && (
            <span style={{
              color: validationStatus.minMet ? 'var(--success)' : 'var(--warning)',
              marginRight: '12px'
            }}>
              {validationStatus.minMet ? '✓' : '!'} Min: {question.validation.min_highlights}
            </span>
          )}
          {question.validation?.max_highlights && question.validation.max_highlights > 0 && (
            <span style={{
              color: validationStatus.maxMet ? 'var(--success)' : 'var(--danger)'
            }}>
              {validationStatus.maxMet ? '✓' : '!'} Max: {question.validation.max_highlights}
            </span>
          )}
        </div>
      </div>

      {/* Comment Input Modal */}
      <CommentInputModal
        isOpen={showCommentModal}
        initialComment={editingAnnotationId 
          ? annotations.find(a => a.annotation_id === editingAnnotationId)?.comment || ''
          : ''
        }
        selectedColor={selectedColor}
        allowedColors={allowedColors}
        customDefinitions={question.color_definitions}
        requireComment={requireComments}
        onColorChange={setSelectedColor}
        onSave={saveAnnotation}
        onCancel={() => {
          setShowCommentModal(false)
          setPendingAnnotation(null)
          setEditingAnnotationId(null)
        }}
      />

      {/* Annotation Popup */}
      {hoveredAnnotation && (
        <AnnotationCommentPopup
          annotation={hoveredAnnotation}
          position={popupPosition}
          onEdit={!readOnly ? editAnnotation : undefined}
          onDelete={!readOnly ? deleteAnnotation : undefined}
          onClose={() => setHoveredAnnotation(null)}
          customColorDefinitions={question.color_definitions}
          readOnly={readOnly}
        />
      )}
    </div>
  )
}

// Helper to get file type icon
function getFileTypeIcon(fileType: string): string {
  switch (fileType) {
    case 'pdf': return '📄'
    case 'code': return '💻'
    case 'text': return '📝'
    case 'image': return '🖼️'
    default: return '📁'
  }
}

// Code Annotation View - Premium text selection with Kindle-style toolbar
interface CodeAnnotationViewProps {
  content: string
  language: string
  annotations: AnnotationEntry[]
  selectedColor: AnnotationColor
  allowedColors?: AnnotationColor[]
  colorDefinitions?: AnnotationHColorDefinitions
  onAddAnnotation?: (location: AnnotationLocation, selectedText?: string) => void
  onQuickHighlight?: (location: AnnotationLocation, selectedText: string, color: AnnotationColor) => void
  onAnnotationHover: (annotation: AnnotationEntry, event: React.MouseEvent) => void
  onAnnotationLeave: () => void
}

function CodeAnnotationView({
  content,
  language,
  annotations,
  selectedColor,
  allowedColors = ['yellow', 'red', 'green', 'blue', 'purple'],
  colorDefinitions,
  onAddAnnotation,
  onQuickHighlight,
  onAnnotationHover,
  onAnnotationLeave
}: CodeAnnotationViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [showToolbar, setShowToolbar] = useState(false)
  const [toolbarPosition, setToolbarPosition] = useState({ x: 0, y: 0 })
  const [currentSelection, setCurrentSelection] = useState<{
    text: string
    charStart: number
    charEnd: number
    lineStart: number
    lineEnd: number
  } | null>(null)
  const [activeColor, setActiveColor] = useState<AnnotationColor>(selectedColor)
  const [showToast, setShowToast] = useState<{ color: AnnotationColor; text: string } | null>(null)

  // Update active color when parent changes
  useEffect(() => {
    setActiveColor(selectedColor)
  }, [selectedColor])

  // Calculate line number from character offset
  const getLineFromOffset = (offset: number): number => {
    let charCount = 0
    const lines = content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      charCount += lines[i].length + 1 // +1 for newline
      if (charCount > offset) return i + 1
    }
    return lines.length
  }

  // Handle text selection with floating toolbar
  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    if (!onAddAnnotation) return

    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) {
      setShowToolbar(false)
      setCurrentSelection(null)
      return
    }

    const selectedText = selection.toString()
    if (!selectedText.trim()) {
      setShowToolbar(false)
      setCurrentSelection(null)
      return
    }

    // Get selection range relative to container
    const range = selection.getRangeAt(0)
    
    // Check if selection is within our container
    if (!containerRef.current?.contains(range.commonAncestorContainer)) {
      return
    }

    // Calculate character offsets
    const preSelectionRange = range.cloneRange()
    preSelectionRange.selectNodeContents(containerRef.current!)
    preSelectionRange.setEnd(range.startContainer, range.startOffset)
    const charStart = preSelectionRange.toString().length
    const charEnd = charStart + selectedText.length

    // Calculate line numbers
    const lineStart = getLineFromOffset(charStart)
    const lineEnd = getLineFromOffset(charEnd - 1)

    // Get selection rectangle for toolbar position
    const rect = range.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const topY = rect.top

    setCurrentSelection({
      text: selectedText,
      charStart,
      charEnd,
      lineStart,
      lineEnd
    })
    setToolbarPosition({ x: centerX, y: topY })
    setShowToolbar(true)
  }, [onAddAnnotation, content])

  // Quick highlight without note
  const handleQuickHighlight = useCallback(() => {
    if (!currentSelection || !onAddAnnotation) return

    const location: AnnotationLocation = {
      file_type: 'code' as const,
      start_line: currentSelection.lineStart,
      end_line: currentSelection.lineEnd,
      char_start: currentSelection.charStart,
      char_end: currentSelection.charEnd,
      preview: currentSelection.text.slice(0, 100)
    }

    // If quick highlight handler exists, use it
    if (onQuickHighlight) {
      onQuickHighlight(location, currentSelection.text, activeColor)
    } else {
      // Fall back to regular add with empty comment
      onAddAnnotation(location, currentSelection.text)
    }

    // Show toast
    setShowToast({ color: activeColor, text: currentSelection.text })
    setTimeout(() => setShowToast(null), 2500)

    // Clear selection
    window.getSelection()?.removeAllRanges()
    setShowToolbar(false)
    setCurrentSelection(null)
  }, [currentSelection, onAddAnnotation, onQuickHighlight, activeColor])

  // Add note (opens comment modal)
  const handleAddNote = useCallback(() => {
    if (!currentSelection || !onAddAnnotation) return

    const location: AnnotationLocation = {
      file_type: 'code' as const,
      start_line: currentSelection.lineStart,
      end_line: currentSelection.lineEnd,
      char_start: currentSelection.charStart,
      char_end: currentSelection.charEnd,
      preview: currentSelection.text.slice(0, 100)
    }

    onAddAnnotation(location, currentSelection.text)

    // Clear selection
    window.getSelection()?.removeAllRanges()
    setShowToolbar(false)
    setCurrentSelection(null)
  }, [currentSelection, onAddAnnotation])

  // Close toolbar
  const handleCloseToolbar = useCallback(() => {
    window.getSelection()?.removeAllRanges()
    setShowToolbar(false)
    setCurrentSelection(null)
  }, [])

  // Render content with highlights
  const renderHighlightedContent = () => {
    if (annotations.length === 0) {
      return renderCodeLines(content, [])
    }

    // Get code annotations with character positions
    const codeAnnotations = annotations
      .filter(a => a.location.file_type === 'code')
      .map(a => ({
        ...a,
        charStart: (a.location as any).char_start,
        charEnd: (a.location as any).char_end,
        startLine: (a.location as any).start_line,
        endLine: (a.location as any).end_line
      }))
      .filter(a => a.charStart !== undefined && a.charEnd !== undefined)
      .sort((a, b) => a.charStart - b.charStart)

    return renderCodeLines(content, codeAnnotations)
  }

  // Render code with line numbers and inline highlights
  const renderCodeLines = (code: string, highlights: any[]) => {
    const lines = code.split('\n')
    let charOffset = 0

    return lines.map((line, idx) => {
      const lineNum = idx + 1
      const lineStart = charOffset
      const lineEnd = charOffset + line.length
      charOffset += line.length + 1 // +1 for newline

      // Find highlights that affect this line
      const lineHighlights = highlights.filter(h => 
        (h.charStart >= lineStart && h.charStart < lineEnd) ||
        (h.charEnd > lineStart && h.charEnd <= lineEnd) ||
        (h.charStart < lineStart && h.charEnd > lineEnd)
      )

      // Check for line-based annotations (legacy support)
      const lineLevelAnnotations = annotations.filter(a => {
        if (a.location.file_type !== 'code') return false
        const loc = a.location as any
        // Only use line-based if no char positions
        if (loc.char_start !== undefined) return false
        return lineNum >= loc.start_line && lineNum <= loc.end_line
      })

      const hasLineLevelHighlight = lineLevelAnnotations.length > 0
      const primaryLineAnnotation = lineLevelAnnotations[0]

      return (
        <div
          key={lineNum}
          style={{
            display: 'flex',
            minHeight: '22px',
            background: hasLineLevelHighlight && !lineHighlights.length
              ? `${ANNOTATION_COLORS[primaryLineAnnotation.color].hex}20`
              : 'transparent',
            borderLeft: hasLineLevelHighlight && !lineHighlights.length
              ? `3px solid ${ANNOTATION_COLORS[primaryLineAnnotation.color].hex}`
              : '3px solid transparent',
            transition: 'background 0.15s'
          }}
          onMouseEnter={(e) => {
            if (primaryLineAnnotation && !lineHighlights.length) {
              onAnnotationHover(primaryLineAnnotation, e)
            }
          }}
          onMouseLeave={() => {
            if (primaryLineAnnotation && !lineHighlights.length) {
              onAnnotationLeave()
            }
          }}
        >
          {/* Line number gutter */}
          <span style={{
            width: '48px',
            padding: '0 12px 0 8px',
            textAlign: 'right',
            color: '#6e7681',
            fontSize: '12px',
            userSelect: 'none',
            flexShrink: 0,
            borderRight: '1px solid #30363d',
            background: 'rgba(0,0,0,0.2)'
          }}>
            {lineNum}
          </span>

          {/* Code content with inline highlights */}
          <pre style={{
            margin: 0,
            padding: '0 16px',
            flex: 1,
            whiteSpace: 'pre',
            overflow: 'visible',
            fontFamily: '"Fira Code", "JetBrains Mono", Monaco, Menlo, monospace',
            fontSize: '13px',
            lineHeight: '22px'
          }}>
            {renderLineWithHighlights(line, lineStart, lineHighlights)}
          </pre>
        </div>
      )
    })
  }

  // Render a single line with inline character-level highlights
  const renderLineWithHighlights = (line: string, lineOffset: number, highlights: any[]) => {
    if (highlights.length === 0) {
      return <span>{line || ' '}</span>
    }

    const elements: JSX.Element[] = []
    let currentPos = 0

    // Sort highlights by start position
    const sortedHighlights = highlights.sort((a, b) => a.charStart - b.charStart)

    sortedHighlights.forEach((highlight, idx) => {
      const relativeStart = Math.max(0, highlight.charStart - lineOffset)
      const relativeEnd = Math.min(line.length, highlight.charEnd - lineOffset)

      // Skip if highlight doesn't actually touch this line's content
      if (relativeStart >= line.length || relativeEnd <= 0) return

      // Add un-highlighted text before this highlight
      if (relativeStart > currentPos) {
        elements.push(
          <span key={`text-${idx}-before`}>{line.slice(currentPos, relativeStart)}</span>
        )
      }

      // Add highlighted text
      const highlightedText = line.slice(Math.max(0, relativeStart), Math.min(line.length, relativeEnd))
      elements.push(
        <span
          key={`highlight-${highlight.annotation_id}`}
          style={{
            background: `${ANNOTATION_COLORS[highlight.color].hex}40`,
            borderRadius: '2px',
            padding: '1px 0',
            borderBottom: `2px solid ${ANNOTATION_COLORS[highlight.color].hex}`,
            cursor: 'pointer',
            transition: 'all 0.15s'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = `${ANNOTATION_COLORS[highlight.color].hex}60`
            onAnnotationHover(highlight, e)
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = `${ANNOTATION_COLORS[highlight.color].hex}40`
            onAnnotationLeave()
          }}
        >
          {highlightedText}
        </span>
      )

      currentPos = Math.max(currentPos, relativeEnd)
    })

    // Add remaining text
    if (currentPos < line.length) {
      elements.push(
        <span key="text-end">{line.slice(currentPos)}</span>
      )
    }

    return elements.length > 0 ? <>{elements}</> : <span>{line || ' '}</span>
  }

  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        style={{
          fontFamily: '"Fira Code", "JetBrains Mono", Monaco, Menlo, monospace',
          fontSize: '13px',
          lineHeight: '22px',
          background: 'linear-gradient(180deg, #0d1117 0%, #161b22 100%)',
          color: '#c9d1d9',
          overflow: 'auto',
          cursor: onAddAnnotation ? 'text' : 'default',
          userSelect: onAddAnnotation ? 'text' : 'none',
          borderRadius: '0 0 8px 8px'
        }}
      >
        {/* Header bar */}
        <div style={{
          padding: '8px 16px',
          background: 'rgba(0,0,0,0.3)',
          borderBottom: '1px solid #30363d',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '12px',
          color: '#8b949e'
        }}>
          <span style={{ 
            padding: '2px 8px', 
            background: '#21262d', 
            borderRadius: '4px',
            fontWeight: '500'
          }}>
            {language}
          </span>
          <span style={{ marginLeft: 'auto' }}>
            {onAddAnnotation ? '💡 Select text to highlight' : ''}
          </span>
        </div>

        {/* Code content */}
        <div style={{ padding: '8px 0' }}>
          {renderHighlightedContent()}
        </div>
      </div>

      {/* Floating toolbar */}
      {showToolbar && currentSelection && onAddAnnotation && (
        <FloatingAnnotationToolbar
          position={toolbarPosition}
          selectedText={currentSelection.text}
          selectedColor={activeColor}
          allowedColors={allowedColors}
          customDefinitions={colorDefinitions}
          onColorSelect={setActiveColor}
          onHighlight={handleQuickHighlight}
          onAddNote={handleAddNote}
          onClose={handleCloseToolbar}
        />
      )}

      {/* Toast notification */}
      {showToast && (
        <HighlightToast
          color={showToast.color}
          text={showToast.text}
        />
      )}
    </div>
  )
}

// Text Annotation View - Premium Kindle-style text highlighting
interface TextAnnotationViewProps {
  content: string
  annotations: AnnotationEntry[]
  selectedColor: AnnotationColor
  allowedColors?: AnnotationColor[]
  colorDefinitions?: AnnotationHColorDefinitions
  onAddAnnotation?: (location: AnnotationLocation, selectedText?: string) => void
  onQuickHighlight?: (location: AnnotationLocation, selectedText: string, color: AnnotationColor) => void
  onAnnotationHover: (annotation: AnnotationEntry, event: React.MouseEvent) => void
  onAnnotationLeave: () => void
}

function TextAnnotationView({
  content,
  annotations,
  selectedColor,
  allowedColors = ['yellow', 'red', 'green', 'blue', 'purple'],
  colorDefinitions,
  onAddAnnotation,
  onQuickHighlight,
  onAnnotationHover,
  onAnnotationLeave
}: TextAnnotationViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [showToolbar, setShowToolbar] = useState(false)
  const [toolbarPosition, setToolbarPosition] = useState({ x: 0, y: 0 })
  const [currentSelection, setCurrentSelection] = useState<{
    text: string
    charStart: number
    charEnd: number
  } | null>(null)
  const [activeColor, setActiveColor] = useState<AnnotationColor>(selectedColor)
  const [showToast, setShowToast] = useState<{ color: AnnotationColor; text: string } | null>(null)

  // Update active color when parent changes
  useEffect(() => {
    setActiveColor(selectedColor)
  }, [selectedColor])

  // Handle text selection with floating toolbar
  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    if (!onAddAnnotation) return

    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) {
      setShowToolbar(false)
      setCurrentSelection(null)
      return
    }

    const selectedText = selection.toString()
    if (!selectedText.trim()) {
      setShowToolbar(false)
      setCurrentSelection(null)
      return
    }

    // Get selection range relative to container
    const range = selection.getRangeAt(0)
    
    // Check if selection is within our container
    if (!containerRef.current?.contains(range.commonAncestorContainer)) {
      return
    }

    // Calculate character offsets
    const preSelectionRange = range.cloneRange()
    preSelectionRange.selectNodeContents(containerRef.current!)
    preSelectionRange.setEnd(range.startContainer, range.startOffset)
    const charStart = preSelectionRange.toString().length
    const charEnd = charStart + selectedText.length

    // Get selection rectangle for toolbar position
    const rect = range.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const topY = rect.top

    setCurrentSelection({
      text: selectedText,
      charStart,
      charEnd
    })
    setToolbarPosition({ x: centerX, y: topY })
    setShowToolbar(true)
  }, [onAddAnnotation])

  // Quick highlight without note
  const handleQuickHighlight = useCallback(() => {
    if (!currentSelection || !onAddAnnotation) return

    const location: AnnotationLocation = {
      file_type: 'text',
      char_start: currentSelection.charStart,
      char_end: currentSelection.charEnd,
      preview: currentSelection.text.slice(0, 100)
    }

    // If quick highlight handler exists, use it
    if (onQuickHighlight) {
      onQuickHighlight(location, currentSelection.text, activeColor)
    } else {
      // Fall back to regular add
      onAddAnnotation(location, currentSelection.text)
    }

    // Show toast
    setShowToast({ color: activeColor, text: currentSelection.text })
    setTimeout(() => setShowToast(null), 2500)

    // Clear selection
    window.getSelection()?.removeAllRanges()
    setShowToolbar(false)
    setCurrentSelection(null)
  }, [currentSelection, onAddAnnotation, onQuickHighlight, activeColor])

  // Add note (opens comment modal)
  const handleAddNote = useCallback(() => {
    if (!currentSelection || !onAddAnnotation) return

    const location: AnnotationLocation = {
      file_type: 'text',
      char_start: currentSelection.charStart,
      char_end: currentSelection.charEnd,
      preview: currentSelection.text.slice(0, 100)
    }

    onAddAnnotation(location, currentSelection.text)

    // Clear selection
    window.getSelection()?.removeAllRanges()
    setShowToolbar(false)
    setCurrentSelection(null)
  }, [currentSelection, onAddAnnotation])

  // Close toolbar
  const handleCloseToolbar = useCallback(() => {
    window.getSelection()?.removeAllRanges()
    setShowToolbar(false)
    setCurrentSelection(null)
  }, [])

  // Render content with annotation highlights
  const renderContent = () => {
    if (annotations.length === 0) {
      return <span>{content}</span>
    }

    // Sort annotations by position
    const textAnnotations = annotations
      .filter(a => a.location.file_type === 'text')
      .map(a => ({
        ...a,
        start: (a.location as any).char_start,
        end: (a.location as any).char_end
      }))
      .sort((a, b) => a.start - b.start)

    const elements: JSX.Element[] = []
    let lastEnd = 0

    textAnnotations.forEach((ann, idx) => {
      // Add non-highlighted text before this annotation
      if (ann.start > lastEnd) {
        elements.push(
          <span key={`text-${idx}`}>{content.slice(lastEnd, ann.start)}</span>
        )
      }

      // Add highlighted text with premium styling
      elements.push(
        <span
          key={`ann-${ann.annotation_id}`}
          style={{
            background: `linear-gradient(180deg, ${ANNOTATION_COLORS[ann.color].hex}35 0%, ${ANNOTATION_COLORS[ann.color].hex}25 100%)`,
            borderRadius: '3px',
            padding: '2px 1px',
            borderBottom: `2px solid ${ANNOTATION_COLORS[ann.color].hex}`,
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = `linear-gradient(180deg, ${ANNOTATION_COLORS[ann.color].hex}50 0%, ${ANNOTATION_COLORS[ann.color].hex}40 100%)`
            onAnnotationHover(ann, e)
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = `linear-gradient(180deg, ${ANNOTATION_COLORS[ann.color].hex}35 0%, ${ANNOTATION_COLORS[ann.color].hex}25 100%)`
            onAnnotationLeave()
          }}
        >
          {content.slice(ann.start, ann.end)}
        </span>
      )

      lastEnd = ann.end
    })

    // Add remaining text
    if (lastEnd < content.length) {
      elements.push(
        <span key="text-end">{content.slice(lastEnd)}</span>
      )
    }

    return <>{elements}</>
  }

  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        style={{
          padding: '32px 40px',
          fontSize: '16px',
          lineHeight: '1.9',
          color: 'var(--text)',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          cursor: onAddAnnotation ? 'text' : 'default',
          userSelect: onAddAnnotation ? 'text' : 'none',
          fontFamily: '"Georgia", "Cambria", "Times New Roman", serif',
          background: 'linear-gradient(180deg, var(--bg) 0%, var(--panel-bg) 100%)',
          letterSpacing: '0.01em'
        }}
      >
        {renderContent()}
      </div>

      {/* Floating toolbar */}
      {showToolbar && currentSelection && onAddAnnotation && (
        <FloatingAnnotationToolbar
          position={toolbarPosition}
          selectedText={currentSelection.text}
          selectedColor={activeColor}
          allowedColors={allowedColors}
          customDefinitions={colorDefinitions}
          onColorSelect={setActiveColor}
          onHighlight={handleQuickHighlight}
          onAddNote={handleAddNote}
          onClose={handleCloseToolbar}
        />
      )}

      {/* Toast notification */}
      {showToast && (
        <HighlightToast
          color={showToast.color}
          text={showToast.text}
        />
      )}
    </div>
  )
}

// PDF Annotation View - Uses region-based highlighting with semantic colors
interface PdfAnnotationViewProps {
  artifactId: number
  annotations: AnnotationEntry[]
  selectedColor: AnnotationColor
  onAddAnnotation?: (location: AnnotationLocation, selectedText?: string) => void
  onAnnotationHover: (annotation: AnnotationEntry, event: React.MouseEvent) => void
  onAnnotationLeave: () => void
}

function PdfAnnotationView({
  artifactId,
  annotations,
  selectedColor,
  onAddAnnotation,
  onAnnotationHover,
  onAnnotationLeave
}: PdfAnnotationViewProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [numPages, setNumPages] = useState(1)
  const [isDrawing, setIsDrawing] = useState(false)
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null)
  const [drawEnd, setDrawEnd] = useState<{ x: number; y: number } | null>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState({ width: 600, height: 800 })

  const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  // Fetch PDF URL - use preview endpoint (not download which returns ZIP)
  useEffect(() => {
    const fetchPdf = async () => {
      setLoading(true)
      try {
        const token = localStorage.getItem('userId') || ''
        // Use preview endpoint - returns actual file content inline
        const res = await fetch(`${API}/api/artifacts/${artifactId}/preview`, {
          headers: token ? { 'X-User-Id': token } : {}
        })
        if (res.ok) {
          const contentType = res.headers.get('Content-Type') || ''
          // Only accept PDF content
          if (contentType.includes('pdf') || contentType.includes('application/pdf')) {
            const blob = await res.blob()
            setPdfUrl(URL.createObjectURL(blob))
          } else {
            console.warn('Preview did not return PDF, got:', contentType)
            // Try to get blob anyway for non-PDF responses
            const blob = await res.blob()
            setPdfUrl(URL.createObjectURL(blob))
          }
        } else {
          console.error('Failed to fetch PDF preview:', res.status)
        }
      } catch (err) {
        console.error('Failed to load PDF:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchPdf()
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    }
  }, [artifactId])

  // Get annotations for current page
  const pageAnnotations = annotations.filter(a => {
    if (a.location.file_type !== 'pdf') return false
    return (a.location as any).page === currentPage
  })

  // Handle mouse events for drawing regions
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!onAddAnnotation) return
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    
    setIsDrawing(true)
    setDrawStart({ x, y })
    setDrawEnd({ x, y })
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !drawStart) return
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    
    setDrawEnd({ x, y })
  }

  const handleMouseUp = () => {
    if (!isDrawing || !drawStart || !drawEnd || !onAddAnnotation) {
      setIsDrawing(false)
      setDrawStart(null)
      setDrawEnd(null)
      return
    }

    // Calculate normalized region
    const x = Math.min(drawStart.x, drawEnd.x)
    const y = Math.min(drawStart.y, drawEnd.y)
    const width = Math.abs(drawEnd.x - drawStart.x)
    const height = Math.abs(drawEnd.y - drawStart.y)

    // Minimum selection size (1% of width/height)
    if (width > 0.01 && height > 0.01) {
      onAddAnnotation({
        file_type: 'pdf',
        page: currentPage,
        coordinates: { x, y, width, height },
        text_content: `Page ${currentPage} region`
      })
    }

    setIsDrawing(false)
    setDrawStart(null)
    setDrawEnd(null)
  }

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--muted)' }}>
        <div style={{ fontSize: '24px', marginBottom: '12px' }}>⏳</div>
        <div>Loading PDF...</div>
      </div>
    )
  }

  if (!pdfUrl) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
        <div style={{ fontSize: '48px', marginBottom: '12px' }}>❌</div>
        <div>Failed to load PDF</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Page navigation */}
      <div style={{
        padding: '8px 16px',
        background: 'var(--bg)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px'
      }}>
        <button
          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
          disabled={currentPage <= 1}
          style={{
            padding: '6px 12px',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            background: 'var(--panel-bg)',
            cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
            opacity: currentPage <= 1 ? 0.5 : 1
          }}
        >
          ← Prev
        </button>
        <span style={{ fontSize: '13px', color: 'var(--text)' }}>
          Page {currentPage}
        </span>
        <button
          onClick={() => setCurrentPage(p => p + 1)}
          style={{
            padding: '6px 12px',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            background: 'var(--panel-bg)',
            cursor: 'pointer'
          }}
        >
          Next →
        </button>
      </div>

      {/* PDF with overlay */}
      <div 
        ref={containerRef}
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'auto',
          background: '#525659',
          display: 'flex',
          justifyContent: 'center',
          padding: '20px'
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          if (isDrawing) {
            setIsDrawing(false)
            setDrawStart(null)
            setDrawEnd(null)
          }
        }}
      >
        {/* PDF embed */}
        <embed
          src={`${pdfUrl}#page=${currentPage}`}
          type="application/pdf"
          style={{
            width: '100%',
            height: '600px',
            maxWidth: '800px',
            pointerEvents: onAddAnnotation ? 'none' : 'auto'
          }}
        />

        {/* Annotation overlay */}
        <div style={{
          position: 'absolute',
          top: '20px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '100%',
          maxWidth: '800px',
          height: '600px',
          pointerEvents: onAddAnnotation ? 'auto' : 'none'
        }}>
          {/* Existing annotations */}
          {pageAnnotations.map(ann => {
            const loc = ann.location as any
            const coords = loc.coordinates || { x: 0, y: 0, width: 0, height: 0 }
            return (
              <div
                key={ann.annotation_id}
                style={{
                  position: 'absolute',
                  left: `${coords.x * 100}%`,
                  top: `${coords.y * 100}%`,
                  width: `${coords.width * 100}%`,
                  height: `${coords.height * 100}%`,
                  background: `${ANNOTATION_COLORS[ann.color].hex}30`,
                  border: `2px solid ${ANNOTATION_COLORS[ann.color].hex}`,
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
                onMouseEnter={(e) => onAnnotationHover(ann, e)}
                onMouseLeave={onAnnotationLeave}
              />
            )
          })}

          {/* Drawing preview */}
          {isDrawing && drawStart && drawEnd && (
            <div style={{
              position: 'absolute',
              left: `${Math.min(drawStart.x, drawEnd.x) * 100}%`,
              top: `${Math.min(drawStart.y, drawEnd.y) * 100}%`,
              width: `${Math.abs(drawEnd.x - drawStart.x) * 100}%`,
              height: `${Math.abs(drawEnd.y - drawStart.y) * 100}%`,
              background: `${ANNOTATION_COLORS[selectedColor].hex}30`,
              border: `2px dashed ${ANNOTATION_COLORS[selectedColor].hex}`,
              borderRadius: '4px',
              pointerEvents: 'none'
            }} />
          )}
        </div>
      </div>

      {/* Instructions */}
      {onAddAnnotation && (
        <div style={{
          padding: '8px 16px',
          background: 'var(--primary-bg)',
          borderTop: '1px solid var(--border)',
          fontSize: '12px',
          color: 'var(--primary)',
          textAlign: 'center'
        }}>
          💡 Click and drag to draw a highlight region on the PDF
        </div>
      )}
    </div>
  )
}

// Image Annotation View - Uses region-based highlighting
interface ImageAnnotationViewProps {
  artifactId: number
  artifactFilename: string
  annotations: AnnotationEntry[]
  selectedColor: AnnotationColor
  onAddAnnotation?: (location: AnnotationLocation, selectedText?: string) => void
  onAnnotationHover: (annotation: AnnotationEntry, event: React.MouseEvent) => void
  onAnnotationLeave: () => void
}

function ImageAnnotationView({
  artifactId,
  artifactFilename,
  annotations,
  selectedColor,
  onAddAnnotation,
  onAnnotationHover,
  onAnnotationLeave
}: ImageAnnotationViewProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [isDrawing, setIsDrawing] = useState(false)
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null)
  const [drawEnd, setDrawEnd] = useState<{ x: number; y: number } | null>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const imageRef = React.useRef<HTMLImageElement>(null)

  const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  // Fetch image - use preview endpoint (not download which returns ZIP)
  useEffect(() => {
    const fetchImage = async () => {
      setLoading(true)
      try {
        const token = localStorage.getItem('userId') || ''
        // Use preview endpoint - returns actual file content inline
        const res = await fetch(`${API}/api/artifacts/${artifactId}/preview`, {
          headers: token ? { 'X-User-Id': token } : {}
        })
        if (res.ok) {
          const blob = await res.blob()
          setImageUrl(URL.createObjectURL(blob))
        } else {
          console.error('Failed to fetch image preview:', res.status)
        }
      } catch (err) {
        console.error('Failed to load image:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchImage()
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [artifactId])

  // Handle mouse events for drawing regions
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!onAddAnnotation || !imageRef.current) return
    const rect = imageRef.current.getBoundingClientRect()
    
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    
    setIsDrawing(true)
    setDrawStart({ x, y })
    setDrawEnd({ x, y })
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !drawStart || !imageRef.current) return
    const rect = imageRef.current.getBoundingClientRect()
    
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    
    setDrawEnd({ x, y })
  }

  const handleMouseUp = () => {
    if (!isDrawing || !drawStart || !drawEnd || !onAddAnnotation) {
      setIsDrawing(false)
      setDrawStart(null)
      setDrawEnd(null)
      return
    }

    // Calculate normalized region
    const x = Math.min(drawStart.x, drawEnd.x)
    const y = Math.min(drawStart.y, drawEnd.y)
    const width = Math.abs(drawEnd.x - drawStart.x)
    const height = Math.abs(drawEnd.y - drawStart.y)

    // Minimum selection size (1% of width/height)
    if (width > 0.01 && height > 0.01) {
      onAddAnnotation({
        file_type: 'image',
        shape: 'rect',
        coordinates: { x, y, width, height }
      })
    }

    setIsDrawing(false)
    setDrawStart(null)
    setDrawEnd(null)
  }

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--muted)' }}>
        <div style={{ fontSize: '24px', marginBottom: '12px' }}>⏳</div>
        <div>Loading image...</div>
      </div>
    )
  }

  if (!imageUrl) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
        <div style={{ fontSize: '48px', marginBottom: '12px' }}>❌</div>
        <div>Failed to load image</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Image container */}
      <div 
        ref={containerRef}
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'auto',
          background: '#1e1e1e',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '20px'
        }}
      >
        <div style={{ position: 'relative', display: 'inline-block' }}>
          {/* Image */}
          <img
            ref={imageRef}
            src={imageUrl}
            alt={artifactFilename}
            style={{
              maxWidth: '100%',
              maxHeight: '500px',
              objectFit: 'contain',
              userSelect: 'none',
              pointerEvents: 'none'
            }}
            draggable={false}
          />

          {/* Overlay for interactions */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              cursor: onAddAnnotation ? 'crosshair' : 'default'
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              if (isDrawing) {
                setIsDrawing(false)
                setDrawStart(null)
                setDrawEnd(null)
              }
            }}
          >
            {/* Existing annotations */}
            {annotations.filter(a => a.location.file_type === 'image').map(ann => {
              const loc = ann.location as any
              const coords = loc.coordinates || { x: 0, y: 0, width: 0, height: 0 }
              return (
                <div
                  key={ann.annotation_id}
                  style={{
                    position: 'absolute',
                    left: `${coords.x * 100}%`,
                    top: `${coords.y * 100}%`,
                    width: `${(coords.width || 0) * 100}%`,
                    height: `${(coords.height || 0) * 100}%`,
                    background: `${ANNOTATION_COLORS[ann.color].hex}30`,
                    border: `2px solid ${ANNOTATION_COLORS[ann.color].hex}`,
                    borderRadius: '4px',
                    cursor: 'pointer',
                    pointerEvents: 'auto'
                  }}
                  onMouseEnter={(e) => {
                    e.stopPropagation()
                    onAnnotationHover(ann, e)
                  }}
                  onMouseLeave={(e) => {
                    e.stopPropagation()
                    onAnnotationLeave()
                  }}
                />
              )
            })}

            {/* Drawing preview */}
            {isDrawing && drawStart && drawEnd && (
              <div style={{
                position: 'absolute',
                left: `${Math.min(drawStart.x, drawEnd.x) * 100}%`,
                top: `${Math.min(drawStart.y, drawEnd.y) * 100}%`,
                width: `${Math.abs(drawEnd.x - drawStart.x) * 100}%`,
                height: `${Math.abs(drawEnd.y - drawStart.y) * 100}%`,
                background: `${ANNOTATION_COLORS[selectedColor].hex}30`,
                border: `2px dashed ${ANNOTATION_COLORS[selectedColor].hex}`,
                borderRadius: '4px',
                pointerEvents: 'none'
              }} />
            )}
          </div>
        </div>
      </div>

      {/* Instructions */}
      {onAddAnnotation && (
        <div style={{
          padding: '8px 16px',
          background: 'var(--primary-bg)',
          borderTop: '1px solid var(--border)',
          fontSize: '12px',
          color: 'var(--primary)',
          textAlign: 'center'
        }}>
          💡 Click and drag to draw a highlight region on the image
        </div>
      )}
    </div>
  )
}
