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

// File extension to artifact type mapping
const detectArtifactType = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() || ''
  const typeMap: Record<string, string> = {
    'java': 'source_code',
    'py': 'source_code',
    'js': 'source_code',
    'ts': 'source_code',
    'tsx': 'source_code',
    'jsx': 'source_code',
    'cpp': 'source_code',
    'c': 'source_code',
    'cs': 'source_code',
    'go': 'source_code',
    'rs': 'source_code',
    'css': 'source_code',
    'scss': 'source_code',
    'html': 'source_code',
    'xml': 'source_code',
    'json': 'source_code',
    'yaml': 'source_code',
    'yml': 'source_code',
    'txt': 'documentation',
    'md': 'documentation',
    'pdf': 'requirements_doc',
    'doc': 'requirements_doc',
    'docx': 'requirements_doc',
    'png': 'design_diagram',
    'jpg': 'design_diagram',
    'jpeg': 'design_diagram',
    'gif': 'design_diagram',
    'svg': 'design_diagram',
    'webp': 'design_diagram',
    'bmp': 'design_diagram',
    'csv': 'documentation',
    'pkl': 'documentation',
  }
  return typeMap[ext] || 'other'
}

// File extension to programming language mapping
const detectProgrammingLanguage = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() || ''
  const langMap: Record<string, string> = {
    'java': 'Java',
    'py': 'Python',
    'js': 'JavaScript',
    'ts': 'TypeScript',
    'tsx': 'TypeScript',
    'jsx': 'JavaScript',
    'cpp': 'C++',
    'c': 'C',
    'cs': 'C#',
    'go': 'Go',
    'rs': 'Rust',
    'rb': 'Ruby',
    'php': 'PHP',
    'swift': 'Swift',
    'kt': 'Kotlin',
    'css': 'CSS',
    'scss': 'SCSS',
    'html': 'HTML',
    'xml': 'XML',
    'json': 'JSON',
    'yaml': 'YAML',
    'yml': 'YAML',
    'csv': 'CSV',
    'pkl': 'Pickle',
  }
  return langMap[ext] || ''
}

type Props = {
  onClose: () => void
  onUploaded?: (artifact: any) => void
}

export default function UploadArtifactModal({ onClose, onUploaded }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [artifactType, setArtifactType] = useState('source_code')
  const [programmingLanguage, setProgrammingLanguage] = useState('')
  const [generationMethod, setGenerationMethod] = useState('human')
  const [aiTool, setAiTool] = useState('')
  const [externalTool, setExternalTool] = useState('')
  const [author, setAuthor] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [tags, setTags] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState('')
  const [dragActive, setDragActive] = useState(false)

  // Auto-fill fields when file is selected
  useEffect(() => {
    if (file) {
      if (!title) setTitle(file.name)
      const detectedType = detectArtifactType(file.name)
      setArtifactType(detectedType)

      if (detectedType === 'source_code') {
        const detectedLang = detectProgrammingLanguage(file.name)
        if (detectedLang) setProgrammingLanguage(detectedLang)
      }
    }
  }, [file])

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const files = Array.from(e.dataTransfer.files || [])
    if (files.length > 0) {
      setFile(files[0])
      setError('')
    }
  }

  const handleFilePick = (fileList: FileList | null) => {
    if (fileList && fileList.length > 0) {
      setFile(fileList[0])
      setError('')
    }
  }

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a file to upload')
      return
    }

    if (!title.trim()) {
      setError('Please provide a title for the artifact')
      return
    }

    const token = getAuthToken()
    if (!token) {
      setError('You must be logged in to upload artifacts')
      return
    }

    setUploading(true)
    setError('')
    setUploadProgress(0)

    const formData = new FormData()
    formData.append('file', file)
    formData.append('title', title.trim())
    formData.append('description', description.trim())
    formData.append('type', artifactType)

    if (programmingLanguage && (artifactType === 'source_code' || artifactType === 'test_case')) {
      formData.append('programming_language', programmingLanguage)
    }

    formData.append('generation_method', generationMethod)

    if (generationMethod === 'ai_generated' && aiTool) {
      formData.append('author', `AI: ${aiTool}`)
    } else if (generationMethod === 'external_tool' && externalTool) {
      formData.append('author', `Tool: ${externalTool}`)
    } else if (author) {
      formData.append('author', author)
    }

    formData.append('is_public', isPublic.toString())

    try {
      // Simulate progress for better UX
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + 10, 90))
      }, 200)

      const res = await fetch(`${API}/api/artifacts/`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      })

      clearInterval(progressInterval)
      setUploadProgress(100)

      if (!res.ok) {
        let msg = `Upload failed (${res.status})`
        try {
          const data = await res.json()
          msg = data.detail || JSON.stringify(data)
        } catch {}
        setError(msg)
        setUploading(false)
        return
      }

      const artifact = await res.json()

      // Add tags if any
      if (tags.length > 0) {
        for (const tag of tags) {
          try {
            await fetch(`${API}/api/artifacts/${artifact.id}/tags`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ tag_name: tag }),
            })
          } catch (tagErr) {
            console.error('Failed to add tag:', tag, tagErr)
            // Continue with other tags even if one fails
          }
        }
      }

      // Success!
      setTimeout(() => {
        onUploaded?.(artifact)
        onClose()
      }, 500)

    } catch (err: any) {
      setError('Network error while uploading artifact: ' + (err.message || err))
      setUploading(false)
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
          Upload New Artifact
        </h3>

        {/* File Upload Area */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
            File *
          </label>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleFileDrop}
            onClick={() => document.getElementById('artifact-file-input')?.click()}
            style={{
              border: `2px dashed ${dragActive ? 'var(--accent)' : 'var(--border)'}`,
              borderRadius: 8,
              padding: 32,
              textAlign: 'center',
              background: dragActive ? 'rgba(99, 102, 241, 0.05)' : 'var(--bg)',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ fontSize: 48, marginBottom: 12 }}>📤</div>
            {file ? (
              <>
                <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 4 }}>{file.name}</div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {(file.size / 1024).toFixed(1)} KB • Click to change
                </div>
              </>
            ) : (
              <>
                <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 4 }}>
                  Drag and drop file here
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  or click to browse
                </div>
              </>
            )}
            <input
              id="artifact-file-input"
              type="file"
              style={{ display: 'none' }}
              onChange={(e) => handleFilePick(e.target.files)}
              accept=".txt,.pdf,.png,.jpg,.jpeg,.gif,.java,.py,.cpp,.c,.cs,.js,.ts,.go,.rs"
            />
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

        {/* Upload Progress */}
        {uploading && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>Uploading...</span>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>{uploadProgress}%</span>
            </div>
            <div style={{ height: 8, background: 'var(--bg)', borderRadius: 4, overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${uploadProgress}%`,
                  background: 'var(--accent)',
                  transition: 'width 0.3s',
                }}
              />
            </div>
          </div>
        )}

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
            disabled={uploading}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              cursor: uploading ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 600,
              opacity: uploading ? 0.5 : 1,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={!file || uploading}
            style={{
              padding: '10px 24px',
              borderRadius: 8,
              border: 'none',
              background: !file || uploading ? 'var(--muted)' : 'var(--accent)',
              color: 'white',
              cursor: !file || uploading ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {uploading ? 'Uploading...' : 'Upload Artifact'}
          </button>
        </div>
      </div>
    </div>
  )
}
