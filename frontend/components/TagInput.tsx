import React, { useState, useRef, useEffect } from 'react'

type Props = {
  tags: string[]
  onChange: (tags: string[]) => void
  suggestions?: string[]
  maxTags?: number
  placeholder?: string
}

export default function TagInput({
  tags,
  onChange,
  suggestions = [],
  maxTags = 10,
  placeholder = 'Add tags...',
}: Props) {
  const [inputValue, setInputValue] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [filteredSuggestions, setFilteredSuggestions] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Filter suggestions based on input
    if (inputValue.trim()) {
      const filtered = suggestions
        .filter(
          (s) =>
            s.toLowerCase().includes(inputValue.toLowerCase()) &&
            !tags.includes(s.toLowerCase())
        )
        .slice(0, 8) // Limit to 8 suggestions
      setFilteredSuggestions(filtered)
    } else {
      // Show all suggestions not already added
      setFilteredSuggestions(
        suggestions.filter((s) => !tags.includes(s.toLowerCase())).slice(0, 8)
      )
    }
  }, [inputValue, suggestions, tags])

  useEffect(() => {
    // Close suggestions when clicking outside
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const addTag = (tag: string) => {
    const normalized = tag.trim().toLowerCase()
    if (!normalized) return
    if (tags.includes(normalized)) return
    if (tags.length >= maxTags) return

    onChange([...tags, normalized])
    setInputValue('')
    setShowSuggestions(false)
  }

  const removeTag = (tagToRemove: string) => {
    onChange(tags.filter((t) => t !== tagToRemove))
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (inputValue.trim()) {
        addTag(inputValue)
      }
    } else if (e.key === 'Backspace' && !inputValue && tags.length > 0) {
      // Remove last tag on backspace if input is empty
      removeTag(tags[tags.length - 1])
    }
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {/* Tag chips */}
      {tags.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            marginBottom: 8,
          }}
        >
          {tags.map((tag) => (
            <span
              key={tag}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 6,
                background: 'var(--primary)',
                color: 'white',
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              <span>{tag}</span>
              <button
                onClick={() => removeTag(tag)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: 14,
                  padding: 0,
                  lineHeight: 1,
                }}
                title="Remove tag"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Input */}
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => setShowSuggestions(true)}
        placeholder={tags.length >= maxTags ? `Max ${maxTags} tags` : placeholder}
        disabled={tags.length >= maxTags}
        style={{
          width: '100%',
          padding: '10px 12px',
          borderRadius: 8,
          border: '1px solid var(--border)',
          fontSize: 14,
          background: 'var(--bg)',
          opacity: tags.length >= maxTags ? 0.6 : 1,
          cursor: tags.length >= maxTags ? 'not-allowed' : 'text',
        }}
      />

      {/* Tag count */}
      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
        {tags.length} / {maxTags} tags {tags.length > 0 && '• Press Enter or comma to add'}
      </div>

      {/* Suggestions dropdown */}
      {showSuggestions && filteredSuggestions.length > 0 && tags.length < maxTags && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: 4,
            background: 'var(--panel-bg)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            maxHeight: 200,
            overflowY: 'auto',
            zIndex: 100,
          }}
        >
          <div
            style={{
              padding: '8px 12px',
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              borderBottom: '1px solid var(--border)',
            }}
          >
            Suggested Tags
          </div>
          {filteredSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              onClick={() => addTag(suggestion)}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '8px 12px',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: 13,
                color: 'var(--text)',
                transition: 'background 0.2s',
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = 'var(--bg)')
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = 'transparent')
              }
            >
              <span style={{ marginRight: 8 }}>🏷️</span>
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
