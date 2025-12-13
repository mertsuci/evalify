import React, { useState, useEffect } from 'react'
import {
  getCollectionArtifacts,
  removeArtifactsFromCollection,
  updateCollection,
  type PaginatedArtifacts,
  type CollectionArtifact,
} from '../utils/collectionApi'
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

type Props = {
  collectionId: number
  onRefresh?: () => void
}

export default function CollectionView({ collectionId, onRefresh }: Props) {
  const [data, setData] = useState<PaginatedArtifacts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedArtifactIds, setSelectedArtifactIds] = useState<number[]>([])
  const [editingName, setEditingName] = useState(false)
  const [editingDescription, setEditingDescription] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [sortBy, setSortBy] = useState<'created_at' | 'title' | 'type' | 'file_size'>(
    'created_at'
  )
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)

  const fetchArtifacts = async () => {
    try {
      setLoading(true)
      const result = await getCollectionArtifacts(collectionId, {
        page,
        page_size: 50,
        sort_by: sortBy,
        sort_order: sortOrder,
      })
      setData(result)
      setName(result.collection_name)
      setError('')
    } catch (err: any) {
      setError(err.message || 'Failed to load collection')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchArtifacts()
    setSelectedArtifactIds([])
  }, [collectionId, page, sortBy, sortOrder])

  const handleUpdateName = async () => {
    if (!name.trim()) return

    try {
      await updateCollection(collectionId, { name: name.trim() })
      setEditingName(false)
      onRefresh?.()
    } catch (err: any) {
      alert('Failed to update name: ' + err.message)
    }
  }

  const handleUpdateDescription = async () => {
    try {
      await updateCollection(collectionId, { description: description.trim() })
      setEditingDescription(false)
      onRefresh?.()
    } catch (err: any) {
      alert('Failed to update description: ' + err.message)
    }
  }

  const handleRemoveSelected = async () => {
    if (selectedArtifactIds.length === 0) return

    if (
      !confirm(
        `Remove ${selectedArtifactIds.length} artifact${
          selectedArtifactIds.length > 1 ? 's' : ''
        } from this collection? (Artifacts will not be deleted)`
      )
    ) {
      return
    }

    try {
      await removeArtifactsFromCollection(collectionId, selectedArtifactIds)
      setSelectedArtifactIds([])
      fetchArtifacts()
      onRefresh?.()
    } catch (err: any) {
      alert('Failed to remove artifacts: ' + err.message)
    }
  }

  const handleDownloadArtifact = async (artifactId: number, title: string) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/artifacts/${artifactId}/download`, {
        headers: { 'X-User-Id': token },
      })

      if (!res.ok) throw new Error('Download failed')

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = title
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (err) {
      alert('Failed to download artifact')
    }
  }

  const toggleSelectArtifact = (artifactId: number) => {
    setSelectedArtifactIds((prev) =>
      prev.includes(artifactId)
        ? prev.filter((id) => id !== artifactId)
        : [...prev, artifactId]
    )
  }

  const toggleSelectAll = () => {
    if (selectedArtifactIds.length === data?.artifacts.length) {
      setSelectedArtifactIds([])
    } else {
      setSelectedArtifactIds(data?.artifacts.map((a) => a.id) || [])
    }
  }

  if (loading) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--muted)',
        }}
      >
        Loading collection...
      </div>
    )
  }

  if (error) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--danger)',
        }}
      >
        {error}
      </div>
    )
  }

  if (!data) return null

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
        {/* Collection Name */}
        {editingName ? (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleUpdateName()
                if (e.key === 'Escape') {
                  setName(data.collection_name)
                  setEditingName(false)
                }
              }}
              autoFocus
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--accent)',
                fontSize: 20,
                fontWeight: 700,
              }}
            />
            <button
              onClick={handleUpdateName}
              style={{
                padding: '8px 16px',
                borderRadius: 6,
                border: 'none',
                background: 'var(--accent)',
                color: 'white',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Save
            </button>
            <button
              onClick={() => {
                setName(data.collection_name)
                setEditingName(false)
              }}
              style={{
                padding: '8px 16px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'transparent',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        ) : (
          <h2
            onClick={() => setEditingName(true)}
            style={{
              margin: '0 0 8px',
              fontSize: 24,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-block',
            }}
            title="Click to edit"
          >
            {data.collection_name}
          </h2>
        )}

        {/* Collection Description */}
        {editingDescription ? (
          <div style={{ marginBottom: 16 }}>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDescription('')
                  setEditingDescription(false)
                }
              }}
              autoFocus
              rows={2}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--accent)',
                fontSize: 14,
                resize: 'vertical',
              }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button
                onClick={handleUpdateDescription}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: 'var(--accent)',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                Save
              </button>
              <button
                onClick={() => {
                  setDescription('')
                  setEditingDescription(false)
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: 13,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p
            onClick={() => setEditingDescription(true)}
            style={{
              margin: '0 0 16px',
              fontSize: 14,
              color: 'var(--muted)',
              cursor: 'pointer',
            }}
            title="Click to add description"
          >
            {description || 'Add description...'}
          </p>
        )}

        {/* Stats */}
        <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 16 }}>
          {data.total_artifacts} artifact{data.total_artifacts !== 1 ? 's' : ''}
          {selectedArtifactIds.length > 0 &&
            ` • ${selectedArtifactIds.length} selected`}
        </div>

        {/* Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {/* Selection Controls */}
          {data.artifacts.length > 0 && (
            <>
              <button
                onClick={toggleSelectAll}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                {selectedArtifactIds.length === data.artifacts.length
                  ? '☑ Deselect All'
                  : '☐ Select All'}
              </button>

              {selectedArtifactIds.length > 0 && (
                <button
                  onClick={handleRemoveSelected}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: 'none',
                    background: 'var(--danger-bg)',
                    color: 'var(--danger)',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  🗑️ Remove Selected ({selectedArtifactIds.length})
                </button>
              )}
            </>
          )}

          <div style={{ flex: 1 }} />

          {/* Sort Controls */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            style={{
              padding: '8px 10px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              fontSize: 13,
              background: 'var(--bg)',
            }}
          >
            <option value="created_at">Sort by Date</option>
            <option value="title">Sort by Name</option>
            <option value="type">Sort by Type</option>
            <option value="file_size">Sort by Size</option>
          </select>

          <button
            onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            style={{
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'transparent',
              cursor: 'pointer',
              fontSize: 16,
            }}
            title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
          >
            {sortOrder === 'asc' ? '↑' : '↓'}
          </button>

          {/* View Mode Toggle */}
          <div
            style={{
              display: 'flex',
              border: '1px solid var(--border)',
              borderRadius: 6,
              overflow: 'hidden',
            }}
          >
            <button
              onClick={() => setViewMode('grid')}
              style={{
                padding: '8px 12px',
                border: 'none',
                background: viewMode === 'grid' ? 'var(--accent)' : 'transparent',
                color: viewMode === 'grid' ? 'white' : 'inherit',
                cursor: 'pointer',
              }}
            >
              ⊞ Grid
            </button>
            <button
              onClick={() => setViewMode('list')}
              style={{
                padding: '8px 12px',
                border: 'none',
                borderLeft: '1px solid var(--border)',
                background: viewMode === 'list' ? 'var(--accent)' : 'transparent',
                color: viewMode === 'list' ? 'white' : 'inherit',
                cursor: 'pointer',
              }}
            >
              ☰ List
            </button>
          </div>
        </div>
      </div>

      {/* Artifacts */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
        {data.artifacts.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: 60,
              color: 'var(--muted)',
            }}
          >
            <div style={{ fontSize: 48, marginBottom: 16 }}>📁</div>
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
              No artifacts in this collection
            </div>
            <div style={{ fontSize: 14 }}>
              Add artifacts from your library to organize them here
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 16,
            }}
          >
            {data.artifacts.map((artifact) => (
              <ArtifactCard
                key={artifact.id}
                artifact={artifact}
                selected={selectedArtifactIds.includes(artifact.id)}
                onToggleSelect={() => toggleSelectArtifact(artifact.id)}
                onDownload={() => handleDownloadArtifact(artifact.id, artifact.title)}
              />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.artifacts.map((artifact) => (
              <ArtifactListItem
                key={artifact.id}
                artifact={artifact}
                selected={selectedArtifactIds.includes(artifact.id)}
                onToggleSelect={() => toggleSelectArtifact(artifact.id)}
                onDownload={() => handleDownloadArtifact(artifact.id, artifact.title)}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {data.total_pages > 1 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 12,
              marginTop: 32,
            }}
          >
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              style={{
                padding: '8px 16px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'transparent',
                cursor: page === 1 ? 'not-allowed' : 'pointer',
                opacity: page === 1 ? 0.5 : 1,
              }}
            >
              ← Previous
            </button>
            <span style={{ fontSize: 14, color: 'var(--muted)' }}>
              Page {page} of {data.total_pages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
              disabled={page === data.total_pages}
              style={{
                padding: '8px 16px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'transparent',
                cursor: page === data.total_pages ? 'not-allowed' : 'pointer',
                opacity: page === data.total_pages ? 0.5 : 1,
              }}
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// Artifact Card Component (Grid View)
function ArtifactCard({
  artifact,
  selected,
  onToggleSelect,
  onDownload,
}: {
  artifact: CollectionArtifact
  selected: boolean
  onToggleSelect: () => void
  onDownload: () => void
}) {
  const colors = getArtifactColor(artifact.type)

  return (
    <div
      style={{
        border: `2px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: 12,
        padding: 16,
        background: selected ? 'rgba(59, 130, 246, 0.05)' : 'var(--panel-bg)',
        cursor: 'pointer',
        transition: 'all 0.2s',
      }}
      onClick={onToggleSelect}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
        <span style={{ fontSize: 32 }}>{getArtifactIcon(artifact.type)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontWeight: 600,
              fontSize: 14,
              marginBottom: 4,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={artifact.title}
          >
            {artifact.title}
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              borderRadius: 4,
              fontSize: 11,
              fontWeight: 600,
              background: colors.bg,
              color: colors.text,
            }}
          >
            {getArtifactTypeLabel(artifact.type)}
          </div>
        </div>
      </div>

      {/* Tags */}
      {artifact.tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 12 }}>
          {artifact.tags.slice(0, 3).map((tag) => (
            <span
              key={tag.id}
              style={{
                fontSize: 11,
                padding: '2px 6px',
                borderRadius: 4,
                background: 'var(--bg)',
                color: 'var(--muted)',
              }}
            >
              {tag.tag_name}
            </span>
          ))}
          {artifact.tags.length > 3 && (
            <span
              style={{
                fontSize: 11,
                padding: '2px 6px',
                borderRadius: 4,
                background: 'var(--bg)',
                color: 'var(--muted)',
              }}
            >
              +{artifact.tags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 12,
          color: 'var(--muted)',
        }}
      >
        <span>{(artifact.file_size / 1024).toFixed(1)} KB</span>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDownload()
          }}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: 16,
            padding: 4,
          }}
          title="Download"
        >
          ⬇️
        </button>
      </div>
    </div>
  )
}

// Artifact List Item Component (List View)
function ArtifactListItem({
  artifact,
  selected,
  onToggleSelect,
  onDownload,
}: {
  artifact: CollectionArtifact
  selected: boolean
  onToggleSelect: () => void
  onDownload: () => void
}) {
  const colors = getArtifactColor(artifact.type)

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '12px 16px',
        border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: 8,
        background: selected ? 'rgba(59, 130, 246, 0.05)' : 'var(--panel-bg)',
        cursor: 'pointer',
        transition: 'all 0.15s',
      }}
      onClick={onToggleSelect}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={onToggleSelect}
        style={{ width: 18, height: 18, cursor: 'pointer' }}
      />
      <span style={{ fontSize: 24 }}>{getArtifactIcon(artifact.type)}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{artifact.title}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12 }}>
          <span
            style={{
              display: 'inline-flex',
              padding: '2px 6px',
              borderRadius: 4,
              fontWeight: 600,
              background: colors.bg,
              color: colors.text,
            }}
          >
            {getArtifactTypeLabel(artifact.type)}
          </span>
          <span style={{ color: 'var(--muted)' }}>
            {(artifact.file_size / 1024).toFixed(1)} KB
          </span>
          {artifact.programming_language && (
            <span style={{ color: 'var(--muted)' }}>{artifact.programming_language}</span>
          )}
        </div>
      </div>
      {artifact.tags.length > 0 && (
        <div style={{ display: 'flex', gap: 4 }}>
          {artifact.tags.slice(0, 3).map((tag) => (
            <span
              key={tag.id}
              style={{
                fontSize: 11,
                padding: '4px 8px',
                borderRadius: 4,
                background: 'var(--bg)',
                color: 'var(--muted)',
              }}
            >
              {tag.tag_name}
            </span>
          ))}
        </div>
      )}
      <button
        onClick={(e) => {
          e.stopPropagation()
          onDownload()
        }}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          fontSize: 18,
          padding: 8,
        }}
        title="Download"
      >
        ⬇️
      </button>
    </div>
  )
}
