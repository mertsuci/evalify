import React, { useState, useEffect, useRef } from 'react'
import { AnnotationColor, ANNOTATION_COLORS, AnnotationHColorDefinitions } from '../types/templateLab'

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
        position: 'absolute',
        left: adjustedPosition.x,
        top: adjustedPosition.y,
        zIndex: 9999,
        minWidth: '280px',
        maxWidth: '360px',
        background: 'white',
        borderRadius: '12px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.15), 0 2px 8px rgba(0,0,0,0.1)',
        border: '1px solid rgba(0,0,0,0.1)',
        overflow: 'hidden',
        animation: 'popupFadeIn 0.2s ease-out'
      }}
    >
      {/* Header with color indicator */}
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid rgba(0,0,0,0.08)',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        background: `linear-gradient(135deg, ${colorInfo.hex}15 0%, transparent 100%)`
      }}>
        <span style={{
          width: '14px',
          height: '14px',
          borderRadius: '4px',
          background: colorInfo.hex,
          boxShadow: `0 2px 4px ${colorInfo.hex}40`,
          flexShrink: 0
        }} />
        <span style={{
          fontSize: '13px',
          fontWeight: '600',
          color: '#374151'
        }}>
          {colorLabel}
        </span>
        <button
          onClick={onClose}
          style={{
            marginLeft: 'auto',
            width: '24px',
            height: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.05)',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px',
            color: '#6b7280',
            transition: 'all 0.15s'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(0,0,0,0.1)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(0,0,0,0.05)'
          }}
        >
          ✕
        </button>
      </div>

      {/* Comment body */}
      <div style={{
        padding: '16px',
        fontSize: '14px',
        lineHeight: '1.6',
        color: '#1f2937',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word'
      }}>
        {annotation.comment || (
          <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>No comment added</span>
        )}
      </div>

      {/* Footer with timestamp and actions */}
      <div style={{
        padding: '10px 16px',
        borderTop: '1px solid rgba(0,0,0,0.06)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'rgba(0,0,0,0.02)'
      }}>
        <span style={{
          fontSize: '11px',
          color: '#9ca3af'
        }}>
          {formatTime(annotation.created_at)}
        </span>

        {!readOnly && (
          <div style={{ display: 'flex', gap: '8px' }}>
            {onEdit && (
              <button
                onClick={() => onEdit(annotation.annotation_id)}
                style={{
                  padding: '5px 10px',
                  background: 'transparent',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '500',
                  color: '#4b5563',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#f3f4f6'
                  e.currentTarget.style.borderColor = '#d1d5db'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent'
                  e.currentTarget.style.borderColor = '#e5e7eb'
                }}
              >
                ✏️ Edit
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => onDelete(annotation.annotation_id)}
                style={{
                  padding: '5px 10px',
                  background: 'transparent',
                  border: '1px solid #fecaca',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '500',
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#fef2f2'
                  e.currentTarget.style.borderColor = '#f87171'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent'
                  e.currentTarget.style.borderColor = '#fecaca'
                }}
              >
                🗑️ Delete
              </button>
            )}
          </div>
        )}
      </div>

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
