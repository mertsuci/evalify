import React, { useState, useEffect } from 'react'
import { listCollections, deleteCollection, type Collection } from '../utils/collectionApi'
import CreateCollectionModal from './CreateCollectionModal'

type Props = {
  selectedCollectionId: number | null
  onSelectCollection: (collectionId: number | null) => void
  onRefresh?: () => void
}

export default function CollectionsSidebar({
  selectedCollectionId,
  onSelectCollection,
  onRefresh,
}: Props) {
  const [collections, setCollections] = useState<Collection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [contextMenu, setContextMenu] = useState<{
    collectionId: number
    x: number
    y: number
  } | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const fetchCollections = async () => {
    try {
      setLoading(true)
      const data = await listCollections()
      setCollections(data.collections)
      setError('')
    } catch (err: any) {
      setError(err.message || 'Failed to load collections')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCollections()
  }, [])

  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null)
    window.addEventListener('click', handleClickOutside)
    return () => window.removeEventListener('click', handleClickOutside)
  }, [])

  const handleCreateCollection = (collection: Collection) => {
    setCollections((prev) => [collection, ...prev])
    setShowCreateModal(false)
    onRefresh?.()
  }

  const handleDeleteCollection = async (collectionId: number) => {
    if (!confirm('Delete this collection? (Artifacts will be preserved)')) {
      return
    }

    try {
      setDeletingId(collectionId)
      await deleteCollection(collectionId)
      setCollections((prev) => prev.filter((c) => c.id !== collectionId))
      if (selectedCollectionId === collectionId) {
        onSelectCollection(null)
      }
      setContextMenu(null)
      onRefresh?.()
    } catch (err: any) {
      alert('Failed to delete collection: ' + err.message)
    } finally {
      setDeletingId(null)
    }
  }

  const handleContextMenu = (e: React.MouseEvent, collectionId: number) => {
    e.preventDefault()
    setContextMenu({
      collectionId,
      x: e.clientX,
      y: e.clientY,
    })
  }

  const filteredCollections = collections.filter((c) =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const totalArtifacts = collections.reduce((sum, c) => sum + c.artifact_count, 0)

  return (
    <>
      <div
        style={{
          width: 280,
          background: 'var(--panel-bg)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 16px', borderBottom: '1px solid var(--border)' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Collections</h3>
            <button
              onClick={() => setShowCreateModal(true)}
              style={{
                background: 'var(--accent)',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
              title="Create new collection"
            >
              + New
            </button>
          </div>

          {/* Search */}
          <input
            type="text"
            placeholder="Search collections..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              fontSize: 13,
              background: 'var(--bg)',
            }}
          />
        </div>

        {/* Collections List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}>
              Loading...
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: 20, color: 'var(--danger-text)', fontSize: 13 }}>
              {error}
            </div>
          ) : (
            <>
              {/* All Artifacts */}
              <div
                onClick={() => onSelectCollection(null)}
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  padding: '10px 16px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background:
                    selectedCollectionId === null ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                  borderLeft:
                    selectedCollectionId === null ? '3px solid var(--accent)' : '3px solid transparent',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (selectedCollectionId !== null) {
                    e.currentTarget.style.background = 'rgba(0, 0, 0, 0.05)'
                  }
                }}
                onMouseLeave={(e) => {
                  if (selectedCollectionId !== null) {
                    e.currentTarget.style.background = 'transparent'
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 18 }}>📦</span>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>All Artifacts</span>
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--muted)',
                    background: 'var(--bg)',
                    padding: '2px 8px',
                    borderRadius: 12,
                  }}
                >
                  {totalArtifacts}
                </span>
              </div>

              {/* Divider */}
              {collections.length > 0 && (
                <div
                  style={{
                    height: 1,
                    background: 'var(--border)',
                    margin: '8px 16px',
                  }}
                />
              )}

              {/* User Collections */}
              {filteredCollections.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: 20,
                    color: 'var(--muted)',
                    fontSize: 13,
                  }}
                >
                  {searchTerm
                    ? 'No matching collections'
                    : 'No collections yet. Create one to get started!'}
                </div>
              ) : (
                filteredCollections.map((collection) => (
                  <div
                    key={collection.id}
                    onClick={() => onSelectCollection(collection.id)}
                    onContextMenu={(e) => handleContextMenu(e, collection.id)}
                    style={{
                      padding: '10px 16px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background:
                        selectedCollectionId === collection.id
                          ? 'rgba(59, 130, 246, 0.1)'
                          : 'transparent',
                      borderLeft:
                        selectedCollectionId === collection.id
                          ? '3px solid var(--accent)'
                          : '3px solid transparent',
                      transition: 'all 0.15s',
                      opacity: deletingId === collection.id ? 0.5 : 1,
                    }}
                    onMouseEnter={(e) => {
                      if (selectedCollectionId !== collection.id) {
                        e.currentTarget.style.background = 'rgba(0, 0, 0, 0.05)'
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (selectedCollectionId !== collection.id) {
                        e.currentTarget.style.background = 'transparent'
                      }
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          marginBottom: 4,
                        }}
                      >
                        <span style={{ fontSize: 16 }}>📁</span>
                        <span
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={collection.name}
                        >
                          {collection.name}
                        </span>
                      </div>
                      {collection.description && (
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            paddingLeft: 26,
                          }}
                          title={collection.description}
                        >
                          {collection.description}
                        </div>
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--muted)',
                        background: 'var(--bg)',
                        padding: '2px 8px',
                        borderRadius: 12,
                        marginLeft: 8,
                        flexShrink: 0,
                      }}
                    >
                      {collection.artifact_count}
                    </span>
                  </div>
                ))
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: 12,
            borderTop: '1px solid var(--border)',
            fontSize: 12,
            color: 'var(--muted)',
            textAlign: 'center',
          }}
        >
          {collections.length} collection{collections.length !== 1 ? 's' : ''} • {totalArtifacts}{' '}
          artifact{totalArtifacts !== 1 ? 's' : ''}
        </div>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            background: 'var(--panel-bg)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            zIndex: 1001,
            minWidth: 180,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              const collection = collections.find((c) => c.id === contextMenu.collectionId)
              if (collection) {
                const newName = prompt('Enter new name:', collection.name)
                if (newName && newName.trim()) {
                  // TODO: Implement rename functionality
                  alert('Rename functionality coming soon!')
                }
              }
              setContextMenu(null)
            }}
            style={{
              width: '100%',
              padding: '10px 16px',
              border: 'none',
              background: 'transparent',
              textAlign: 'left',
              cursor: 'pointer',
              fontSize: 14,
              borderRadius: '8px 8px 0 0',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(0, 0, 0, 0.05)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            ✏️ Rename
          </button>
          <button
            onClick={() => handleDeleteCollection(contextMenu.collectionId)}
            style={{
              width: '100%',
              padding: '10px 16px',
              border: 'none',
              background: 'transparent',
              textAlign: 'left',
              cursor: 'pointer',
              fontSize: 14,
              color: 'var(--danger-text)',
              borderRadius: '0 0 8px 8px',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(197, 48, 48, 0.1)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            🗑️ Delete Collection
          </button>
        </div>
      )}

      {/* Create Collection Modal */}
      {showCreateModal && (
        <CreateCollectionModal
          onClose={() => setShowCreateModal(false)}
          onCreated={handleCreateCollection}
        />
      )}
    </>
  )
}
