/**
 * Utility functions for artifact type styling, icons, and metadata
 */

export type ArtifactType =
  | 'source_code'
  | 'test_case'
  | 'uml_diagram'
  | 'requirements_doc'
  | 'bug_report'
  | 'documentation'
  | 'design_diagram'
  | 'user_story'
  | 'other'

export type GenerationMethod = 'human' | 'ai_generated' | 'hybrid' | 'external_tool'

/**
 * Get icon emoji for artifact type
 */
export const getArtifactIcon = (type: string): string => {
  const icons: Record<string, string> = {
    source_code: '💻',
    test_case: '✅',
    uml_diagram: '📊',
    requirements_doc: '📋',
    bug_report: '🐛',
    documentation: '📖',
    design_diagram: '🎨',
    user_story: '📝',
    other: '📄',
  }
  return icons[type] || icons.other
}

/**
 * Get color scheme for artifact type
 */
export const getArtifactColor = (type: string): { bg: string; text: string } => {
  const colors: Record<string, { bg: string; text: string }> = {
    source_code: { bg: '#3b82f6', text: '#ffffff' }, // Blue
    test_case: { bg: '#10b981', text: '#ffffff' }, // Green
    uml_diagram: { bg: '#8b5cf6', text: '#ffffff' }, // Purple
    requirements_doc: { bg: '#f59e0b', text: '#ffffff' }, // Amber
    bug_report: { bg: '#ef4444', text: '#ffffff' }, // Red
    documentation: { bg: '#06b6d4', text: '#ffffff' }, // Cyan
    design_diagram: { bg: '#ec4899', text: '#ffffff' }, // Pink
    user_story: { bg: '#6366f1', text: '#ffffff' }, // Indigo
    other: { bg: '#6b7280', text: '#ffffff' }, // Gray
  }
  return colors[type] || colors.other
}

/**
 * Get human-readable label for artifact type
 */
export const getArtifactTypeLabel = (type: string): string => {
  const labels: Record<string, string> = {
    source_code: 'Source Code',
    test_case: 'Test Case',
    uml_diagram: 'UML Diagram',
    requirements_doc: 'Requirements Doc',
    bug_report: 'Bug Report',
    documentation: 'Documentation',
    design_diagram: 'Design Diagram',
    user_story: 'User Story',
    other: 'Other',
  }
  return labels[type] || type
}

/**
 * Get icon for generation method
 */
export const getGenerationMethodIcon = (method: string): string => {
  const icons: Record<string, string> = {
    human: '👤',
    ai_generated: '🤖',
    hybrid: '🔀',
    external_tool: '🔧',
  }
  return icons[method] || icons.human
}

/**
 * Get color for generation method
 */
export const getGenerationMethodColor = (method: string): { bg: string; text: string } => {
  const colors: Record<string, { bg: string; text: string }> = {
    human: { bg: '#059669', text: '#ffffff' }, // Green
    ai_generated: { bg: '#7c3aed', text: '#ffffff' }, // Purple
    hybrid: { bg: '#2563eb', text: '#ffffff' }, // Blue
    external_tool: { bg: '#d97706', text: '#ffffff' }, // Orange
  }
  return colors[method] || colors.human
}

/**
 * Get human-readable label for generation method
 */
export const getGenerationMethodLabel = (method: string): string => {
  const labels: Record<string, string> = {
    human: 'Human',
    ai_generated: 'AI Generated',
    hybrid: 'Hybrid',
    external_tool: 'Tool Generated',
  }
  return labels[method] || method
}

/**
 * Get icon for programming language
 */
export const getProgrammingLanguageIcon = (language: string): string => {
  const icons: Record<string, string> = {
    Java: '☕',
    Python: '🐍',
    JavaScript: '🟨',
    TypeScript: '🔷',
    'C++': '⚙️',
    C: '©️',
    'C#': '#️⃣',
    Go: '🐹',
    Rust: '🦀',
    Ruby: '💎',
    PHP: '🐘',
    Swift: '🕊️',
    Kotlin: '🅺',
  }
  return icons[language] || '💾'
}

/**
 * Format file size to human-readable string
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

/**
 * Format date to locale string
 */
export const formatDate = (dateString: string | null | undefined): string => {
  if (!dateString) return 'N/A'
  try {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return 'N/A'
  }
}

/**
 * Get suggested tags based on artifact type
 */
export const getSuggestedTags = (type: string, language?: string): string[] => {
  const baseTags: Record<string, string[]> = {
    source_code: ['backend', 'frontend', 'api', 'algorithm', 'data-structure'],
    test_case: ['unit-test', 'integration-test', 'e2e-test', 'automated'],
    uml_diagram: ['class-diagram', 'sequence-diagram', 'use-case', 'activity-diagram'],
    requirements_doc: ['functional', 'non-functional', 'user-requirements'],
    bug_report: ['critical', 'major', 'minor', 'enhancement'],
    documentation: ['user-guide', 'api-docs', 'design-doc', 'tutorial'],
    design_diagram: ['architecture', 'flowchart', 'wireframe'],
    user_story: ['feature', 'epic', 'story'],
  }

  const tags = baseTags[type] || []

  // Add language-specific tags for source code
  if ((type === 'source_code' || type === 'test_case') && language) {
    tags.unshift(language.toLowerCase())
  }

  return tags
}
