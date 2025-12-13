import React, { useState, useEffect } from 'react'
import {
  listCollections,
  getCollectionArtifacts,
  createCollection,
  updateCollection,
  deleteCollection,
  addArtifactsToCollection,
  removeArtifactsFromCollection,
  type Collection,
  type PaginatedArtifacts,
} from '../utils/collectionApi'
import {
  getArtifactIcon,
  getArtifactColor,
  getArtifactTypeLabel,
  formatFileSize,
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
  description: string
  type: string
  file_size: number
  programming_language?: string
  tags?: Array<{ id: number; tag_name: string }>
  created_at: string
}

type Props = {
  allArtifacts: Artifact[]
  onRefresh?: () => void
}

export default function CollectionManagementPanel({ allArtifacts, onRefresh }: Props) {
  const [collections, setCollections] = useState<Collection[]>([])
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null)
  const [collectionData, setCollectionData] = useState<PaginatedArtifacts | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Collection form states
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newCollectionName, setNewCollectionName] = useState('')
  const [newCollectionDesc, setNewCollectionDesc] = useState('')

  // Selection states
  const [selectedArtifactIds, setSelectedArtifactIds] = useState<number[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState('')

  // View states
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [sortBy, setSortBy] = useState<'created_at' | 'title' | 'type' | 'file_size'>('created_at')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)

  // Fetch collections
  const fetchCollections = async () => {
    try {
      const data = await listCollections()
      setCollections(data.collections)
    } catch (err: any) {
      console.error('Failed to fetch collections:', err)
    }
  }

  // Fetch collection artifacts
  const fetchCollectionArtifacts = async (collectionId: number) => {
    try {
      setLoading(true)
      const data = await getCollectionArtifacts(collectionId, {
        page,
        page_size: 20,
        sort_by: sortBy,
        sort_order: sortOrder,
      })
      setCollectionData(data)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCollections()
  }, [])

  useEffect(() => {
    if (selectedCollectionId !== null) {
      fetchCollectionArtifacts(selectedCollectionId)
      setSelectedArtifactIds([])
    } else {
      setCollectionData(null)
    }
  }, [selectedCollectionId, page, sortBy, sortOrder])

  const handleCreateCollection = async () => {
    if (!newCollectionName.trim()) return

    try {
      const collection = await createCollection({
        name: newCollectionName.trim(),
        description: newCollectionDesc.trim(),
        artifact_ids: selectedArtifactIds,
      })
      setCollections((prev) => [collection, ...prev])
      setNewCollectionName('')
      setNewCollectionDesc('')
      setSelectedArtifactIds([])
      setShowCreateModal(false)
      onRefresh?.()
    } catch (err: any) {
      alert('Failed to create collection: ' + err.message)
    }
  }

  const handleDeleteCollection = async (collectionId: number) => {
    if (!confirm('Delete this collection? (Artifacts will be preserved)')) return

    try {
      await deleteCollection(collectionId)
      setCollections((prev) => prev.filter((c) => c.id !== collectionId))
      if (selectedCollectionId === collectionId) {
        setSelectedCollectionId(null)
      }
      onRefresh?.()
    } catch (err: any) {
      alert('Failed to delete collection: ' + err.message)
    }
  }

  const handleRemoveFromCollection = async () => {
    if (!selectedCollectionId || selectedArtifactIds.length === 0) return

    if (!confirm(`Remove ${selectedArtifactIds.length} artifact(s) from this collection?`)) return

    try {
      await removeArtifactsFromCollection(selectedCollectionId, selectedArtifactIds)
      setSelectedArtifactIds([])
      fetchCollectionArtifacts(selectedCollectionId)
      fetchCollections()
      onRefresh?.()
    } catch (err: any) {
      alert('Failed to remove artifacts: ' + err.message)
    }
  }

  const handleAddToCollection = async (collectionId: number) => {
    if (selectedArtifactIds.length === 0) return

    try {
      await addArtifactsToCollection(collectionId, selectedArtifactIds)
      setSelectedArtifactIds([])
      fetchCollections()
      onRefresh?.()
      alert(`Added ${selectedArtifactIds.length} artifact(s) to collection`)
    } catch (err: any) {
      alert('Failed to add to collection: ' + err.message)
    }
  }

  const handleDownload = async (artifactId: number, title: string) => {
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

  // Filter artifacts
  const displayArtifacts =
    selectedCollectionId === null
      ? allArtifacts.filter((a) => {
          const matchesSearch = a.title.toLowerCase().includes(searchTerm.toLowerCase())
          const matchesType = !typeFilter || a.type === typeFilter
          return matchesSearch && matchesType
        })
      : collectionData?.artifacts || []

  const artifactTypes = Array.from(new Set(allArtifacts.map((a) => a.type)))

  return (
    <div style={styles.container}>
      {/* Sidebar */}
      <div style={styles.sidebar}>
        <div style={styles.sidebarHeader}>
          <h3 style={styles.sidebarTitle}>Collections</h3>
          <button onClick={() => setShowCreateModal(true)} style={styles.createBtn}>
            + New
          </button>
        </div>

        {/* All Artifacts */}
        <div
          onClick={() => setSelectedCollectionId(null)}
          style={{
            ...styles.collectionItem,
            ...(selectedCollectionId === null ? styles.collectionItemActive : {}),
          }}
        >
          <span style={styles.collectionIcon}>📦</span>
          <span style={styles.collectionName}>All Artifacts</span>
          <span style={styles.collectionCount}>{allArtifacts.length}</span>
        </div>

        <div style={styles.divider} />

        {/* Collections List */}
        <div style={styles.collectionsList}>
          {collections.length === 0 ? (
            <div style={styles.emptyState}>
              <p style={styles.emptyText}>No collections yet</p>
              <p style={styles.emptyHint}>Create one to organize your artifacts</p>
            </div>
          ) : (
            collections.map((collection) => (
              <div
                key={collection.id}
                onClick={() => setSelectedCollectionId(collection.id)}
                style={{
                  ...styles.collectionItem,
                  ...(selectedCollectionId === collection.id ? styles.collectionItemActive : {}),
                }}
              >
                <span style={styles.collectionIcon}>📁</span>
                <div style={styles.collectionInfo}>
                  <div style={styles.collectionName}>{collection.name}</div>
                  {collection.description && (
                    <div style={styles.collectionDesc}>{collection.description}</div>
                  )}
                </div>
                <div style={styles.collectionActions}>
                  <span style={styles.collectionCount}>{collection.artifact_count}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDeleteCollection(collection.id)
                    }}
                    style={styles.deleteBtn}
                    title="Delete collection"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Content */}
      <div style={styles.main}>
        {/* Header */}
        <div style={styles.header}>
          <div>
            <h2 style={styles.title}>
              {selectedCollectionId === null
                ? 'All Artifacts'
                : collectionData?.collection_name || 'Collection'}
            </h2>
            <p style={styles.subtitle}>
              {displayArtifacts.length} artifact{displayArtifacts.length !== 1 ? 's' : ''}
              {selectedArtifactIds.length > 0 && ` • ${selectedArtifactIds.length} selected`}
            </p>
          </div>
        </div>

        {/* Toolbar */}
        <div style={styles.toolbar}>
          <input
            type="text"
            placeholder="Search artifacts..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={styles.searchInput}
          />

          {selectedCollectionId === null && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              style={styles.select}
            >
              <option value="">All Types</option>
              {artifactTypes.map((type) => (
                <option key={type} value={type}>
                  {getArtifactTypeLabel(type)}
                </option>
              ))}
            </select>
          )}

          <div style={styles.viewToggle}>
            <button
              onClick={() => setViewMode('grid')}
              style={{
                ...styles.viewBtn,
                ...(viewMode === 'grid' ? styles.viewBtnActive : {}),
              }}
            >
              ⊞
            </button>
            <button
              onClick={() => setViewMode('list')}
              style={{
                ...styles.viewBtn,
                ...(viewMode === 'list' ? styles.viewBtnActive : {}),
              }}
            >
              ☰
            </button>
          </div>
        </div>

        {/* Actions */}
        {displayArtifacts.length > 0 && (
          <div style={styles.actions}>
            <button
              onClick={() => {
                if (selectedArtifactIds.length === displayArtifacts.length) {
                  setSelectedArtifactIds([])
                } else {
                  setSelectedArtifactIds(displayArtifacts.map((a) => a.id))
                }
              }}
              style={styles.actionBtn}
            >
              {selectedArtifactIds.length === displayArtifacts.length ? '☑' : '☐'} Select All
            </button>

            {selectedArtifactIds.length > 0 && (
              <>
                {selectedCollectionId === null ? (
                  <div style={styles.dropdown}>
                    <button style={styles.primaryBtn}>
                      Add to Collection ({selectedArtifactIds.length})
                    </button>
                    <div style={styles.dropdownMenu}>
                      {collections.map((col) => (
                        <button
                          key={col.id}
                          onClick={() => handleAddToCollection(col.id)}
                          style={styles.dropdownItem}
                        >
                          📁 {col.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <button onClick={handleRemoveFromCollection} style={styles.dangerBtn}>
                    Remove Selected ({selectedArtifactIds.length})
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Artifacts Grid/List */}
        <div style={styles.content}>
          {loading ? (
            <div style={styles.loadingState}>
              <div style={styles.spinner} />
              <p>Loading artifacts...</p>
            </div>
          ) : displayArtifacts.length === 0 ? (
            <div style={styles.emptyContent}>
              <span style={{ fontSize: 64 }}>📦</span>
              <h3>No artifacts found</h3>
              <p style={{ color: 'var(--muted)', marginTop: 8 }}>
                {searchTerm
                  ? 'Try adjusting your search'
                  : selectedCollectionId
                  ? 'This collection is empty'
                  : 'Upload some artifacts to get started'}
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div style={styles.grid}>
              {displayArtifacts.map((artifact) => (
                <ArtifactCard
                  key={artifact.id}
                  artifact={artifact}
                  selected={selectedArtifactIds.includes(artifact.id)}
                  onSelect={() => {
                    setSelectedArtifactIds((prev) =>
                      prev.includes(artifact.id)
                        ? prev.filter((id) => id !== artifact.id)
                        : [...prev, artifact.id]
                    )
                  }}
                  onDownload={() => handleDownload(artifact.id, artifact.title)}
                />
              ))}
            </div>
          ) : (
            <div style={styles.list}>
              {displayArtifacts.map((artifact) => (
                <ArtifactListItem
                  key={artifact.id}
                  artifact={artifact}
                  selected={selectedArtifactIds.includes(artifact.id)}
                  onSelect={() => {
                    setSelectedArtifactIds((prev) =>
                      prev.includes(artifact.id)
                        ? prev.filter((id) => id !== artifact.id)
                        : [...prev, artifact.id]
                    )
                  }}
                  onDownload={() => handleDownload(artifact.id, artifact.title)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Collection Modal */}
      {showCreateModal && (
        <div style={styles.modal} onClick={() => setShowCreateModal(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>Create New Collection</h3>

            <label style={styles.label}>
              Collection Name *
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="e.g., Java Study Q4 2024"
                style={styles.input}
                autoFocus
              />
            </label>

            <label style={styles.label}>
              Description (Optional)
              <textarea
                value={newCollectionDesc}
                onChange={(e) => setNewCollectionDesc(e.target.value)}
                placeholder="Describe the purpose of this collection..."
                rows={3}
                style={styles.textarea}
              />
            </label>

            <div style={styles.modalActions}>
              <button onClick={() => setShowCreateModal(false)} style={styles.cancelBtn}>
                Cancel
              </button>
              <button
                onClick={handleCreateCollection}
                disabled={!newCollectionName.trim()}
                style={{
                  ...styles.submitBtn,
                  opacity: newCollectionName.trim() ? 1 : 0.5,
                }}
              >
                Create Collection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Artifact Card Component
function ArtifactCard({
  artifact,
  selected,
  onSelect,
  onDownload,
}: {
  artifact: Artifact
  selected: boolean
  onSelect: () => void
  onDownload: () => void
}) {
  const colors = getArtifactColor(artifact.type)

  return (
    <div
      onClick={onSelect}
      style={{
        ...styles.card,
        borderColor: selected ? 'var(--primary)' : 'var(--border)',
        backgroundColor: selected ? 'var(--primary-bg)' : 'var(--panel-bg)',
      }}
    >
      <div style={styles.cardHeader}>
        <span style={{ fontSize: 36 }}>{getArtifactIcon(artifact.type)}</span>
        <input
          type="checkbox"
          checked={selected}
          onChange={onSelect}
          style={styles.checkbox}
          onClick={(e) => e.stopPropagation()}
        />
      </div>

      <div style={styles.cardBody}>
        <h4 style={styles.cardTitle}>{artifact.title}</h4>
        <span
          style={{
            ...styles.badge,
            backgroundColor: colors.bg,
            color: colors.text,
          }}
        >
          {getArtifactTypeLabel(artifact.type)}
        </span>
      </div>

      {artifact.tags && artifact.tags.length > 0 && (
        <div style={styles.tags}>
          {artifact.tags.slice(0, 3).map((tag) => (
            <span key={tag.id} style={styles.tag}>
              {tag.tag_name}
            </span>
          ))}
          {artifact.tags.length > 3 && <span style={styles.tag}>+{artifact.tags.length - 3}</span>}
        </div>
      )}

      <div style={styles.cardFooter}>
        <span style={styles.fileSize}>{formatFileSize(artifact.file_size)}</span>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDownload()
          }}
          style={styles.downloadBtn}
          title="Download"
        >
          ⬇️
        </button>
      </div>
    </div>
  )
}

// Artifact List Item Component
function ArtifactListItem({
  artifact,
  selected,
  onSelect,
  onDownload,
}: {
  artifact: Artifact
  selected: boolean
  onSelect: () => void
  onDownload: () => void
}) {
  const colors = getArtifactColor(artifact.type)

  return (
    <div
      onClick={onSelect}
      style={{
        ...styles.listItem,
        borderColor: selected ? 'var(--primary)' : 'var(--border)',
        backgroundColor: selected ? 'var(--primary-bg)' : 'var(--panel-bg)',
      }}
    >
      <input type="checkbox" checked={selected} onChange={onSelect} style={styles.checkbox} />
      <span style={{ fontSize: 28 }}>{getArtifactIcon(artifact.type)}</span>
      <div style={styles.listItemContent}>
        <h4 style={styles.listItemTitle}>{artifact.title}</h4>
        <div style={styles.listItemMeta}>
          <span
            style={{
              ...styles.badge,
              backgroundColor: colors.bg,
              color: colors.text,
            }}
          >
            {getArtifactTypeLabel(artifact.type)}
          </span>
          <span style={styles.metaText}>{formatFileSize(artifact.file_size)}</span>
          {artifact.programming_language && (
            <span style={styles.metaText}>{artifact.programming_language}</span>
          )}
        </div>
      </div>
      {artifact.tags && artifact.tags.length > 0 && (
        <div style={styles.tags}>
          {artifact.tags.slice(0, 2).map((tag) => (
            <span key={tag.id} style={styles.tag}>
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
        style={styles.downloadBtn}
      >
        ⬇️
      </button>
    </div>
  )
}

// Styles
const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    height: '100%',
    backgroundColor: 'var(--bg)',
  },
  sidebar: {
    width: 280,
    backgroundColor: 'var(--panel-bg)',
    borderRight: '1px solid var(--border)',
    display: 'flex',
    flexDirection: 'column',
  },
  sidebarHeader: {
    padding: '20px 16px',
    borderBottom: '1px solid var(--border)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sidebarTitle: {
    margin: 0,
    fontSize: 16,
    fontWeight: 700,
    color: 'var(--text)',
  },
  createBtn: {
    padding: '6px 12px',
    backgroundColor: 'var(--primary)',
    color: 'white',
    border: 'none',
    borderRadius: 6,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  collectionsList: {
    flex: 1,
    overflowY: 'auto',
    padding: '8px 0',
  },
  collectionItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '12px 16px',
    cursor: 'pointer',
    transition: 'all 0.2s',
    borderLeft: '3px solid transparent',
  },
  collectionItemActive: {
    backgroundColor: 'var(--primary-bg)',
    borderLeftColor: 'var(--primary)',
  },
  collectionIcon: {
    fontSize: 20,
  },
  collectionInfo: {
    flex: 1,
    minWidth: 0,
  },
  collectionName: {
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--text)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  collectionDesc: {
    fontSize: 12,
    color: 'var(--muted)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    marginTop: 2,
  },
  collectionActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  collectionCount: {
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--muted)',
    backgroundColor: 'var(--hover-bg)',
    padding: '2px 8px',
    borderRadius: 12,
  },
  deleteBtn: {
    width: 24,
    height: 24,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    backgroundColor: 'transparent',
    color: 'var(--danger)',
    fontSize: 20,
    cursor: 'pointer',
    borderRadius: 4,
    transition: 'all 0.2s',
  },
  divider: {
    height: 1,
    backgroundColor: 'var(--border)',
    margin: '8px 16px',
  },
  emptyState: {
    padding: '32px 16px',
    textAlign: 'center',
  },
  emptyText: {
    margin: 0,
    fontSize: 14,
    fontWeight: 500,
    color: 'var(--muted)',
  },
  emptyHint: {
    margin: '4px 0 0',
    fontSize: 12,
    color: 'var(--muted)',
  },
  main: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    padding: '24px',
    backgroundColor: 'var(--panel-bg)',
    borderBottom: '1px solid var(--border)',
  },
  title: {
    margin: 0,
    fontSize: 24,
    fontWeight: 700,
    color: 'var(--text)',
  },
  subtitle: {
    margin: '4px 0 0',
    fontSize: 14,
    color: 'var(--muted)',
  },
  toolbar: {
    padding: '16px 24px',
    backgroundColor: 'var(--panel-bg)',
    borderBottom: '1px solid var(--border)',
    display: 'flex',
    gap: 12,
    flexWrap: 'wrap',
  },
  searchInput: {
    flex: '1 1 300px',
    padding: '8px 12px',
    border: '1px solid var(--border)',
    borderRadius: 6,
    fontSize: 14,
  },
  select: {
    padding: '8px 12px',
    border: '1px solid var(--border)',
    borderRadius: 6,
    fontSize: 14,
    backgroundColor: 'var(--panel-bg)',
    cursor: 'pointer',
  },
  viewToggle: {
    display: 'flex',
    border: '1px solid var(--border)',
    borderRadius: 6,
    overflow: 'hidden',
  },
  viewBtn: {
    padding: '8px 12px',
    border: 'none',
    backgroundColor: 'var(--panel-bg)',
    cursor: 'pointer',
    fontSize: 16,
    transition: 'all 0.2s',
  },
  viewBtnActive: {
    backgroundColor: 'var(--primary)',
    color: 'white',
  },
  actions: {
    padding: '12px 24px',
    backgroundColor: 'var(--panel-bg)',
    borderBottom: '1px solid var(--border)',
    display: 'flex',
    gap: 12,
    alignItems: 'center',
  },
  actionBtn: {
    padding: '8px 16px',
    border: '1px solid var(--border)',
    borderRadius: 6,
    backgroundColor: 'var(--panel-bg)',
    fontSize: 14,
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  primaryBtn: {
    padding: '8px 16px',
    border: 'none',
    borderRadius: 6,
    backgroundColor: 'var(--primary)',
    color: 'white',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  dangerBtn: {
    padding: '8px 16px',
    border: 'none',
    borderRadius: 6,
    backgroundColor: 'var(--danger-bg)',
    color: 'var(--danger)',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  dropdown: {
    position: 'relative',
  },
  dropdownMenu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    marginTop: 4,
    backgroundColor: 'var(--panel-bg)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
    minWidth: 200,
    zIndex: 10,
    display: 'none',
  },
  dropdownItem: {
    width: '100%',
    padding: '10px 16px',
    border: 'none',
    backgroundColor: 'transparent',
    textAlign: 'left',
    cursor: 'pointer',
    fontSize: 14,
  },
  content: {
    flex: 1,
    overflowY: 'auto',
    padding: 24,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
    gap: 16,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  card: {
    backgroundColor: 'var(--panel-bg)',
    border: '2px solid var(--border)',
    borderRadius: 12,
    padding: 16,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  cardBody: {
    marginBottom: 12,
  },
  cardTitle: {
    margin: '0 0 8px',
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--text)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  badge: {
    display: 'inline-block',
    padding: '4px 10px',
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 600,
  },
  tags: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 12,
  },
  tag: {
    fontSize: 11,
    padding: '4px 8px',
    borderRadius: 4,
    backgroundColor: 'var(--hover-bg)',
    color: 'var(--muted)',
  },
  cardFooter: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fileSize: {
    fontSize: 12,
    color: 'var(--muted)',
  },
  checkbox: {
    width: 18,
    height: 18,
    cursor: 'pointer',
  },
  downloadBtn: {
    background: 'none',
    border: 'none',
    fontSize: 18,
    cursor: 'pointer',
    padding: 4,
  },
  listItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    padding: '12px 16px',
    backgroundColor: 'var(--panel-bg)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  listItemContent: {
    flex: 1,
    minWidth: 0,
  },
  listItemTitle: {
    margin: '0 0 4px',
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--text)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  listItemMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  metaText: {
    fontSize: 12,
    color: 'var(--muted)',
  },
  modal: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: 20,
  },
  modalContent: {
    backgroundColor: 'var(--panel-bg)',
    borderRadius: 12,
    padding: 24,
    maxWidth: 500,
    width: '100%',
  },
  modalTitle: {
    margin: '0 0 20px',
    fontSize: 20,
    fontWeight: 700,
    color: 'var(--text)',
  },
  label: {
    display: 'block',
    marginBottom: 16,
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--text)',
  },
  input: {
    display: 'block',
    width: '100%',
    marginTop: 6,
    padding: '8px 12px',
    border: '1px solid var(--border)',
    borderRadius: 6,
    fontSize: 14,
  },
  textarea: {
    display: 'block',
    width: '100%',
    marginTop: 6,
    padding: '8px 12px',
    border: '1px solid var(--border)',
    borderRadius: 6,
    fontSize: 14,
    resize: 'vertical',
  },
  modalActions: {
    display: 'flex',
    gap: 12,
    justifyContent: 'flex-end',
    marginTop: 20,
  },
  cancelBtn: {
    padding: '8px 16px',
    border: '1px solid var(--border)',
    borderRadius: 6,
    backgroundColor: 'var(--panel-bg)',
    fontSize: 14,
    fontWeight: 500,
    cursor: 'pointer',
  },
  submitBtn: {
    padding: '8px 20px',
    border: 'none',
    borderRadius: 6,
    backgroundColor: 'var(--primary)',
    color: 'white',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  loadingState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 60,
    color: 'var(--muted)',
  },
  spinner: {
    width: 40,
    height: 40,
    border: '4px solid var(--border)',
    borderTopColor: 'var(--primary)',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
    marginBottom: 16,
  },
  emptyContent: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 60,
    textAlign: 'center',
  },
}
