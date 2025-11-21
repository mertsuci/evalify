import React, { useState, useEffect } from 'react'
import {
  getArtifactIcon,
  getArtifactColor,
  getArtifactTypeLabel,
  getSuggestedTags,
} from '../utils/artifactHelpers'
import TagInput from './TagInput'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
}

type Artifact = {
  id: number
  title: string
  description: string | null
  type: string
  programming_language: string | null
  generation_method: string
  author: string | null
  is_public: boolean
  file_path: string
  file_size: number
  created_at: string
  updated_at: string
  tags?: Array<{ id: number; tag_name: string }>
}

type Props = {
  artifact: Artifact
  onClose: () => void
  onUpdated?: (artifact: Artifact) => void
}

export default function EditArtifactModal({ artifact, onClose, onUpdated }: Props) {
  // Parse author field initially
  let initialAiTool = ''
  let initialExternalTool = ''
  let initialAuthor = artifact.author || ''
  
  if (artifact.author) {
    if (artifact.author.startsWith('AI: ')) {
      initialAiTool = artifact.author.replace('AI: ', '')
      initialAuthor = ''
    } else if (artifact.author.startsWith('Tool: ')) {
      initialExternalTool = artifact.author.replace('Tool: ', '')
      initialAuthor = ''
    }
  }

  const [title, setTitle] = useState(artifact.title)
  const [description, setDescription] = useState(artifact.description || '')
  const [artifactType, setArtifactType] = useState(artifact.type)
  const [programmingLanguage, setProgrammingLanguage] = useState(artifact.programming_language || '')
  const [generationMethod, setGenerationMethod] = useState(artifact.generation_method)
  const [aiTool, setAiTool] = useState(initialAiTool)
  const [externalTool, setExternalTool] = useState(initialExternalTool)
  const [author, setAuthor] = useState(initialAuthor)
  const [isPublic, setIsPublic] = useState(artifact.is_public)
  const [tags, setTags] = useState<string[]>((artifact.tags || []).map(t => t.tag_name))
  const [originalTags] = useState<string[]>((artifact.tags || []).map(t => t.tag_name))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Please provide a title for the artifact')
      return
    }

    const token = getAuthToken()
    if (!token) {
      setError('You must be logged in to edit artifacts')
      return
    }

    setSaving(true)
    setError('')

    try {
      // 1. Update artifact metadata
      const payload: any = {
        title: title.trim(),
        description: description.trim() || null,
        type: artifactType,
        programming_language: (artifactType === 'source_code' || artifactType === 'test_case') && programmingLanguage ? programmingLanguage : null,
        generation_method: generationMethod,
        is_public: isPublic,
      }

      // Set author based on generation method
      if (generationMethod === 'ai_generated' && aiTool) {
        payload.author = `AI: ${aiTool}`
      } else if (generationMethod === 'external_tool' && externalTool) {
        payload.author = `Tool: ${externalTool}`
      } else if (generationMethod === 'human' && author) {
        payload.author = author
      } else {
        payload.author = null
      }

      const res = await fetch(`${API}/api/artifacts/${artifact.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        let msg = `Update failed (${res.status})`
        try {
          const data = await res.json()
          msg = data.detail || JSON.stringify(data)
        } catch {}
        setError(msg)
        setSaving(false)
        return
      }

      const updatedArtifact = await res.json()

      // 2. Handle tag changes
      // Find tags to add (in new list but not in original)
      const tagsToAdd = tags.filter(t => !originalTags.includes(t))
      // Find tags to remove (in original but not in new list)
      const tagsToRemove = originalTags.filter(t => !tags.includes(t))

      // Get tag IDs for removal
      const tagIdMap: Record<string, number> = {}
      artifact.tags?.forEach(t => {
        tagIdMap[t.tag_name] = t.id
      })

      // Remove tags
      for (const tag of tagsToRemove) {
        const tagId = tagIdMap[tag]
        if (tagId) {
          try {
            await fetch(`${API}/api/artifacts/${artifact.id}/tags/${tagId}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            })
          } catch (err) {
            console.error('Failed to remove tag:', tag, err)
          }
        }
      }

      // Add new tags
      for (const tag of tagsToAdd) {
        try {
          await fetch(`${API}/api/artifacts/${artifact.id}/tags`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ tag_name: tag }),
          })
        } catch (err) {
          console.error('Failed to add tag:', tag, err)
        }
      }

      // Success!
      onUpdated?.(updatedArtifact)
      onClose()

    } catch (err: any) {
      setError('Network error while updating artifact: ' + (err.message || err))
      setSaving(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--panel-bg)',
          borderRadius: 12,
          padding: 32,
          maxWidth: 600,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: '0 0 24px', fontSize: 24, fontWeight: 700 }}>
          Edit Artifact
        </h3>

        {/* File Info (read-only) */}
        <div style={{
          marginBottom: 20,
          padding: 16,
          borderRadius: 8,
          background: 'var(--bg)',
          border: '1px solid var(--border)'
        }}>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>
            Original File (cannot be changed)
          </div>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
            {artifact.file_path ? artifact.file_path.split('/').pop() : artifact.title}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
            {(artifact.file_size / 1024).toFixed(1)} KB • Uploaded {new Date(artifact.created_at).toLocaleDateString()}
          </div>
        </div>

        {/* Title */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
            Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter artifact title"
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              fontSize: 14,
              background: 'var(--bg)',
            }}
          />
        </div>

        {/* Description */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe this artifact..."
            rows={3}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              fontSize: 14,
              background: 'var(--bg)',
              resize: 'vertical',
            }}
          />
        </div>

        {/* Artifact Type */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
            Artifact Type *
          </label>
          <select
            value={artifactType}
            onChange={(e) => setArtifactType(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              fontSize: 14,
              background: 'var(--bg)',
            }}
          >
            <option value="source_code">💻 Source Code</option>
            <option value="test_case">✅ Test Case</option>
            <option value="uml_diagram">📊 UML Diagram</option>
            <option value="requirements_doc">📋 Requirements Document</option>
            <option value="bug_report">🐛 Bug Report</option>
            <option value="documentation">📖 Documentation</option>
            <option value="design_diagram">🎨 Design Diagram</option>
            <option value="user_story">📝 User Story</option>
            <option value="other">📄 Other</option>
          </select>
          {/* Preview badge */}
          <div style={{ marginTop: 8 }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              background: getArtifactColor(artifactType).bg,
              color: getArtifactColor(artifactType).text
            }}>
              <span>{getArtifactIcon(artifactType)}</span>
              <span>{getArtifactTypeLabel(artifactType)}</span>
            </span>
          </div>
        </div>

        {/* Programming Language (conditional) */}
        {(artifactType === 'source_code' || artifactType === 'test_case') && (
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
              Programming Language
            </label>
            <select
              value={programmingLanguage}
              onChange={(e) => setProgrammingLanguage(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: 14,
                background: 'var(--bg)',
              }}
            >
              <option value="">Select language...</option>
              <option value="Java">Java</option>
              <option value="Python">Python</option>
              <option value="JavaScript">JavaScript</option>
              <option value="TypeScript">TypeScript</option>
              <option value="C++">C++</option>
              <option value="C">C</option>
              <option value="C#">C#</option>
              <option value="Go">Go</option>
              <option value="Rust">Rust</option>
              <option value="Ruby">Ruby</option>
              <option value="PHP">PHP</option>
              <option value="Swift">Swift</option>
              <option value="Kotlin">Kotlin</option>
              <option value="Other">Other</option>
            </select>
          </div>
        )}

        {/* Generation Method */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
            Generation Method
          </label>
          <select
            value={generationMethod}
            onChange={(e) => setGenerationMethod(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              fontSize: 14,
              background: 'var(--bg)',
            }}
          >
            <option value="human">Human-Created</option>
            <option value="ai_generated">AI-Generated</option>
            <option value="hybrid">Hybrid (Human + AI)</option>
            <option value="external_tool">External Tool</option>
          </select>
        </div>

        {/* AI Tool (conditional) */}
        {generationMethod === 'ai_generated' && (
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
              AI Tool Used
            </label>
            <input
              type="text"
              value={aiTool}
              onChange={(e) => setAiTool(e.target.value)}
              placeholder="e.g., ChatGPT, GitHub Copilot, Claude"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: 14,
                background: 'var(--bg)',
              }}
            />
          </div>
        )}

        {/* External Tool (conditional) */}
        {generationMethod === 'external_tool' && (
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
              External Tool Name
            </label>
            <input
              type="text"
              value={externalTool}
              onChange={(e) => setExternalTool(e.target.value)}
              placeholder="e.g., JUnit Generator, Swagger"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: 14,
                background: 'var(--bg)',
              }}
            />
          </div>
        )}

        {/* Author */}
        {generationMethod === 'human' && (
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
              Author
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Author name (optional)"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: 14,
                background: 'var(--bg)',
              }}
            />
          </div>
        )}

        {/* Tags */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
            Tags
          </label>
          <TagInput
            tags={tags}
            onChange={setTags}
            suggestions={getSuggestedTags(artifactType, programmingLanguage)}
            maxTags={10}
            placeholder="Add tags (press Enter or comma)"
          />
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
            Add tags to categorize and organize your artifacts
          </div>
        </div>

        {/* Public/Private Toggle */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: 14 }}>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              style={{ marginRight: 8, width: 18, height: 18, cursor: 'pointer' }}
            />
            <span style={{ fontWeight: 500 }}>Make this artifact public</span>
          </label>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 26, marginTop: 4 }}>
            Public artifacts can be viewed and used by other researchers
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div
            style={{
              padding: 12,
              borderRadius: 8,
              background: '#fed7d7',
              color: '#c53030',
              marginBottom: 20,
              fontSize: 14,
            }}
          >
            {error}
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={saving}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              cursor: saving ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 600,
              opacity: saving ? 0.5 : 1,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: '10px 24px',
              borderRadius: 8,
              border: 'none',
              background: saving ? 'var(--muted)' : 'var(--accent)',
              color: 'white',
              cursor: saving ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
