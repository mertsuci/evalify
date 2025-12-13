import React, { useState, useEffect } from 'react'
import { createCollection } from '../utils/collectionApi'
import {
  getArtifactIcon,
  getArtifactColor,
  getArtifactTypeLabel,
} from '../utils/artifactHelpers'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try {
    return localStorage.getItem('userId') || ''
  } catch {
    return ''
  }
}

type Artifact = {
  id: number
  title: string
  type: string
  file_size: number
  created_at: string
}

type Props = {
  onClose: () => void
  onCreated?: (collection: any) => void
  preselectedArtifactIds?: number[]
}

export default function CreateCollectionModal({
  onClose,
  onCreated,
  preselectedArtifactIds = [],
}: Props) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedArtifactIds, setSelectedArtifactIds] = useState<number[]>(preselectedArtifactIds)
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingArtifacts, setLoadingArtifacts] = useState(true)
  const [error, setError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [showArtifactSelector, setShowArtifactSelector] = useState(false)

  // Fetch user's artifacts
  useEffect(() => {
    const fetchArtifacts = async () => {
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/artifacts/all/`, {
          headers: { 'X-User-Id': token },
        })

        if (!res.ok) throw new Error('Failed to fetch artifacts')

        const data = await res.json()
        setArtifacts(data.artifacts || [])
      } catch (err: any) {
        console.error('Error fetching artifacts:', err)
        setError('Failed to load artifacts')
      } finally {
        setLoadingArtifacts(false)
      }
    }

    fetchArtifacts()
  }, [])

  const handleCreate = async () => {
    if (!name.trim()) {
      setError('Please enter a collection name')
      return
    }

    setLoading(true)
    setError('')

    try {
      const collection = await createCollection({
        name: name.trim(),
        description: description.trim(),
        artifact_ids: selectedArtifactIds,
      })

      onCreated?.(collection)
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to create collection')
    } finally {
      setLoading(false)
    }
  }

  const toggleArtifactSelection = (artifactId: number) => {
    setSelectedArtifactIds((prev) =>
      prev.includes(artifactId)
        ? prev.filter((id) => id !== artifactId)
        : [...prev, artifactId]
    )
  }

  const filteredArtifacts = artifacts.filter(
    (artifact) =>
      artifact.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      artifact.type.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const selectedArtifacts = artifacts.filter((a) => selectedArtifactIds.includes(a.id))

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
        <h3 style={{ margin: '0 0 24px', fontSize: 24, fontWeight: 700 }}>
          Create New Collection
        </h3>

        {/* Collection Name */}
        <div style={{ marginBottom: 16 }}>
          <label
            style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}
          >
            Collection Name *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Java Readability Study Q4 2024"
            maxLength={255}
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
        <div style={{ marginBottom: 20 }}>
          <label
            style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}
          >
            Description (Optional)
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the purpose of this collection..."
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

        {/* Selected Artifacts Summary */}
        {selectedArtifactIds.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
              Selected Artifacts ({selectedArtifactIds.length})
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                padding: 12,
                background: 'var(--bg)',
                borderRadius: 8,
                maxHeight: 120,
                overflowY: 'auto',
              }}
            >
              {selectedArtifacts.map((artifact) => (
                <div
                  key={artifact.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 10px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 500,
                    background: getArtifactColor(artifact.type).bg,
                    color: getArtifactColor(artifact.type).text,
                  }}
                >
                  <span>{getArtifactIcon(artifact.type)}</span>
                  <span>{artifact.title}</span>
                  <button
                    onClick={() => toggleArtifactSelection(artifact.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '0 2px',
                      fontSize: 14,
                      opacity: 0.7,
                    }}
                    title="Remove"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Add Artifacts Button */}
        <div style={{ marginBottom: 20 }}>
          <button
            onClick={() => setShowArtifactSelector(!showArtifactSelector)}
            style={{
              padding: '10px 16px',
              borderRadius: 8,
              border: '1px dashed var(--border)',
              background: 'var(--bg)',
              cursor: 'pointer',
              fontSize: 14,
              fontWeight: 600,
              color: 'var(--accent)',
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <span>{showArtifactSelector ? '▼' : '▶'}</span>
            <span>{showArtifactSelector ? 'Hide' : 'Add'} Artifacts (Optional)</span>
          </button>
        </div>

        {/* Artifact Selector */}
        {showArtifactSelector && (
          <div
            style={{
              marginBottom: 20,
              padding: 16,
              background: 'var(--bg)',
              borderRadius: 8,
              border: '1px solid var(--border)',
            }}
          >
            {loadingArtifacts ? (
              <div style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}>
                Loading artifacts...
              </div>
            ) : artifacts.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}>
                No artifacts available. Upload some artifacts first.
              </div>
            ) : (
              <>
                {/* Search */}
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search artifacts..."
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    fontSize: 13,
                    marginBottom: 12,
                  }}
                />

                {/* Artifact List */}
                <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                  {filteredArtifacts.length === 0 ? (
                    <div
                      style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}
                    >
                      No matching artifacts found
                    </div>
                  ) : (
                    filteredArtifacts.map((artifact) => (
                      <label
                        key={artifact.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          padding: '10px 12px',
                          borderRadius: 6,
                          cursor: 'pointer',
                          border: '1px solid transparent',
                          marginBottom: 6,
                          background: selectedArtifactIds.includes(artifact.id)
                            ? 'rgba(59, 130, 246, 0.1)'
                            : 'transparent',
                          transition: 'all 0.15s',
                        }}
                        onMouseEnter={(e) => {
                          if (!selectedArtifactIds.includes(artifact.id)) {
                            e.currentTarget.style.background = 'rgba(0, 0, 0, 0.05)'
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!selectedArtifactIds.includes(artifact.id)) {
                            e.currentTarget.style.background = 'transparent'
                          }
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedArtifactIds.includes(artifact.id)}
                          onChange={() => toggleArtifactSelection(artifact.id)}
                          style={{ width: 16, height: 16, cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: 18 }}>
                          {getArtifactIcon(artifact.type)}
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: 500,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {artifact.title}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                            {getArtifactTypeLabel(artifact.type)} •{' '}
                            {(artifact.file_size / 1024).toFixed(1)} KB
                          </div>
                        </div>
                      </label>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div
            style={{
              padding: 12,
              borderRadius: 8,
              background: 'var(--danger-bg)',
              color: 'var(--danger-text)',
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
            disabled={loading}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 600,
              opacity: loading ? 0.5 : 1,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={!name.trim() || loading}
            style={{
              padding: '10px 24px',
              borderRadius: 8,
              border: 'none',
              background: !name.trim() || loading ? 'var(--muted)' : 'var(--accent)',
              color: 'white',
              cursor: !name.trim() || loading ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {loading ? 'Creating...' : 'Create Collection'}
          </button>
        </div>
      </div>
    </div>
  )
}
