import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'

type Props = {
  tags: string[]
  onChange: (tags: string[]) => void
  suggestions?: string[]
  maxTags?: number
  placeholder?: string
  label?: string
}

// Generate a stable hash for consistent phase offset
const hashString = (str: string): number => {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash
  }
  return Math.abs(hash)
}

// Color palettes - premium car paint colors with proper color theory transitions
// Green→Blue→Purple→DarkRed→Pink, Yellow→Orange→DarkRed, smooth organic flow
const colorPalettes = [
  // Palette 1: Candy Apple Flow - red, burgundy, purple, blue
  {
    gradient: `linear-gradient(
      90deg,
      #8b0a1a 0%, #a01025 8%, #b91c35 16%, #c92847 24%,
      #9c1f5a 32%, #7b2d72 40%, #5a3d8a 48%, #3d4a9a 56%,
      #2856a8 64%, #1a5fb0 72%, #3d4a9a 80%, #7b2d72 88%,
      #a01025 96%, #8b0a1a 100%
    )`,
    shadow: 'rgba(185, 28, 53, 0.35)',
  },
  // Palette 2: Midnight Chameleon - deep blue, purple, magenta, coral
  {
    gradient: `linear-gradient(
      90deg,
      #1a237e 0%, #283593 8%, #303f9f 16%, #3949ab 24%,
      #5e35b1 32%, #7b1fa2 40%, var(--purple-dark) 48%, #ad1457 56%,
      #c2185b 64%, #d81b60 72%, #ad1457 80%, #7b1fa2 88%,
      #3949ab 96%, #1a237e 100%
    )`,
    shadow: 'rgba(123, 31, 162, 0.35)',
  },
  // Palette 3: Sunset Metallic - orange, coral, burgundy, purple
  {
    gradient: `linear-gradient(
      90deg,
      #e65100 0%, #ef6c00 8%, #f57c00 16%, #fb8c00 24%,
      #e64a19 32%, #bf360c 40%, #8d1c1c 48%, #6a1b4d 56%,
      #4a1a6b 64%, #311b92 72%, #4a1a6b 80%, #8d1c1c 88%,
      #e64a19 96%, #e65100 100%
    )`,
    shadow: 'rgba(230, 81, 0, 0.35)',
  },
  // Palette 4: Forest to Ocean - teal, blue, indigo, purple
  {
    gradient: `linear-gradient(
      90deg,
      #004d40 0%, #00695c 8%, #00796b 16%, #00838f 24%,
      #0277bd 32%, #1565c0 40%, #283593 48%, #4527a0 56%,
      #6a1b9a 64%, #7b1fa2 72%, #4527a0 80%, #1565c0 88%,
      #00838f 96%, #004d40 100%
    )`,
    shadow: 'rgba(0, 131, 143, 0.35)',
  },
  // Palette 5: Royal Velvet - purple, magenta, wine, burgundy
  {
    gradient: `linear-gradient(
      90deg,
      #4a148c 0%, #6a1b9a 8%, #7b1fa2 16%, #8e24aa 24%,
      var(--purple-dark) 32%, #ab47bc 40%, #ad1457 48%, #880e4f 56%,
      #6d0f3c 64%, #4a0e2a 72%, #6d0f3c 80%, #ad1457 88%,
      #8e24aa 96%, #4a148c 100%
    )`,
    shadow: 'rgba(142, 36, 170, 0.35)',
  },
  // Palette 6: Bronze Inferno - gold, orange, red, maroon
  {
    gradient: `linear-gradient(
      90deg,
      #8d6e22 0%, #a67c25 8%, #bf8c28 16%, #d4982b 24%,
      #c77a1e 32%, #b55a15 40%, #9c3a0c 48%, var(--danger-text) 56%,
      #6b1515 64%, #4a0e0e 72%, #6b1515 80%, #9c3a0c 88%,
      #c77a1e 96%, #8d6e22 100%
    )`,
    shadow: 'rgba(141, 110, 34, 0.35)',
  },
  // Palette 7: Electric Sapphire - cyan, blue, indigo, violet
  {
    gradient: `linear-gradient(
      90deg,
      #006064 0%, #00838f 8%, #0097a7 16%, #00acc1 24%,
      #0288d1 32%, #1976d2 40%, #303f9f 48%, #4527a0 56%,
      #5e35b1 64%, #673ab7 72%, #4527a0 80%, #1976d2 88%,
      #0097a7 96%, #006064 100%
    )`,
    shadow: 'rgba(2, 136, 209, 0.35)',
  },
  // Palette 8: Crimson Galaxy - pink, magenta, purple, deep blue
  {
    gradient: `linear-gradient(
      90deg,
      #880e4f 0%, #ad1457 8%, #c2185b 16%, #d81b60 24%,
      var(--purple-dark) 32%, #7b1fa2 40%, #512da8 48%, #3949ab 56%,
      #1a237e 64%, #0d1552 72%, #1a237e 80%, #512da8 88%,
      var(--purple-dark) 96%, #880e4f 100%
    )`,
    shadow: 'rgba(173, 20, 87, 0.35)',
  },
];

// Get a consistent palette for each tag based on its content
const getPaletteForTag = (tag: string): typeof colorPalettes[0] => {
  const hash = hashString(tag);
  return colorPalettes[hash % colorPalettes.length];
};

// Individual flowing paint pill with car paint colors
const RomanticPill = React.memo(({ 
  tag, 
  index, 
  onRemove,
  isRemoving 
}: { 
  tag: string
  index: number
  onRemove: (tag: string) => void
  isRemoving: boolean
}) => {
  const [isHovered, setIsHovered] = useState(false)
  const [isCloseHovered, setIsCloseHovered] = useState(false)
  
  // Get consistent palette and animation delay for this tag
  const palette = useMemo(() => getPaletteForTag(tag), [tag])
  const animationDelay = useMemo(() => {
    const hash = hashString(tag)
    return -((hash % 100) / 100) * 20 // Spread across 20s animation
  }, [tag])

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 10px 8px 16px',
        borderRadius: 50,
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: '0.3px',
        color: 'rgba(255, 255, 255, 0.95)',
        position: 'relative',
        cursor: 'default',
        // Flowing car paint gradient
        background: palette.gradient,
        backgroundSize: '300% 300%',
        animation: `riverFlow 20s ease-in-out infinite`,
        animationDelay: `${animationDelay}s`,
        // Subtle shadow
        boxShadow: isHovered 
          ? `0 4px 16px rgba(0, 0, 0, 0.35), 0 2px 6px rgba(0, 0, 0, 0.25)`
          : `0 2px 8px rgba(0, 0, 0, 0.25), 0 1px 3px rgba(0, 0, 0, 0.15)`,
        transform: isRemoving 
          ? 'scale(0.7) rotate(-5deg)' 
          : isHovered 
            ? 'translateY(-2px) scale(1.03)' 
            : 'scale(1)',
        opacity: isRemoving ? 0 : 1,
        transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
        zIndex: isHovered ? 10 : 1,
        textShadow: '0 1px 4px rgba(0, 0, 0, 0.6)',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Ambient light glow - expands on hover */}
      <span
        style={{
          position: 'absolute',
          inset: isHovered ? -14 : -4,
          borderRadius: 50,
          background: palette.gradient,
          backgroundSize: '300% 300%',
          animation: `riverFlow 20s ease-in-out infinite`,
          animationDelay: `${animationDelay}s`,
          opacity: isHovered ? 0.55 : 0.2,
          filter: isHovered ? 'blur(16px)' : 'blur(6px)',
          transition: 'all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)',
          zIndex: -1,
        }}
      />

      {/* Second ambient layer for richer glow on hover */}
      {isHovered && (
        <span
          style={{
            position: 'absolute',
            inset: -22,
            borderRadius: 50,
            background: palette.gradient,
            backgroundSize: '300% 300%',
            animation: `riverFlow 20s ease-in-out infinite`,
            animationDelay: `${animationDelay}s`,
            opacity: 0.3,
            filter: 'blur(24px)',
            transition: 'all 0.5s ease',
            zIndex: -2,
          }}
        />
      )}
      
      {/* Tag text */}
      <span 
        style={{ 
          position: 'relative', 
          zIndex: 2,
        }}
      >
        {tag}
      </span>
      
      {/* Close button */}
      <button
        onClick={(e) => {
          e.stopPropagation()
          onRemove(tag)
        }}
        onMouseEnter={() => setIsCloseHovered(true)}
        onMouseLeave={() => setIsCloseHovered(false)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: isCloseHovered 
            ? 'rgba(255, 255, 255, 0.3)' 
            : 'rgba(255, 255, 255, 0.15)',
          border: 'none',
          color: 'rgba(255, 255, 255, 0.9)',
          cursor: 'pointer',
          fontSize: 15,
          fontWeight: 700,
          lineHeight: 1,
          padding: 0,
          transition: 'all 0.3s ease',
          transform: isCloseHovered ? 'scale(1.15)' : 'scale(1)',
          position: 'relative',
          zIndex: 2,
        }}
        title="Remove tag"
      >
        ×
      </button>
    </span>
  )
})

RomanticPill.displayName = 'RomanticPill'

export default function AnimatedTagInput({
  tags,
  onChange,
  suggestions = [],
  maxTags = 10,
  placeholder = 'Add tags...',
  label = 'Tags',
}: Props) {
  const [inputValue, setInputValue] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [filteredSuggestions, setFilteredSuggestions] = useState<string[]>([])
  const [isFocused, setIsFocused] = useState(false)
  const [removingTag, setRemovingTag] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (inputValue.trim()) {
      const filtered = suggestions
        .filter(
          (s) =>
            s.toLowerCase().includes(inputValue.toLowerCase()) &&
            !tags.includes(s.toLowerCase())
        )
        .slice(0, 6)
      setFilteredSuggestions(filtered)
    } else {
      setFilteredSuggestions(
        suggestions.filter((s) => !tags.includes(s.toLowerCase())).slice(0, 6)
      )
    }
  }, [inputValue, suggestions, tags])

  useEffect(() => {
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

  const addTag = useCallback((tag: string) => {
    const normalized = tag.trim().toLowerCase()
    if (!normalized) return
    if (tags.includes(normalized)) return
    if (tags.length >= maxTags) return

    onChange([...tags, normalized])
    setInputValue('')
    setShowSuggestions(false)
  }, [tags, maxTags, onChange])

  const removeTag = useCallback((tagToRemove: string) => {
    setRemovingTag(tagToRemove)
    setTimeout(() => {
      onChange(tags.filter((t) => t !== tagToRemove))
      setRemovingTag(null)
    }, 200)
  }, [tags, onChange])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (inputValue.trim()) {
        addTag(inputValue)
      }
    } else if (e.key === 'Backspace' && !inputValue && tags.length > 0) {
      removeTag(tags[tags.length - 1])
    }
  }

  const handleContainerClick = () => {
    inputRef.current?.focus()
  }

  return (
    <>
      {/* Global keyframe animations - organic river flow like paint swirling */}
      <style jsx global>{`
        @keyframes riverFlow {
          0% { background-position: 0% 50%; }
          15% { background-position: 30% 30%; }
          30% { background-position: 70% 60%; }
          45% { background-position: 100% 40%; }
          60% { background-position: 70% 70%; }
          75% { background-position: 30% 50%; }
          90% { background-position: 50% 30%; }
          100% { background-position: 0% 50%; }
        }
      `}</style>

      <div 
        ref={containerRef} 
        style={{ position: 'relative', width: '100%' }}
      >
        {/* Label - matching project style */}
        {label && (
          <label 
            style={{ 
              display: 'block', 
              fontWeight: 600, 
              marginBottom: 8, 
              fontSize: 14,
              color: 'var(--text)',
            }}
          >
            {label}
          </label>
        )}

        {/* Tag Input Container - matching project input style */}
        <div
          onClick={handleContainerClick}
          style={{
            background: 'var(--bg)',
            borderRadius: 8,
            padding: '10px 12px',
            minHeight: 48,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            cursor: 'text',
            border: isFocused 
              ? '1px solid var(--accent)' 
              : '1px solid var(--border)',
            boxShadow: isFocused 
              ? '0 0 0 3px rgba(59, 130, 246, 0.15)' 
              : 'none',
            transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
          }}
        >
          {/* Tag Pills - Romantic Color Flow */}
          {tags.map((tag, index) => (
            <RomanticPill
              key={tag}
              tag={tag}
              index={index}
              onRemove={removeTag}
              isRemoving={removingTag === tag}
            />
          ))}

          {/* Text Input */}
          {tags.length < maxTags && (
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => {
                setIsFocused(true)
                setShowSuggestions(true)
              }}
              onBlur={() => setIsFocused(false)}
              placeholder={tags.length === 0 ? placeholder : ''}
              style={{
                flex: 1,
                minWidth: 80,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                fontSize: 14,
                color: 'var(--text)',
                padding: '4px 0',
              }}
            />
          )}
        </div>

        {/* Helper text - matching project style */}
        <div 
          style={{ 
            fontSize: 12, 
            color: 'var(--muted)', 
            marginTop: 6,
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>{tags.length}/{maxTags} tags</span>
          {tags.length < maxTags && <span>Press Enter or comma to add</span>}
        </div>

        {/* Suggestions Dropdown - matching project style */}
        {showSuggestions && filteredSuggestions.length > 0 && tags.length < maxTags && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 4px)',
              left: 0,
              right: 0,
              background: 'var(--panel-bg)',
              borderRadius: 8,
              border: '1px solid var(--border)',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
              overflow: 'hidden',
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
                  (e.currentTarget.style.background = 'var(--hover-bg)')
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
    </>
  )
}
