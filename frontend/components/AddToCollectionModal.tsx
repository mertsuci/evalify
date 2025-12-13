import React, { useState, useEffect } from 'react';
import { listCollections, addArtifactsToCollection, type Collection } from '../utils/collectionApi';

interface AddToCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  artifactIds: number[];
  onSuccess: () => void;
}

const AddToCollectionModal: React.FC<AddToCollectionModalProps> = ({
  isOpen,
  onClose,
  artifactIds,
  onSuccess
}) => {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadCollections();
    }
  }, [isOpen]);

  const loadCollections = async () => {
    setLoading(true);
    try {
      const data = await listCollections();
      setCollections(data.collections || []);
    } catch (err) {
      console.error('Failed to load collections:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedCollectionId) {
      alert('Please select a collection');
      return;
    }

    setSubmitting(true);
    try {
      await addArtifactsToCollection(selectedCollectionId, artifactIds);
      alert(`Successfully added ${artifactIds.length} artifact(s) to collection`);
      onSuccess();
      onClose();
    } catch (err: any) {
      alert('Failed to add artifacts: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000
    }}>
      <div style={{
        background: 'var(--panel-bg)',
        borderRadius: 12,
        padding: 24,
        width: '90%',
        maxWidth: 500,
        boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)'
      }}>
        <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 700 }}>
          Add to Collection
        </h3>

        <p style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--muted)' }}>
          Adding {artifactIds.length} artifact{artifactIds.length !== 1 ? 's' : ''} to a collection
        </p>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
            Loading collections...
          </div>
        ) : collections.length === 0 ? (
          <div style={{
            padding: 40,
            textAlign: 'center',
            background: 'var(--bg)',
            borderRadius: 8,
            marginBottom: 20
          }}>
            <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 12 }}>
              No collections available
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Create a collection first using the sidebar
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: 20 }}>
            <label style={{
              display: 'block',
              marginBottom: 8,
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--text)'
            }}>
              Select Collection
            </label>
            <select
              value={selectedCollectionId || ''}
              onChange={(e) => setSelectedCollectionId(Number(e.target.value))}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: 14,
                background: 'var(--bg)',
                color: 'var(--text)'
              }}
            >
              <option value="">-- Select a collection --</option>
              {collections.map(collection => (
                <option key={collection.id} value={collection.id}>
                  {collection.name} ({collection.artifact_count || 0} items)
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={submitting}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              cursor: submitting ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 500,
              opacity: submitting ? 0.6 : 1
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!selectedCollectionId || submitting || collections.length === 0}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              border: 'none',
              background: (!selectedCollectionId || submitting || collections.length === 0) ? 'var(--muted)' : 'var(--primary)',
              color: 'white',
              cursor: (!selectedCollectionId || submitting || collections.length === 0) ? 'not-allowed' : 'pointer',
              fontSize: 14,
              fontWeight: 600
            }}
          >
            {submitting ? 'Adding...' : 'Add to Collection'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddToCollectionModal;
