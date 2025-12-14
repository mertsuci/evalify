import React, { useState, useEffect, useRef, useCallback } from 'react'
import { AnnotationColor, ANNOTATION_COLORS, AnnotationHColorDefinitions } from '../types/templateLab'

// ============================================
// KINDLE-STYLE FLOATING ANNOTATION TOOLBAR
// Premium UX for text selection highlighting
// ============================================

interface FloatingAnnotationToolbarProps {
  position: { x: number; y: number }
  selectedText: string
  selectedColor: AnnotationColor
  allowedColors?: AnnotationColor[]
  customDefinitions?: AnnotationHColorDefinitions
  onColorSelect: (color: AnnotationColor) => void
  onHighlight: () => void
  onAddNote: () => void
  onClose: () => void
}

export function FloatingAnnotationToolbar({
  position,
  selectedText,
  selectedColor,
  allowedColors = ['yellow', 'red', 'green', 'blue', 'purple'],
  customDefinitions,
  onColorSelect,
  onHighlight,
  onAddNote,
  onClose
}: FloatingAnnotationToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null)
  const [adjustedPosition, setAdjustedPosition] = useState(position)
  const [showNoteOption, setShowNoteOption] = useState(false)

  // Adjust position to stay within viewport
  useEffect(() => {
    if (!toolbarRef.current) return
    
    const toolbar = toolbarRef.current
    const rect = toolbar.getBoundingClientRect()
    
    let newX = position.x - rect.width / 2 // Center horizontally
    let newY = position.y - rect.height - 12 // Position above selection
    
    // Keep within viewport
    if (newX < 10) newX = 10
    if (newX + rect.width > window.innerWidth - 10) {
      newX = window.innerWidth - rect.width - 10
    }
    if (newY < 10) {
      newY = position.y + 25 // Show below if no room above
    }
    
    setAdjustedPosition({ x: newX, y: newY })
  }, [position])

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    
    // Small delay to prevent immediate close
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside)
    }, 100)
    
    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [onClose])

  return (
    <div
      ref={toolbarRef}
      style={{
        position: 'fixed',
        left: adjustedPosition.x,
        top: adjustedPosition.y,
        zIndex: 10000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
        animation: 'toolbarPop 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)'
      }}
    >
      {/* Main toolbar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        padding: '8px 12px',
        background: 'white',
        borderRadius: '28px',
        boxShadow: '0 4px 24px rgba(0,0,0,0.18), 0 1px 4px rgba(0,0,0,0.1)',
        border: '1px solid rgba(255,255,255,0.9)'
      }}>
        {/* Color buttons - Kindle style */}
        {allowedColors.slice(0, 4).map(color => {
          const info = ANNOTATION_COLORS[color]
          const isSelected = selectedColor === color
          
          return (
            <button
              key={color}
              onClick={() => {
                onColorSelect(color)
                // Quick highlight with selected color
                setTimeout(() => onHighlight(), 50)
              }}
              title={customDefinitions?.[color] || info.label}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: info.hex,
                border: isSelected 
                  ? '3px solid #1f2937' 
                  : '2px solid rgba(255,255,255,0.8)',
                cursor: 'pointer',
                transition: 'all 0.15s cubic-bezier(0.4, 0, 0.2, 1)',
                transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                boxShadow: `0 2px 8px ${info.hex}50`,
                position: 'relative'
              }}
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.transform = 'scale(1.1)'
                  e.currentTarget.style.boxShadow = `0 4px 12px ${info.hex}60`
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.transform = 'scale(1)'
                  e.currentTarget.style.boxShadow = `0 2px 8px ${info.hex}50`
                }
              }}
            />
          )
        })}
        
        {/* Divider */}
        <div style={{
          width: '1px',
          height: '24px',
          background: 'rgba(0,0,0,0.1)',
          margin: '0 6px'
        }} />
        
        {/* Add Note button */}
        <button
          onClick={onAddNote}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 14px',
            background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
            border: '1px solid rgba(0,0,0,0.08)',
            borderRadius: '20px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '600',
            color: '#374151',
            transition: 'all 0.15s',
            whiteSpace: 'nowrap'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)'
            e.currentTarget.style.transform = 'translateY(-1px)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)'
            e.currentTarget.style.transform = 'translateY(0)'
          }}
        >
          <span style={{ fontSize: '14px' }}>📝</span>
          Add Note
        </button>
      </div>
      
      {/* Arrow indicator pointing to selection */}
      <div style={{
        width: 0,
        height: 0,
        borderLeft: '8px solid transparent',
        borderRight: '8px solid transparent',
        borderTop: '8px solid white',
        filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.1))',
        marginTop: '-8px'
      }} />
      
      <style jsx>{`
        @keyframes toolbarPop {
          from {
            opacity: 0;
            transform: translateY(8px) scale(0.9);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </div>
  )
}

// ============================================
// QUICK HIGHLIGHT TOAST
// Shows brief confirmation after highlighting
// ============================================

interface HighlightToastProps {
  color: AnnotationColor
  text: string
  onUndo?: () => void
}

export function HighlightToast({ color, text, onUndo }: HighlightToastProps) {
  const info = ANNOTATION_COLORS[color]
  
  return (
    <div style={{
      position: 'fixed',
      bottom: '24px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 10001,
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '12px 20px',
      background: 'white',
      borderRadius: '12px',
      boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
      border: `2px solid ${info.hex}`,
      animation: 'toastSlideUp 0.3s ease-out'
    }}>
      <span style={{
        width: '12px',
        height: '12px',
        borderRadius: '3px',
        background: info.hex
      }} />
      <span style={{ fontSize: '14px', color: '#374151' }}>
        Highlighted: "{text.length > 30 ? text.slice(0, 30) + '...' : text}"
      </span>
      {onUndo && (
        <button
          onClick={onUndo}
          style={{
            padding: '4px 10px',
            background: 'transparent',
            border: '1px solid #d1d5db',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '12px',
            color: '#6b7280'
          }}
        >
          Undo
        </button>
      )}
      
      <style jsx>{`
        @keyframes toastSlideUp {
          from {
            opacity: 0;
            transform: translateX(-50%) translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
          }
        }
      `}</style>
    </div>
  )
}

interface AnnotationCommentPopupProps {
  annotation: {
    annotation_id: string
    color: AnnotationColor
    comment: string
    created_at?: string
  }
  position: { x: number; y: number }
  onEdit?: (annotationId: string) => void
  onDelete?: (annotationId: string) => void
  onClose: () => void
  customColorDefinitions?: AnnotationHColorDefinitions
  readOnly?: boolean
  containerRef?: React.RefObject<HTMLElement>
}

export default function AnnotationCommentPopup({
  annotation,
  position,
  onEdit,
  onDelete,
  onClose,
  customColorDefinitions,
  readOnly = false,
  containerRef
}: AnnotationCommentPopupProps) {
  const popupRef = useRef<HTMLDivElement>(null)
  const [adjustedPosition, setAdjustedPosition] = useState(position)

  // Adjust position to keep popup within viewport
  useEffect(() => {
    if (!popupRef.current) return

    const popup = popupRef.current
    const rect = popup.getBoundingClientRect()
    const containerRect = containerRef?.current?.getBoundingClientRect() || {
      left: 0,
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight
    }

    let newX = position.x
    let newY = position.y

    // Adjust horizontal position
    if (position.x + rect.width > containerRect.right - 20) {
      newX = Math.max(containerRect.left + 10, position.x - rect.width - 10)
    }

    // Adjust vertical position
    if (position.y + rect.height > containerRect.bottom - 20) {
      newY = Math.max(containerRect.top + 10, position.y - rect.height - 10)
    }

    if (newX !== position.x || newY !== position.y) {
      setAdjustedPosition({ x: newX, y: newY })
    }
  }, [position, containerRef])

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  const colorInfo = ANNOTATION_COLORS[annotation.color]
  const colorLabel = customColorDefinitions?.[annotation.color] || colorInfo.label

  // Format timestamp
  const formatTime = (isoString?: string) => {
    if (!isoString) return ''
    const date = new Date(isoString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins} min ago`
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`
    return date.toLocaleDateString()
  }

  return (
    <div
      ref={popupRef}
      style={{
        position: 'fixed',
        left: adjustedPosition.x,
        top: adjustedPosition.y,
        zIndex: 9999,
        minWidth: '200px',
        maxWidth: '280px',
        background: '#1f2937',
        borderRadius: '10px',
        boxShadow: '0 10px 40px rgba(0,0,0,0.3), 0 2px 10px rgba(0,0,0,0.2)',
        overflow: 'hidden',
        animation: 'popupFadeIn 0.2s ease-out',
        color: 'white'
      }}
    >
      {/* Header - Annotation Details */}
      <div style={{
        padding: '12px 14px 10px',
        borderBottom: '1px solid rgba(255,255,255,0.1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <span style={{
          fontSize: '14px',
          fontWeight: '700',
          color: 'white',
          letterSpacing: '-0.01em'
        }}>
          Annotation Details
        </span>
        <button
          onClick={onClose}
          style={{
            width: '20px',
            height: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(255,255,255,0.1)',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '12px',
            color: 'rgba(255,255,255,0.6)',
            transition: 'all 0.15s'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.2)'
            e.currentTarget.style.color = 'white'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.1)'
            e.currentTarget.style.color = 'rgba(255,255,255,0.6)'
          }}
        >
          ✕
        </button>
      </div>

      {/* Tag row */}
      <div style={{
        padding: '10px 14px',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        alignItems: 'center',
        gap: '10px'
      }}>
        <span style={{
          fontSize: '13px',
          color: 'rgba(255,255,255,0.6)'
        }}>
          Tag:
        </span>
        <span style={{
          padding: '3px 10px',
          background: colorInfo.hex,
          borderRadius: '4px',
          fontSize: '12px',
          fontWeight: '600',
          color: 'white',
          textShadow: '0 1px 2px rgba(0,0,0,0.2)'
        }}>
          {colorLabel}
        </span>
      </div>

      {/* Comment section */}
      <div style={{ padding: '10px 14px' }}>
        <div style={{
          fontSize: '13px',
          color: 'rgba(255,255,255,0.6)',
          marginBottom: '6px'
        }}>
          Comment:
        </div>
        <div style={{
          fontSize: '14px',
          fontStyle: annotation.comment ? 'italic' : 'italic',
          color: annotation.comment ? 'white' : 'rgba(255,255,255,0.5)',
          lineHeight: '1.5',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word'
        }}>
          {annotation.comment ? `"${annotation.comment}"` : 'No comment added'}
        </div>
      </div>

      {/* Click to edit (only in edit mode) */}
      {!readOnly && onEdit && (
        <div style={{
          padding: '10px 14px',
          borderTop: '1px solid rgba(255,255,255,0.08)'
        }}>
          <button
            onClick={() => onEdit(annotation.annotation_id)}
            style={{
              width: '100%',
              padding: '8px',
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px',
              color: 'rgba(255,255,255,0.8)',
              transition: 'all 0.15s',
              textAlign: 'center'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.15)'
              e.currentTarget.style.color = 'white'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.08)'
              e.currentTarget.style.color = 'rgba(255,255,255,0.8)'
            }}
          >
            Click to edit
          </button>
        </div>
      )}

      {/* Delete button (only in edit mode) */}
      {!readOnly && onDelete && (
        <div style={{
          padding: '0 14px 10px'
        }}>
          <button
            onClick={() => onDelete(annotation.annotation_id)}
            style={{
              width: '100%',
              padding: '6px',
              background: 'transparent',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '12px',
              color: '#f87171',
              transition: 'all 0.15s',
              textAlign: 'center'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)'
              e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.6)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent'
              e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.4)'
            }}
          >
            🗑️ Delete
          </button>
        </div>
      )}

      {/* CSS Animation */}
      <style jsx>{`
        @keyframes popupFadeIn {
          from {
            opacity: 0;
            transform: translateY(-4px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  )
}

// Color palette selector component
interface ColorPaletteSelectorProps {
  selectedColor: AnnotationColor
  onColorSelect: (color: AnnotationColor) => void
  allowedColors?: AnnotationColor[]
  customDefinitions?: AnnotationHColorDefinitions
}

export function ColorPaletteSelector({
  selectedColor,
  onColorSelect,
  allowedColors = ['red', 'yellow', 'green', 'blue', 'purple'],
  customDefinitions
}: ColorPaletteSelectorProps) {
  return (
    <div style={{
      display: 'flex',
      gap: '6px',
      padding: '8px 12px',
      background: 'white',
      borderRadius: '8px',
      boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
      border: '1px solid rgba(0,0,0,0.1)'
    }}>
      {allowedColors.map(color => {
        const info = ANNOTATION_COLORS[color]
        const isSelected = selectedColor === color
        const label = customDefinitions?.[color] || info.label

        return (
          <button
            key={color}
            onClick={() => onColorSelect(color)}
            title={label}
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              background: info.hex,
              border: isSelected ? '3px solid #1f2937' : '2px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.15s',
              transform: isSelected ? 'scale(1.1)' : 'scale(1)',
              boxShadow: isSelected ? `0 2px 8px ${info.hex}60` : 'none'
            }}
          />
        )
      })}
    </div>
  )
}

// Comment input modal for creating/editing annotations
interface CommentInputModalProps {
  isOpen: boolean
  initialComment?: string
  selectedColor: AnnotationColor
  allowedColors?: AnnotationColor[]
  customDefinitions?: AnnotationHColorDefinitions
  requireComment?: boolean
  onColorChange: (color: AnnotationColor) => void
  onSave: (comment: string) => void
  onCancel: () => void
  selectedText?: string
}

export function CommentInputModal({
  isOpen,
  initialComment = '',
  selectedColor,
  allowedColors,
  customDefinitions,
  requireComment = true,
  onColorChange,
  onSave,
  onCancel,
  selectedText
}: CommentInputModalProps) {
  const [comment, setComment] = useState(initialComment)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (isOpen) {
      setComment(initialComment)
      setTimeout(() => textareaRef.current?.focus(), 100)
    }
  }, [isOpen, initialComment])

  if (!isOpen) return null

  const colorInfo = ANNOTATION_COLORS[selectedColor]
  const canSave = !requireComment || comment.trim().length > 0

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0,0,0,0.4)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10000
    }}>
      <div style={{
        background: 'white',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '480px',
        boxShadow: '0 24px 48px rgba(0,0,0,0.2)',
        overflow: 'hidden',
        animation: 'modalSlideIn 0.2s ease-out'
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid #e5e7eb',
          background: `linear-gradient(135deg, ${colorInfo.hex}10 0%, transparent 100%)`
        }}>
          <h3 style={{ 
            margin: 0, 
            fontSize: '18px', 
            fontWeight: '600',
            color: '#1f2937'
          }}>
            Add Annotation
          </h3>
          {selectedText && (
            <div style={{
              marginTop: '12px',
              padding: '10px 14px',
              background: `${colorInfo.hex}15`,
              borderLeft: `4px solid ${colorInfo.hex}`,
              borderRadius: '4px',
              fontSize: '13px',
              color: '#4b5563',
              fontFamily: 'monospace',
              maxHeight: '80px',
              overflow: 'auto'
            }}>
              {selectedText.length > 200 ? selectedText.slice(0, 200) + '...' : selectedText}
            </div>
          )}
        </div>

        {/* Color Selector */}
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #f3f4f6' }}>
          <label style={{ 
            display: 'block', 
            marginBottom: '8px', 
            fontSize: '13px', 
            fontWeight: '500',
            color: '#6b7280'
          }}>
            Highlight Color
          </label>
          <ColorPaletteSelector
            selectedColor={selectedColor}
            onColorSelect={onColorChange}
            allowedColors={allowedColors}
            customDefinitions={customDefinitions}
          />
        </div>

        {/* Comment Input */}
        <div style={{ padding: '16px 24px' }}>
          <label style={{ 
            display: 'block', 
            marginBottom: '8px', 
            fontSize: '13px', 
            fontWeight: '500',
            color: '#6b7280'
          }}>
            Comment {requireComment && <span style={{ color: '#ef4444' }}>*</span>}
          </label>
          <textarea
            ref={textareaRef}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Explain why you highlighted this section..."
            style={{
              width: '100%',
              minHeight: '120px',
              padding: '14px',
              border: '2px solid #e5e7eb',
              borderRadius: '10px',
              fontSize: '14px',
              lineHeight: '1.6',
              resize: 'vertical',
              fontFamily: 'inherit',
              transition: 'border-color 0.15s'
            }}
            onFocus={(e) => {
              e.target.style.borderColor = colorInfo.hex
            }}
            onBlur={(e) => {
              e.target.style.borderColor = '#e5e7eb'
            }}
          />
          {requireComment && comment.trim().length === 0 && (
            <div style={{ 
              marginTop: '8px', 
              fontSize: '12px', 
              color: '#ef4444' 
            }}>
              A comment is required for this annotation
            </div>
          )}
        </div>

        {/* Actions */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid #e5e7eb',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '12px',
          background: '#f9fafb'
        }}>
          <button
            onClick={onCancel}
            style={{
              padding: '10px 20px',
              background: 'white',
              border: '1px solid #d1d5db',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500',
              color: '#4b5563',
              transition: 'all 0.15s'
            }}
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(comment)}
            disabled={!canSave}
            style={{
              padding: '10px 24px',
              background: canSave ? colorInfo.hex : '#d1d5db',
              border: 'none',
              borderRadius: '8px',
              cursor: canSave ? 'pointer' : 'not-allowed',
              fontSize: '14px',
              fontWeight: '600',
              color: 'white',
              transition: 'all 0.15s',
              boxShadow: canSave ? `0 2px 8px ${colorInfo.hex}40` : 'none'
            }}
          >
            Save Annotation
          </button>
        </div>

        <style jsx>{`
          @keyframes modalSlideIn {
            from {
              opacity: 0;
              transform: translateY(-20px) scale(0.95);
            }
            to {
              opacity: 1;
              transform: translateY(0) scale(1);
            }
          }
        `}</style>
      </div>
    </div>
  )
}
