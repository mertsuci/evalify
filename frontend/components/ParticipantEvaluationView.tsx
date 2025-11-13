import React, { useState, useEffect, useRef } from 'react';

interface Artifact {
  id: number;
  title: string;
  description?: string;
  filename: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  artifact_type: string;
  display_position?: number;
}

interface EvaluationTask {
  id: number;
  study_id: number;
  study_title: string;
  study_description: string;
  title: string;
  description: string;
  task_type: string;
  evaluation_method: string;
  time_limit_minutes: number;
  instructions: string;
  evaluation_id?: number;
  evaluation_status?: string;
}

interface Annotation {
  id?: number;
  artifact_id: number;
  annotation_text: string;
  highlighted_text?: string;
  start_position?: number;
  end_position?: number;
  line_number?: number;
  annotation_type?: string;
}

interface ParticipantEvaluationViewProps {
  task: EvaluationTask;
  artifacts: Artifact[];
  evaluationId: number;
  onComplete: () => void;
  onClose: () => void;
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const ParticipantEvaluationView: React.FC<ParticipantEvaluationViewProps> = ({
  task,
  artifacts,
  evaluationId,
  onComplete,
  onClose
}) => {
  const [artifactContents, setArtifactContents] = useState<{[key: number]: string}>({});
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [newAnnotation, setNewAnnotation] = useState<string>('');
  const [selectedArtifactId, setSelectedArtifactId] = useState<number | null>(artifacts[0]?.id || null);
  const [showAnnotationPanel, setShowAnnotationPanel] = useState(true);
  const scrollRefs = useRef<(HTMLDivElement | null)[]>([]);

  const getAuthToken = () => {
    try { return localStorage.getItem('authToken') || '' } catch { return '' }
  };

  // Load artifact content
  const loadArtifactContent = async (artifact: Artifact) => {
    if (artifactContents[artifact.id] !== undefined) return;

    try {
      const token = getAuthToken();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';

      // For images, mark as loaded
      if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt)) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'IMAGE_FILE' }));
        return;
      }

      // For PDF files
      if (fileExt === 'pdf') {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/download/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        } else {
          setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        }
        return;
      }

      // For text-based files
      const textExtensions = ['txt', 'md', 'json', 'xml', 'html', 'css', 'scss', 'js', 'ts', 'tsx', 'jsx', 'py', 'java', 'cpp', 'c', 'h', 'yml', 'yaml', 'rb', 'php', 'go', 'rs', 'swift', 'kt'];
      if (textExtensions.includes(fileExt)) {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/download/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const text = await res.text();
          setArtifactContents(prev => ({ ...prev, [artifact.id]: text }));
        } else {
          setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        }
      } else {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'UNSUPPORTED_FILE_TYPE' }));
      }
    } catch (err) {
      console.error('Error loading artifact content:', err);
      setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
    }
  };

  // Load content for all artifacts
  useEffect(() => {
    artifacts.forEach(artifact => loadArtifactContent(artifact));
  }, [artifacts]);

  // Load existing annotations
  useEffect(() => {
    const fetchAnnotations = async () => {
      try {
        const token = getAuthToken();
        const res = await fetch(`${API}/api/evaluations/${evaluationId}/annotations/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setAnnotations(data);
        }
      } catch (err) {
        console.error('Error loading annotations:', err);
      }
    };
    fetchAnnotations();
  }, [evaluationId]);

  // Synchronized scrolling
  const handleScroll = (index: number) => (e: React.UIEvent<HTMLDivElement>) => {
    const scrollTop = e.currentTarget.scrollTop;
    scrollRefs.current.forEach((ref, i) => {
      if (i !== index && ref) {
        ref.scrollTop = scrollTop;
      }
    });
  };

  // Add annotation
  const addAnnotation = async () => {
    if (!newAnnotation.trim() || !selectedArtifactId) {
      alert('Please enter annotation text');
      return;
    }

    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/annotations/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          artifact_id: selectedArtifactId,
          annotation_text: newAnnotation,
          annotation_type: 'comment'
        })
      });

      if (!res.ok) throw new Error('Failed to add annotation');

      const annotation = await res.json();
      setAnnotations(prev => [...prev, annotation]);
      setNewAnnotation('');
      alert('Annotation added successfully!');
    } catch (e) {
      console.error('Error adding annotation:', e);
      alert('Failed to add annotation');
    }
  };

  const gridCols = artifacts.length === 1 ? '1fr' : artifacts.length === 2 ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)';

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'var(--panel-bg)',
      zIndex: 1000,
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '2px solid var(--border)',
        background: 'var(--bg)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{task.title}</h2>
          <p style={{ margin: '4px 0 0 0', color: 'var(--muted)', fontSize: 14 }}>{task.description}</p>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            onClick={() => setShowAnnotationPanel(!showAnnotationPanel)}
            style={{
              padding: '8px 16px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: showAnnotationPanel ? 'var(--accent)' : 'var(--panel-bg)',
              color: showAnnotationPanel ? 'white' : 'var(--text)',
              cursor: 'pointer',
              fontWeight: 500
            }}
          >
            {showAnnotationPanel ? '📝 Hide Annotations' : '📝 Show Annotations'}
          </button>
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--danger)',
              color: 'white',
              cursor: 'pointer',
              fontWeight: 500
            }}
          >
            ✕ Close
          </button>
        </div>
      </div>

      {/* Instructions */}
      {task.instructions && (
        <div style={{
          padding: '12px 20px',
          background: 'rgba(59, 130, 246, 0.1)',
          borderBottom: '1px solid var(--border)',
          fontSize: 14
        }}>
          <strong>📋 Instructions:</strong> {task.instructions}
        </div>
      )}

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Artifacts Panel */}
        <div style={{
          flex: showAnnotationPanel ? 0.7 : 1,
          display: 'grid',
          gridTemplateColumns: gridCols,
          gap: '8px',
          padding: '16px',
          overflow: 'hidden'
        }}>
          {artifacts.map((artifact, index) => (
            <div
              key={artifact.id}
              onClick={() => setSelectedArtifactId(artifact.id)}
              style={{
                border: `2px solid ${selectedArtifactId === artifact.id ? 'var(--accent)' : 'var(--border)'}`,
                borderRadius: '8px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                cursor: 'pointer',
                background: selectedArtifactId === artifact.id ? 'rgba(59, 130, 246, 0.05)' : 'var(--bg)'
              }}
            >
              {/* Artifact Header */}
              <div style={{
                padding: '12px 16px',
                background: selectedArtifactId === artifact.id ? 'var(--accent)' : 'var(--bg)',
                color: selectedArtifactId === artifact.id ? 'white' : 'var(--text)',
                borderBottom: '1px solid var(--border)',
                fontWeight: 600,
                fontSize: 14
              }}>
                {artifact.title || artifact.filename}
              </div>

              {/* Artifact Content */}
              <div
                ref={el => scrollRefs.current[index] = el}
                onScroll={handleScroll(index)}
                style={{
                  flex: 1,
                  overflow: 'auto',
                  padding: '16px'
                }}
              >
                <ArtifactContent
                  artifact={artifact}
                  content={artifactContents[artifact.id]}
                  apiUrl={API}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Annotation Panel */}
        {showAnnotationPanel && (
          <div style={{
            flex: 0.3,
            borderLeft: '2px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--bg)',
            minWidth: '300px'
          }}>
            <div style={{
              padding: '16px',
              borderBottom: '1px solid var(--border)'
            }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: 16 }}>
                📝 Annotations {annotations.length > 0 && `(${annotations.length})`}
              </h3>

              {/* Selected Artifact Info */}
              {selectedArtifactId && (
                <div style={{
                  padding: '8px 12px',
                  background: 'rgba(59, 130, 246, 0.1)',
                  borderRadius: 6,
                  marginBottom: 12,
                  fontSize: 13
                }}>
                  <strong>Selected:</strong> {artifacts.find(a => a.id === selectedArtifactId)?.title}
                </div>
              )}

              {/* Add Annotation */}
              <textarea
                value={newAnnotation}
                onChange={(e) => setNewAnnotation(e.target.value)}
                placeholder="Add your annotation here..."
                style={{
                  width: '100%',
                  minHeight: 100,
                  padding: 12,
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--panel-bg)',
                  color: 'var(--text)',
                  fontSize: 14,
                  fontFamily: 'inherit',
                  resize: 'vertical',
                  marginBottom: 8
                }}
              />
              <button
                onClick={addAnnotation}
                disabled={!selectedArtifactId || !newAnnotation.trim()}
                style={{
                  width: '100%',
                  padding: '8px 16px',
                  background: (!selectedArtifactId || !newAnnotation.trim()) ? 'var(--muted)' : 'var(--accent)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: (!selectedArtifactId || !newAnnotation.trim()) ? 'not-allowed' : 'pointer',
                  fontWeight: 600
                }}
              >
                ➕ Add Annotation
              </button>
            </div>

            {/* Annotations List */}
            <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>
              {annotations.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {annotations.map((ann) => {
                    const artifact = artifacts.find(a => a.id === ann.artifact_id);
                    return (
                      <div
                        key={ann.id}
                        style={{
                          padding: 12,
                          background: 'var(--panel-bg)',
                          borderRadius: 6,
                          borderLeft: '3px solid var(--accent)',
                          fontSize: 13
                        }}
                      >
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>
                          📎 {artifact?.title || 'Unknown Artifact'}
                        </div>
                        <div>{ann.annotation_text}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ color: 'var(--muted)', fontSize: 14, textAlign: 'center', marginTop: 20 }}>
                  No annotations yet. Select an artifact and add your first annotation!
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer with Complete Button */}
      <div style={{
        padding: '16px 20px',
        borderTop: '2px solid var(--border)',
        background: 'var(--bg)',
        display: 'flex',
        justifyContent: 'flex-end',
        gap: 12
      }}>
        <button
          onClick={onClose}
          style={{
            padding: '12px 24px',
            background: 'var(--panel-bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          Save & Close
        </button>
        <button
          onClick={onComplete}
          style={{
            padding: '12px 24px',
            background: '#10b981',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: 16
          }}
        >
          ✓ Complete Evaluation
        </button>
      </div>
    </div>
  );
};

// Artifact Content Component
const ArtifactContent: React.FC<{
  artifact: Artifact;
  content?: string;
  apiUrl: string;
}> = ({ artifact, content, apiUrl }) => {
  const filename = artifact.filename || artifact.title || '';
  const fileExt = filename.split('.').pop()?.toLowerCase() || '';
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt);
  const isPDF = fileExt === 'pdf';

  if (isImage) {
    return (
      <div style={{ textAlign: 'center' }}>
        <img
          src={`${apiUrl}/api/artifacts/${artifact.id}/download/`}
          alt={artifact.title || 'Artifact'}
          style={{
            maxWidth: '100%',
            height: 'auto',
            borderRadius: '4px'
          }}
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            target.style.display = 'none';
            const parent = target.parentElement;
            if (parent) {
              parent.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--muted);">❌ Failed to load image</div>';
            }
          }}
        />
      </div>
    );
  }

  if (isPDF && content && content.startsWith('blob:')) {
    return (
      <iframe
        src={content}
        style={{
          width: '100%',
          height: '100%',
          minHeight: '500px',
          border: 'none',
          borderRadius: '4px'
        }}
        title={artifact.title || 'PDF Document'}
      />
    );
  }

  if (content === 'UNSUPPORTED_FILE_TYPE') {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)', fontSize: '14px' }}>
        📄 Preview not available for this file type
      </div>
    );
  }

  if (content === 'ERROR_LOADING_CONTENT') {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#ef4444', fontSize: '14px' }}>
        ❌ Error loading content
      </div>
    );
  }

  if (content && content !== 'IMAGE_FILE') {
    return (
      <pre style={{
        margin: 0,
        fontSize: '13px',
        fontFamily: 'Monaco, Menlo, monospace',
        background: '#1e1e1e',
        color: '#d4d4d4',
        padding: '16px',
        borderRadius: '4px',
        overflow: 'auto',
        whiteSpace: 'pre-wrap',
        lineHeight: '1.5'
      }}>
        {content}
      </pre>
    );
  }

  return (
    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)', fontSize: '14px' }}>
      ⏳ Loading content...
    </div>
  );
};

export default ParticipantEvaluationView;
