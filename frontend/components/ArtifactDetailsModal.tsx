import React from 'react'
import {
  getArtifactIcon,
  getArtifactColor,
  getArtifactTypeLabel,
  getGenerationMethodIcon,
  getGenerationMethodColor,
  getGenerationMethodLabel,
  getProgrammingLanguageIcon,
  formatFileSize,
  formatDate,
} from '../utils/artifactHelpers'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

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
  file_hash: string | null
  mime_type: string | null
  created_at: string
  updated_at: string
  tags?: Array<{ id: number; tag_name: string }>
  studies?: Array<{ id: number; title: string }>
}

type Props = {
  artifact: Artifact
  onClose: () => void
  onEdit?: () => void
  onDownload?: () => void
  onDelete?: () => void
}

export default function ArtifactDetailsModal({ artifact, onClose, onEdit, onDownload, onDelete }: Props) {
  const typeColor = getArtifactColor(artifact.type)
  const genMethodColor = getGenerationMethodColor(artifact.generation_method)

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
          maxWidth: 700,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
          <div style={{ flex: 1 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 24, fontWeight: 700, lineHeight: 1.2 }}>
              {artifact.title}
            </h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {/* Type Badge */}
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 600,
                background: typeColor.bg,
                color: typeColor.text
              }}>
                <span>{getArtifactIcon(artifact.type)}</span>
                <span>{getArtifactTypeLabel(artifact.type)}</span>
              </span>
              {/* Generation Method Badge */}
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 500,
                background: genMethodColor.bg,
                color: genMethodColor.text
              }}>
                <span>{getGenerationMethodIcon(artifact.generation_method)}</span>
                <span>{getGenerationMethodLabel(artifact.generation_method)}</span>
              </span>
              {/* Public/Private Badge */}
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 10px',
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 500,
                background: artifact.is_public ? '#dbeafe' : '#f3f4f6',
                color: artifact.is_public ? '#1e40af' : '#6b7280'
              }}>
                <span>{artifact.is_public ? '🌐' : '🔒'}</span>
                <span>{artifact.is_public ? 'Public' : 'Private'}</span>
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: 8,
              borderRadius: 6,
              border: 'none',
              background: 'var(--bg)',
              cursor: 'pointer',
              fontSize: 18,
              lineHeight: 1,
              color: 'var(--muted)',
            }}
            title="Close"
          >
            ✕
          </button>
        </div>

        {/* Description */}
        {artifact.description && (
          <div style={{ marginBottom: 24 }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>
              Description
            </h4>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--text)' }}>
              {artifact.description}
            </p>
          </div>
        )}

        {/* Metadata Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
          {/* Programming Language */}
          {artifact.programming_language && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
                Programming Language
              </div>
              <div style={{ fontSize: 14, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>{getProgrammingLanguageIcon(artifact.programming_language)}</span>
                <span>{artifact.programming_language}</span>
              </div>
            </div>
          )}

          {/* Author */}
          {artifact.author && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
                Author
              </div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{artifact.author}</div>
            </div>
          )}

          {/* File Size */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
              File Size
            </div>
            <div style={{ fontSize: 14, fontWeight: 500 }}>{formatFileSize(artifact.file_size)}</div>
          </div>

          {/* File Name */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
              File Name
            </div>
            <div style={{ fontSize: 14, fontWeight: 500, wordBreak: 'break-all' }}>
              {artifact.file_path.split('/').pop()}
            </div>
          </div>

          {/* Upload Date */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
              Uploaded
            </div>
            <div style={{ fontSize: 14, fontWeight: 500 }}>{formatDate(artifact.created_at)}</div>
          </div>

          {/* Last Modified */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
              Last Modified
            </div>
            <div style={{ fontSize: 14, fontWeight: 500 }}>{formatDate(artifact.updated_at)}</div>
          </div>

          {/* MIME Type */}
          {artifact.mime_type && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
                MIME Type
              </div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{artifact.mime_type}</div>
            </div>
          )}

          {/* File Hash */}
          {artifact.file_hash && (
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 6 }}>
                File Hash (SHA-256)
              </div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', wordBreak: 'break-all', color: 'var(--text)', background: 'var(--bg)', padding: 8, borderRadius: 4 }}>
                {artifact.file_hash}
              </div>
            </div>
          )}
        </div>

        {/* Tags */}
        {artifact.tags && artifact.tags.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>
              Tags
            </h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {artifact.tags.map((tag) => (
                <span
                  key={tag.id}
                  style={{
                    display: 'inline-block',
                    padding: '6px 12px',
                    borderRadius: 6,
                    background: '#dbeafe',
                    color: '#1e40af',
                    fontSize: 12,
                    fontWeight: 500,
                  }}
                >
                  {tag.tag_name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Studies */}
        {artifact.studies && artifact.studies.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>
              Used in Studies
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {artifact.studies.map((study) => (
                <div
                  key={study.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 6,
                    background: 'var(--bg)',
                    fontSize: 14,
                    fontWeight: 500,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <span style={{ fontSize: 16 }}>📊</span>
                  <span>{study.title}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          {onEdit && (
            <button
              onClick={() => {
                onEdit()
                onClose()
              }}
              style={{
                padding: '10px 20px',
                borderRadius: 8,
                border: 'none',
                background: '#10b981',
                color: 'white',
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              ✏️ Edit
            </button>
          )}
          {onDownload && (
            <button
              onClick={() => {
                onDownload()
                onClose()
              }}
              style={{
                padding: '10px 20px',
                borderRadius: 8,
                border: 'none',
                background: '#3b82f6',
                color: 'white',
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              ⬇️ Download
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => {
                if (confirm(`Are you sure you want to delete "${artifact.title}"? This action cannot be undone.`)) {
                  onDelete()
                  onClose()
                }
              }}
              style={{
                padding: '10px 20px',
                borderRadius: 8,
                border: 'none',
                background: '#ef4444',
                color: 'white',
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              🗑️ Delete
            </button>
          )}
          <button
            onClick={onClose}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              cursor: 'pointer',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
