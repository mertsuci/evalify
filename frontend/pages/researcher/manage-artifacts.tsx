import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import CollectionsSidebar from '../../components/CollectionsSidebar'
import CollectionView from '../../components/CollectionView'
import UploadArtifactModal from '../../components/UploadArtifactModal'
import {
  getArtifactIcon,
  getArtifactColor,
  getArtifactTypeLabel,
} from '../../utils/artifactHelpers'
import { addArtifactsToCollection, listCollections } from '../../utils/collectionApi'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try {
    return localStorage.getItem('authToken') || ''
  } catch {
    return ''
  }
}

type Artifact = {
  id: number
  title: string
  description: string
  type: string
  file_size: number
  file_hash: string
  programming_language: string
  generation_method: string
  author: string
  created_at: string
  tags: Array<{ id: number; tag_name: string }>
}

export default function ManageArtifactsPage() {
  const router = useRouter()
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null)
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [selectedArtifactIds, setSelectedArtifactIds] = useState<number[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState<string>('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [refreshKey, setRefreshKey] = useState(0)
  const [showAddToCollectionMenu, setShowAddToCollectionMenu] = useState(false)
  const [collections, setCollections] = useState<any[]>([])

  // Fetch all user artifacts
  const fetchArtifacts = async () => {
    try {
      setLoading(true)
      const token = getAuthToken()
      const res = await fetch(`${API}/api/artifacts/all/`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!res.ok) throw new Error('Failed to fetch artifacts')

      const data = await res.json()
      setArtifacts(data.artifacts || [])
      setError('')
    } catch (err: any) {
      setError(err.message || 'Failed to load artifacts')
    } finally {
      setLoading(false)
    }
  }

  // Fetch collections for add to collection menu
  const fetchCollections = async () => {
    try {
      const data = await listCollections()
      setCollections(data.collections)
    } catch (err) {
      console.error('Failed to fetch collections', err)
    }
  }

  useEffect(() => {
    fetchArtifacts()
    fetchCollections()
  }, [refreshKey])

  const handleRefresh = () => {
    setRefreshKey((k) => k + 1)
    setSelectedArtifactIds([])
  }

  const handleAddToCollection = async (collectionId: number) => {
    if (selectedArtifactIds.length === 0) return

    try {
      await addArtifactsToCollection(collectionId, selectedArtifactIds)
      alert(`Added ${selectedArtifactIds.length} artifacts to collection`)
      setSelectedArtifactIds([])
      setShowAddToCollectionMenu(false)
      handleRefresh()
    } catch (err: any) {
      alert('Failed to add to collection: ' + err.message)
    }
  }

  const toggleSelectArtifact = (artifactId: number) => {
    setSelectedArtifactIds((prev) =>
      prev.includes(artifactId) ? prev.filter((id) => id !== artifactId) : [...prev, artifactId]
    )
  }

  const toggleSelectAll = () => {
    if (selectedArtifactIds.length === filteredArtifacts.length) {
      setSelectedArtifactIds([])
    } else {
      setSelectedArtifactIds(filteredArtifacts.map((a) => a.id))
    }
  }

  const handleDownloadArtifact = async (artifactId: number, title: string) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/artifacts/${artifactId}/download`, {
        headers: { Authorization: `Bearer ${token}` },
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

  // Filter artifacts
  const filteredArtifacts = artifacts.filter((artifact) => {
    const matchesSearch =
      artifact.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      artifact.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      artifact.tags.some((tag) => tag.tag_name.toLowerCase().includes(searchTerm.toLowerCase()))

    const matchesType = filterType === 'all' || artifact.type === filterType

    return matchesSearch && matchesType
  })

  // Get unique artifact types for filter
  const artifactTypes = Array.from(new Set(artifacts.map((a) => a.type)))

  return (
    <div
      style={{
        display: 'flex',
        height: '100vh',
        background: 'var(--bg)',
        color: 'var(--text)',
      }}
    >
      {/* Sidebar */}
      <CollectionsSidebar
        selectedCollectionId={selectedCollectionId}
        onSelectCollection={setSelectedCollectionId}
        onRefresh={handleRefresh}
      />

      {/* Main Content */}
      {selectedCollectionId !== null ? (
        <CollectionView collectionId={selectedCollectionId} onRefresh={handleRefresh} />
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Header */}
          <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 16,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>All Artifacts</h2>
              <button
                onClick={() => setShowUploadModal(true)}
                style={{
                  padding: '10px 20px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'var(--accent)',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: 14,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span>📤</span>
                <span>Upload Artifact</span>
              </button>
            </div>

            {/* Stats */}
            <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 16 }}>
              {filteredArtifacts.length} artifact{filteredArtifacts.length !== 1 ? 's' : ''}
              {selectedArtifactIds.length > 0 && ` • ${selectedArtifactIds.length} selected`}
            </div>

            {/* Toolbar */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
              {/* Search */}
              <input
                type="text"
                placeholder="Search artifacts..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  flex: '1 1 300px',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  fontSize: 14,
                }}
              />

              {/* Type Filter */}
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  fontSize: 14,
                  background: 'var(--bg)',
                }}
              >
                <option value="all">All Types</option>
                {artifactTypes.map((type) => (
                  <option key={type} value={type}>
                    {getArtifactTypeLabel(type)}
                  </option>
                ))}
              </select>

              {/* View Mode */}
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
                    fontSize: 14,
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
                    fontSize: 14,
                  }}
                >
                  ☰ List
                </button>
              </div>
            </div>

            {/* Selection Actions */}
            {filteredArtifacts.length > 0 && (
              <div style={{ display: 'flex', gap: 12 }}>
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
                  {selectedArtifactIds.length === filteredArtifacts.length
                    ? '☑ Deselect All'
                    : '☐ Select All'}
                </button>

                {selectedArtifactIds.length > 0 && (
                  <div style={{ position: 'relative' }}>
                    <button
                      onClick={() => setShowAddToCollectionMenu(!showAddToCollectionMenu)}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 6,
                        border: 'none',
                        background: 'var(--accent)',
                        color: 'white',
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      📁 Add to Collection ({selectedArtifactIds.length})
                    </button>

                    {showAddToCollectionMenu && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          marginTop: 8,
                          background: 'white',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                          zIndex: 100,
                          minWidth: 200,
                          maxHeight: 300,
                          overflowY: 'auto',
                        }}
                      >
                        {collections.length === 0 ? (
                          <div
                            style={{
                              padding: 16,
                              fontSize: 13,
                              color: 'var(--muted)',
                              textAlign: 'center',
                            }}
                          >
                            No collections yet
                          </div>
                        ) : (
                          collections.map((collection) => (
                            <button
                              key={collection.id}
                              onClick={() => handleAddToCollection(collection.id)}
                              style={{
                                width: '100%',
                                padding: '10px 16px',
                                border: 'none',
                                background: 'transparent',
                                textAlign: 'left',
                                cursor: 'pointer',
                                fontSize: 14,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                              }}
                              onMouseEnter={(e) =>
                                (e.currentTarget.style.background = 'rgba(0, 0, 0, 0.05)')
                              }
                              onMouseLeave={(e) =>
                                (e.currentTarget.style.background = 'transparent')
                              }
                            >
                              <span>📁</span>
                              <span style={{ flex: 1 }}>{collection.name}</span>
                              <span
                                style={{
                                  fontSize: 11,
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  background: 'var(--bg)',
                                  color: 'var(--muted)',
                                }}
                              >
                                {collection.artifact_count}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Artifacts Grid/List */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
            {loading ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: 60,
                  color: 'var(--muted)',
                }}
              >
                Loading artifacts...
              </div>
            ) : error ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: 60,
                  color: '#c53030',
                }}
              >
                {error}
              </div>
            ) : filteredArtifacts.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: 60,
                  color: 'var(--muted)',
                }}
              >
                <div style={{ fontSize: 48, marginBottom: 16 }}>📦</div>
                <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
                  {searchTerm || filterType !== 'all'
                    ? 'No matching artifacts'
                    : 'No artifacts yet'}
                </div>
                <div style={{ fontSize: 14, marginBottom: 16 }}>
                  {searchTerm || filterType !== 'all'
                    ? 'Try adjusting your search or filters'
                    : 'Upload your first artifact to get started'}
                </div>
                {!searchTerm && filterType === 'all' && (
                  <button
                    onClick={() => setShowUploadModal(true)}
                    style={{
                      padding: '12px 24px',
                      borderRadius: 8,
                      border: 'none',
                      background: 'var(--accent)',
                      color: 'white',
                      cursor: 'pointer',
                      fontSize: 14,
                      fontWeight: 600,
                    }}
                  >
                    Upload Artifact
                  </button>
                )}
              </div>
            ) : viewMode === 'grid' ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                  gap: 16,
                }}
              >
                {filteredArtifacts.map((artifact) => (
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
                {filteredArtifacts.map((artifact) => (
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
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <UploadArtifactModal
          onClose={() => setShowUploadModal(false)}
          onUploaded={() => {
            setShowUploadModal(false)
            handleRefresh()
          }}
        />
      )}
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
  artifact: Artifact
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
        background: selected ? 'rgba(99, 102, 241, 0.05)' : 'var(--panel-bg)',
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
      {artifact.tags && artifact.tags.length > 0 && (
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
  artifact: Artifact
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
        background: selected ? 'rgba(99, 102, 241, 0.05)' : 'var(--panel-bg)',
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
      {artifact.tags && artifact.tags.length > 0 && (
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
