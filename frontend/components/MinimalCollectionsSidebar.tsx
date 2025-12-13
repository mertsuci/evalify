import React, { useState, useEffect } from 'react';
import { listCollections, deleteCollection, type Collection } from '../utils/collectionApi';

interface MinimalCollectionsSidebarProps {
  onSelectCollection: (collectionId: number | null) => void;
  selectedCollectionId: number | null;
  onCreateClick: () => void;
}

const MinimalCollectionsSidebar: React.FC<MinimalCollectionsSidebarProps> = ({
  onSelectCollection,
  selectedCollectionId,
  onCreateClick
}) => {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadCollections();
  }, []);

  const loadCollections = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listCollections();
      setCollections(data.collections || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load collections');
      console.error('Failed to load collections:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (collectionId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this collection? Artifacts will not be deleted.')) return;

    try {
      await deleteCollection(collectionId);
      setCollections(prev => prev.filter(c => c.id !== collectionId));
      if (selectedCollectionId === collectionId) {
        onSelectCollection(null);
      }
    } catch (err: any) {
      alert('Failed to delete collection: ' + err.message);
    }
  };

  return (
    <div style={{
      width: 240,
      borderRight: '1px solid var(--border)',
      background: 'var(--panel-bg)',
      display: 'flex',
      flexDirection: 'column',
      height: '100%'
    }}>
      {/* Header */}
      <div style={{
        padding: '16px',
        borderBottom: '1px solid var(--border)',
      }}>
        <div style={{
          fontSize: 14,
          fontWeight: 700,
          color: 'var(--text)',
          marginBottom: 12,
          textTransform: 'uppercase',
          letterSpacing: '0.05em'
        }}>
          Collections
        </div>
        <button
          onClick={onCreateClick}
          style={{
            width: '100%',
            padding: '8px 12px',
            background: 'var(--primary)',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6
          }}
        >
          ➕ New Collection
        </button>
      </div>

      {/* Collections List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
        {loading && (
          <div style={{ padding: 16, textAlign: 'center', fontSize: 13, color: 'var(--muted)' }}>
            Loading...
          </div>
        )}

        {error && (
          <div style={{ padding: 16, fontSize: 12, color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        {!loading && !error && (
          <>
            {/* All Artifacts Option */}
            <div
              onClick={() => onSelectCollection(null)}
              style={{
                padding: '10px 12px',
                marginBottom: 4,
                borderRadius: 6,
                cursor: 'pointer',
                background: selectedCollectionId === null ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                borderLeft: selectedCollectionId === null ? '3px solid var(--primary)' : '3px solid transparent',
                transition: 'all 0.2s',
                fontSize: 13,
                fontWeight: selectedCollectionId === null ? 600 : 400,
                color: 'var(--text)',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <span>📦</span>
              <span style={{ flex: 1 }}>All Artifacts</span>
            </div>

            {/* Collections */}
            {collections.length === 0 ? (
              <div style={{
                padding: '20px 12px',
                textAlign: 'center',
                fontSize: 12,
                color: 'var(--muted)',
                fontStyle: 'italic'
              }}>
                No collections yet
              </div>
            ) : (
              collections.map(collection => (
                <div
                  key={collection.id}
                  onClick={() => onSelectCollection(collection.id)}
                  style={{
                    padding: '10px 12px',
                    marginBottom: 4,
                    borderRadius: 6,
                    cursor: 'pointer',
                    background: selectedCollectionId === collection.id ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                    borderLeft: selectedCollectionId === collection.id ? '3px solid var(--primary)' : '3px solid transparent',
                    transition: 'all 0.2s',
                    fontSize: 13,
                    fontWeight: selectedCollectionId === collection.id ? 600 : 400,
                    color: 'var(--text)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    position: 'relative'
                  }}
                  onMouseEnter={(e) => {
                    if (selectedCollectionId !== collection.id) {
                      e.currentTarget.style.background = 'rgba(59, 130, 246, 0.05)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (selectedCollectionId !== collection.id) {
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  <span>📁</span>
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}>
                      {collection.name}
                    </div>
                    {collection.artifact_count !== undefined && (
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                        {collection.artifact_count} {collection.artifact_count === 1 ? 'item' : 'items'}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={(e) => handleDelete(collection.id, e)}
                    style={{
                      padding: '2px 6px',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 14,
                      color: 'var(--muted)',
                      borderRadius: 4,
                      opacity: 0.6
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.opacity = '1';
                      e.currentTarget.style.color = 'var(--danger)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.opacity = '0.6';
                      e.currentTarget.style.color = 'var(--muted)';
                    }}
                    title="Delete collection"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MinimalCollectionsSidebar;
