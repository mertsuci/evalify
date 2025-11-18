import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';

interface Artifact {
  id: number;
  title: string;
  filename: string;
  type: string;
  description?: string;
  file_size?: number;
  generation_method?: string;
}

interface EvaluationTask {
  id: number;
  title: string;
  description: string;
  task_type: string;
  comparison_mode: string;
  max_artifacts: number;
  blinded: boolean;
  rating_scale: string;
  instructions: string;
  artifacts?: Artifact[];
}

interface EvaluationTaskPreviewProps {
  task: EvaluationTask;
  onClose: () => void;
  onUpdate: (updatedTask: EvaluationTask) => void;
  allArtifacts: Artifact[];
}

const EvaluationTaskPreview: React.FC<EvaluationTaskPreviewProps> = ({
  task,
  onClose,
  onUpdate,
  allArtifacts
}) => {
  const [editingTask, setEditingTask] = useState<EvaluationTask>(task);
  const [selectedArtifacts, setSelectedArtifacts] = useState<Artifact[]>(task.artifacts || []);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [comparisonMode, setComparisonMode] = useState<'preview' | 'comparison'>('preview');
  const [artifactContents, setArtifactContents] = useState<{[key: number]: string}>({});
  // Local copy of all artifacts so newly created artifacts can be shown immediately
  const [localArtifacts, setLocalArtifacts] = useState<Artifact[]>(allArtifacts || []);
  const [isEditing, setIsEditing] = useState(false);
  const scrollRefs = useRef<(HTMLDivElement | null)[]>([]);
  
  // Preview mode states (for demonstration only)
  const [selectedArtifactChoice, setSelectedArtifactChoice] = useState<number | null>(null);
  const [artifactRatings, setArtifactRatings] = useState<{[key: number]: number}>({});
  const [artifactComments, setArtifactComments] = useState<{[key: number]: string}>({});

  // AI Artifact Creation states
  const [showAIArtifactModal, setShowAIArtifactModal] = useState(false);
  const [aiArtifactDescription, setAIArtifactDescription] = useState('');
  const [aiArtifactLoading, setAIArtifactLoading] = useState(false);
  const [aiArtifactError, setAIArtifactError] = useState('');
  const [checkedArtifactIds, setCheckedArtifactIds] = useState<Set<number>>(new Set());

  const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  // Get auth token
  const getAuthToken = () => {
    try { return localStorage.getItem('authToken') || '' } catch { return '' }
  };

  // Update task when editingTask changes
  useEffect(() => {
    onUpdate(editingTask);
  }, [editingTask, onUpdate]);

  // Update selectedArtifacts when task changes
  useEffect(() => {
    if (task.artifacts && task.artifacts.length > 0) {
      setSelectedArtifacts(task.artifacts);
    }
  }, [task.artifacts]);

  // Load artifact content
  const loadArtifactContent = async (artifact: Artifact) => {
    if (artifactContents[artifact.id] !== undefined) return; // Already loaded or marked as unsupported

    try {
      const token = getAuthToken();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';

      // For AI-generated artifacts, load content directly as text
      if ((artifact as any).generation_method === 'ai_generated') {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (res.ok) {
          const text = await res.text();
          setArtifactContents(prev => ({ ...prev, [artifact.id]: text }));
        } else {
          setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        }
        return;
      }

      // For images, we don't need to load content - mark as loaded
      if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt)) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'IMAGE_FILE' }));
        return;
      }

      // For PDF files, fetch content and create blob URL
      if (fileExt === 'pdf') {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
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

      // For text-based files, load content
      const textExtensions = ['txt', 'md', 'json', 'xml', 'html', 'css', 'scss', 'js', 'ts', 'tsx', 'jsx', 'py', 'java', 'cpp', 'c', 'h', 'yml', 'yaml', 'rb', 'php', 'go', 'rs', 'swift', 'kt'];
      if (textExtensions.includes(fileExt)) {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (res.ok) {
          const text = await res.text();
          setArtifactContents(prev => ({ ...prev, [artifact.id]: text }));
        } else {
          setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        }
      } else {
        // Unsupported file type - mark as such
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'UNSUPPORTED_FILE_TYPE' }));
      }
    } catch (err) {
      console.error('Error loading artifact content:', err);
      setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
    }
  };

  // Load content for selected artifacts
  useEffect(() => {
    selectedArtifacts.forEach(artifact => loadArtifactContent(artifact));
  }, [selectedArtifacts]);

  // Handle artifact selection
  const handleArtifactSelect = (artifact: Artifact) => {
    setSelectedArtifacts(prev => {
      const isSelected = prev.some(a => a.id === artifact.id);
      if (isSelected) {
        // Remove from selection
        return prev.filter(a => a.id !== artifact.id);
      } else {
        // Add to selection (check max limit)
        if (prev.length >= editingTask.max_artifacts) {
          alert(`Maximum ${editingTask.max_artifacts} artifacts allowed for this task type`);
          return prev;
        }
        return [...prev, artifact];
      }
    });
  };

  // Synchronized scrolling
  const handleScroll = (index: number) => (e: React.UIEvent<HTMLDivElement>) => {
    const scrollTop = e.currentTarget.scrollTop;
    scrollRefs.current.forEach((ref, i) => {
      if (i !== index && ref) {
        ref.scrollTop = scrollTop;
      }
    });
  };

  // Keep localArtifacts in sync if parent prop changes
  useEffect(() => {
    setLocalArtifacts(allArtifacts || []);
  }, [allArtifacts]);

  // Filter artifacts based on search and type
  const filteredArtifacts = localArtifacts.filter(artifact => {
    const matchesSearch = searchTerm === '' ||
      artifact.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      artifact.filename.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = typeFilter === '' || artifact.type === typeFilter;

    return matchesSearch && matchesType;
  });

  // Get unique artifact types for filter
  const artifactTypes = Array.from(new Set(allArtifacts.map(a => a.type))).sort();

  // Handle task field updates
  const updateTaskField = (field: keyof EvaluationTask, value: any) => {
    setEditingTask(prev => ({ ...prev, [field]: value }));
  };

  // AI Artifact Creation Handler
  const handleCreateAIArtifact = async () => {
    if (!aiArtifactDescription.trim()) {
      setAIArtifactError('Please enter a description');
      return;
    }

    setAIArtifactLoading(true);
    setAIArtifactError('');

    try {
      const token = getAuthToken();
      
      // Filter selected artifacts to only those that are checked
      const referencedArtifacts = selectedArtifacts.filter(a => checkedArtifactIds.has(a.id));
      
      const res = await fetch(`${API}/api/ai/create-artifact/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          description: aiArtifactDescription,
          artifacts: referencedArtifacts.map(a => ({
            id: a.id,
            title: a.title || a.filename,
            content: artifactContents[a.id] || ''
          }))
        }),
      });

      if (res.ok) {
        const newArtifact = await res.json();
        // Add the new artifact to selectedArtifacts
        const createdArtifact: Artifact = {
          id: newArtifact.id,
          title: newArtifact.title,
          filename: newArtifact.title,
          type: newArtifact.type,
          description: newArtifact.description,
          generation_method: 'ai_generated'
        };
        setSelectedArtifacts(prev => [...prev, createdArtifact]);
        // Also add to local artifact list so it appears in the left artifacts panel
        setLocalArtifacts(prev => [createdArtifact, ...prev]);
        setAIArtifactDescription('');
        setCheckedArtifactIds(new Set()); // Reset checked artifacts
        setShowAIArtifactModal(false);
        alert('AI artifact created successfully!');
      } else {
        const error = await res.json();
        setAIArtifactError(error.detail || 'Failed to create artifact');
      }
    } catch (err: any) {
      setAIArtifactError(err.message || 'Error creating artifact');
    } finally {
      setAIArtifactLoading(false);
    }
  };

  // Save changes
  const handleSave = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluation-tasks/${editingTask.id}/`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...editingTask,
          artifacts: selectedArtifacts.map(a => a.id)
        }),
      });

      if (res.ok) {
        const updatedTask = await res.json();
        setEditingTask(updatedTask);
        setIsEditing(false);
        alert('Task updated successfully!');
      } else {
        const error = await res.json();
        alert(`Failed to update task: ${error.detail || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Error updating task: ${err.message}`);
    }
  };

  // Save artifacts
  const handleSaveArtifacts = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluation-tasks/${editingTask.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          artifacts: selectedArtifacts.map(a => a.id)
        }),
      });

      if (res.ok) {
        const response = await res.json();
        // Update task with returned artifacts
        const updatedTask = {
          ...editingTask,
          artifacts: response.artifacts || selectedArtifacts
        };
        setEditingTask(updatedTask);
        onUpdate(updatedTask);
        alert('Artifacts saved successfully!');
      } else {
        const error = await res.json();
        alert(`Failed to save artifacts: ${error.detail || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Error saving artifacts: ${err.message}`);
    }
  };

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
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'var(--bg)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div>
            {isEditing ? (
              <input
                type="text"
                value={editingTask.title}
                onChange={(e) => updateTaskField('title', e.target.value)}
                style={{
                  fontSize: 20,
                  fontWeight: 600,
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  padding: '4px 8px',
                  background: 'var(--panel-bg)',
                  color: 'var(--text)'
                }}
              />
            ) : (
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{editingTask.title}</h2>
            )}
            {isEditing ? (
              <textarea
                value={editingTask.description}
                onChange={(e) => updateTaskField('description', e.target.value)}
                rows={2}
                style={{
                  width: '100%',
                  marginTop: '8px',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  padding: '4px 8px',
                  fontSize: 14,
                  background: 'var(--panel-bg)',
                  color: 'var(--text)',
                  resize: 'vertical'
                }}
              />
            ) : (
              <p style={{ margin: '4px 0 0 0', color: 'var(--muted)', fontSize: 14 }}>
                {editingTask.description}
              </p>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {isEditing ? (
            <>
              <button
                onClick={() => {
                  setEditingTask(task);
                  setSelectedArtifacts(task.artifacts || []);
                  setIsEditing(false);
                }}
                style={{
                  padding: '8px 16px',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 14
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                style={{
                  padding: '8px 16px',
                  background: 'var(--accent)',
                  color: 'var(--panel-bg)',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                Save Changes
              </button>
            </>
          ) : (
            <button
              onClick={() => setIsEditing(true)}
              style={{
                padding: '8px 16px',
                background: 'var(--accent)',
                color: 'var(--panel-bg)',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 600
              }}
            >
              ✏️ Edit Task
            </button>
          )}
          <button
            onClick={onClose}
            style={{
              padding: '8px 12px',
              background: 'transparent',
              border: '1px solid var(--border)',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 18
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Task Info Bar */}
      <div style={{
        padding: '12px 20px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        background: 'var(--bg)',
        flexWrap: 'wrap'
      }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Type:</span>
          {isEditing ? (
            <select
              value={editingTask.task_type}
              onChange={(e) => updateTaskField('task_type', e.target.value)}
              style={{
                padding: '4px 8px',
                borderRadius: 4,
                border: '1px solid var(--border)',
                fontSize: 12
              }}
            >
              <option value="side-by-side">Side-by-Side</option>
              <option value="three-way">Three-Way</option>
              <option value="textual-semantic">Textual vs Semantic</option>
            </select>
          ) : (
            <span style={{
              padding: '4px 8px',
              background: '#dbeafe',
              color: '#1e40af',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 500
            }}>
              {editingTask.task_type === 'side-by-side' ? '🔄 Side-by-Side' :
               editingTask.task_type === 'three-way' ? '🔺 Three-Way' :
               editingTask.task_type === 'textual-semantic' ? '📝 Textual vs Semantic' :
               editingTask.task_type}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Max Artifacts:</span>
          {isEditing ? (
            <select
              value={editingTask.max_artifacts}
              onChange={(e) => updateTaskField('max_artifacts', parseInt(e.target.value))}
              style={{
                padding: '4px 8px',
                borderRadius: 4,
                border: '1px solid var(--border)',
                fontSize: 12
              }}
            >
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          ) : (
            <span style={{ fontSize: 14 }}>{editingTask.max_artifacts}</span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Selected:</span>
          <span style={{ fontSize: 14, color: 'var(--accent)' }}>
            {selectedArtifacts.length}/{editingTask.max_artifacts}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Comparison Mode:</span>
          {isEditing ? (
            <select
              value={editingTask.comparison_mode}
              onChange={(e) => updateTaskField('comparison_mode', e.target.value)}
              style={{
                padding: '4px 8px',
                borderRadius: 4,
                border: '1px solid var(--border)',
                fontSize: 12
              }}
            >
              <option value="multiple-choice">Multiple Choice</option>
              <option value="rating">Rating</option>
            </select>
          ) : (
            <span style={{
              padding: '4px 8px',
              background: editingTask.comparison_mode === 'multiple-choice' ? '#dbeafe' : '#dcfce7',
              color: editingTask.comparison_mode === 'multiple-choice' ? '#1e40af' : '#166534',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 500
            }}>
              {editingTask.comparison_mode === 'multiple-choice' ? '🔘 Multiple Choice' : '⭐ Rating'}
            </span>
          )}
        </div>

        {editingTask.blinded && (
          <span style={{
            padding: '4px 8px',
            background: '#fef3c7',
            color: '#92400e',
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 500
          }}>
            👁️‍🗨️ Blinded
          </span>
        )}
      </div>

      {/* Mode Toggle */}
      <div style={{
        padding: '12px 20px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        gap: 12,
        background: 'var(--bg)'
      }}>
        <button
          onClick={() => setComparisonMode('preview')}
          style={{
            padding: '8px 16px',
            borderRadius: 6,
            border: comparisonMode === 'preview' ? '2px solid var(--accent)' : '1px solid var(--border)',
            background: comparisonMode === 'preview' ? 'var(--accent)' : 'var(--panel-bg)',
            color: comparisonMode === 'preview' ? 'var(--panel-bg)' : 'var(--text)',
            cursor: 'pointer',
            fontWeight: 500
          }}
        >
          📋 Manage Artifacts ({selectedArtifacts.length})
        </button>
        <button
          onClick={() => setComparisonMode('comparison')}
          disabled={selectedArtifacts.length === 0}
          style={{
            padding: '8px 16px',
            borderRadius: 6,
            border: comparisonMode === 'comparison' ? '2px solid var(--accent)' : '1px solid var(--border)',
            background: comparisonMode === 'comparison' ? 'var(--accent)' : 'var(--panel-bg)',
            color: comparisonMode === 'comparison' ? 'var(--panel-bg)' : 'var(--text)',
            cursor: selectedArtifacts.length === 0 ? 'not-allowed' : 'pointer',
            fontWeight: 500,
            opacity: selectedArtifacts.length === 0 ? 0.5 : 1
          }}
        >
          🔍 Preview Comparison
        </button>
      </div>

      {/* Content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {comparisonMode === 'preview' ? (
          /* Artifact Management Mode */
          <div style={{ flex: 1, display: 'flex' }}>
            {/* Artifact List */}
            <div style={{
              width: '350px',
              borderRight: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              background: 'var(--bg)'
            }}>
              <div style={{ padding: '16px', borderBottom: '1px solid var(--border)' }}>
                <h3 style={{ margin: '0 0 12px 0', fontSize: 16 }}>Available Artifacts</h3>

                {/* Search and Filter */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input
                    type="text"
                    placeholder="Search artifacts..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                      fontSize: 14
                    }}
                  />
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                      fontSize: 14
                    }}
                  >
                    <option value="">All Types</option>
                    {artifactTypes.map(type => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Artifact List */}
              <div style={{ flex: 1, overflow: 'auto', padding: '8px' }}>
                {filteredArtifacts.map(artifact => {
                  const isSelected = selectedArtifacts.some(a => a.id === artifact.id);
                  return (
                    <div
                      key={artifact.id}
                      onClick={() => handleArtifactSelect(artifact)}
                      style={{
                        padding: '12px',
                        marginBottom: '8px',
                        borderRadius: '8px',
                        border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border)',
                        background: isSelected ? 'rgba(59, 130, 246, 0.1)' : 'var(--panel-bg)',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: '4px' }}>
                        {artifact.title || artifact.filename}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: '4px' }}>
                        Type: {artifact.type}
                      </div>
                      {artifact.file_size && (
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          Size: {(artifact.file_size / 1024).toFixed(1)} KB
                        </div>
                      )}
                      {isSelected && (
                        <div style={{
                          marginTop: '8px',
                          padding: '4px 8px',
                          background: 'var(--accent)',
                          color: 'var(--panel-bg)',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '500',
                          display: 'inline-block'
                        }}>
                          ✓ Selected
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Selected Artifacts Preview */}
            <div style={{ flex: 1, padding: '16px', background: 'var(--panel-bg)', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ margin: 0 }}>Selected Artifacts Preview</h3>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => {
                      setShowAIArtifactModal(true);
                      setCheckedArtifactIds(new Set()); // Reset checked artifacts when opening modal
                    }}
                    style={{
                      padding: '8px 16px',
                      background: 'linear-gradient(135deg, var(--accent), #9c27b0)',
                      color: 'white',
                      border: 'none',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontSize: 14,
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    ✨ Create with AI
                  </button>
                  {selectedArtifacts.length > 0 && (
                    <button
                      onClick={handleSaveArtifacts}
                      style={{
                        padding: '8px 16px',
                        background: 'var(--accent)',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontSize: 14,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      💾 Save Artifacts
                    </button>
                  )}
                </div>
              </div>

              {selectedArtifacts.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '60px 20px',
                  color: 'var(--muted)'
                }}>
                  <div style={{ fontSize: 48, marginBottom: 16 }}>📄</div>
                  <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
                    No Artifacts Selected
                  </div>
                  <div style={{ fontSize: 14 }}>
                    Select artifacts from the list to preview them
                  </div>
                </div>
              ) : (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: selectedArtifacts.length === 1 ? '1fr' :
                                       selectedArtifacts.length === 2 ? '1fr 1fr' : '1fr 1fr 1fr',
                  gap: '16px',
                  height: 'calc(100vh - 250px)'
                }}>
                  {selectedArtifacts.map((artifact, index) => (
                    <ArtifactPreviewCard
                      key={artifact.id}
                      artifact={artifact}
                      content={artifactContents[artifact.id]}
                      onRemove={() => handleArtifactSelect(artifact)}
                      isBlinded={editingTask.blinded}
                      apiUrl={API}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Comparison Preview Mode - Shows how participant will see the evaluation task */
          <div style={{
            flex: 1,
            overflow: 'auto',
            padding: '16px'
          }}>
            {/* Task Instructions */}
            <div style={{
              background: 'var(--bg)',
              padding: '16px',
              borderRadius: '8px',
              marginBottom: '16px',
              border: '1px solid var(--border)'
            }}>
              <h3 style={{ margin: '0 0 8px 0', fontSize: 16 }}>📝 Instructions</h3>
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>
                {editingTask.instructions || 'Please evaluate the following artifacts according to the criteria.'}
              </p>
            </div>

            {/* Comparison Mode Selection for Multiple Choice */}
            {editingTask.comparison_mode === 'multiple-choice' && (
              <div style={{
                background: '#dbeafe',
                padding: '16px',
                borderRadius: '8px',
                marginBottom: '16px',
                border: '1px solid #3b82f6'
              }}>
                <h4 style={{ margin: '0 0 12px 0', fontSize: 15, color: '#1e40af' }}>
                  🔘 Select the best artifact
                </h4>
                <p style={{ margin: '0 0 16px 0', fontSize: 13, color: '#1e40af' }}>
                  Choose one artifact that you think performs the best:
                </p>
              </div>
            )}

            {/* Artifacts Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: selectedArtifacts.length === 2 ? '1fr 1fr' : '1fr 1fr 1fr',
              gap: '16px',
              marginBottom: '24px'
            }}>
              {selectedArtifacts.map((artifact, index) => (
                <div key={artifact.id} style={{
                  border: selectedArtifactChoice === artifact.id ? '3px solid var(--accent)' : '1px solid var(--border)',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  background: 'var(--panel-bg)',
                  transition: 'all 0.2s'
                }}>
                  {/* Artifact Header with Radio/Rating */}
                  <div style={{
                    padding: '12px 16px',
                    background: 'var(--bg)',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>
                        {editingTask.blinded ? `Artifact ${index + 1}` : (artifact.title || artifact.filename)}
                      </div>
                      
                      {/* Multiple Choice Radio Button */}
                      {editingTask.comparison_mode === 'multiple-choice' && (
                        <div
                          onClick={() => setSelectedArtifactChoice(artifact.id)}
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '50%',
                            border: '2px solid var(--accent)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            background: selectedArtifactChoice === artifact.id ? 'var(--accent)' : 'transparent',
                            transition: 'all 0.2s'
                          }}
                        >
                          {selectedArtifactChoice === artifact.id && (
                            <div style={{
                              width: '12px',
                              height: '12px',
                              borderRadius: '50%',
                              background: 'white'
                            }} />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Rating Stars */}
                    {editingTask.comparison_mode === 'rating' && (
                      <div>
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: '6px' }}>
                          Rate this artifact:
                        </div>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <span
                              key={star}
                              onClick={() => setArtifactRatings(prev => ({ ...prev, [artifact.id]: star }))}
                              style={{
                                fontSize: '24px',
                                cursor: 'pointer',
                                color: (artifactRatings[artifact.id] || 0) >= star ? '#fbbf24' : '#d1d5db',
                                transition: 'all 0.2s',
                                userSelect: 'none'
                              }}
                              onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.2)'}
                              onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                            >
                              ★
                            </span>
                          ))}
                          {artifactRatings[artifact.id] && (
                            <span style={{
                              marginLeft: '8px',
                              fontSize: '14px',
                              fontWeight: 600,
                              color: 'var(--accent)'
                            }}>
                              {artifactRatings[artifact.id]}/5
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Artifact Content */}
                  <div
                    ref={el => scrollRefs.current[index] = el}
                    onScroll={handleScroll(index)}
                    style={{
                      flex: 1,
                      overflow: 'auto',
                      padding: '16px',
                      minHeight: '300px',
                      maxHeight: '400px'
                    }}
                  >
                    <ArtifactContent
                      artifact={artifact}
                      content={artifactContents[artifact.id]}
                      apiUrl={API}
                    />
                  </div>

                  {/* Comment Section */}
                  <div style={{
                    padding: '12px 16px',
                    background: 'var(--bg)',
                    borderTop: '1px solid var(--border)'
                  }}>
                    <label style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--text)',
                      marginBottom: '6px',
                      display: 'block'
                    }}>
                      💬 Comments (Optional)
                    </label>
                    <textarea
                      value={artifactComments[artifact.id] || ''}
                      onChange={(e) => setArtifactComments(prev => ({ ...prev, [artifact.id]: e.target.value }))}
                      placeholder="Add your comments about this artifact..."
                      style={{
                        width: '100%',
                        minHeight: '80px',
                        padding: '8px',
                        borderRadius: '6px',
                        border: '1px solid var(--border)',
                        fontSize: '13px',
                        fontFamily: 'inherit',
                        resize: 'vertical',
                        background: 'var(--panel-bg)',
                        color: 'var(--text)'
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Submit Button Preview */}
            <div style={{
              display: 'flex',
              justifyContent: 'center',
              padding: '20px 0'
            }}>
              <button
                style={{
                  padding: '12px 32px',
                  background: 'var(--accent)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '16px',
                  fontWeight: 600,
                  cursor: 'not-allowed',
                  opacity: 0.7
                }}
                disabled
                title="This is a preview only"
              >
                🚀 Submit Evaluation (Preview Only)
              </button>
            </div>

            {/* Preview Note */}
            <div style={{
              background: '#fef3c7',
              padding: '16px',
              borderRadius: '8px',
              border: '1px solid #f59e0b',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: 14, color: '#92400e', fontWeight: 500 }}>
                ℹ️ This is a preview of how participants will see and interact with the evaluation task.
              </div>
            </div>
          </div>
        )}

        {/* AI Artifact Modal */}
        <AIArtifactModal
          isOpen={showAIArtifactModal}
          onClose={() => {
            setShowAIArtifactModal(false);
            setAIArtifactDescription('');
            setAIArtifactError('');
          }}
          onCreate={handleCreateAIArtifact}
          description={aiArtifactDescription}
          onDescriptionChange={setAIArtifactDescription}
          isLoading={aiArtifactLoading}
          error={aiArtifactError}
          selectedArtifacts={selectedArtifacts}
          artifactContents={artifactContents}
          checkedArtifactIds={checkedArtifactIds}
          onToggleArtifact={(artifactId) => {
            setCheckedArtifactIds(prev => {
              const newSet = new Set(prev);
              if (newSet.has(artifactId)) {
                newSet.delete(artifactId);
              } else {
                newSet.add(artifactId);
              }
              return newSet;
            });
          }}
        />
      </div>
    </div>
  );
};

// Artifact Preview Card Component
const ArtifactPreviewCard: React.FC<{
  artifact: Artifact;
  content?: string;
  onRemove: () => void;
  isBlinded: boolean;
  apiUrl: string;
}> = ({ artifact, content, onRemove, isBlinded, apiUrl }) => {
  const filename = artifact.filename || artifact.title || '';
  const fileExt = filename.split('.').pop()?.toLowerCase() || '';
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt);

  return (
    <div style={{
      border: '1px solid var(--border)',
      borderRadius: '8px',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--panel-bg)'
    }}>
      {/* Header */}
      <div style={{
        padding: '12px 16px',
        background: 'var(--bg)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>
          {isBlinded ? `Artifact` : (artifact.title || artifact.filename)}
        </div>
        <button
          onClick={onRemove}
          style={{
            padding: '4px 8px',
            background: '#ef4444',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '12px'
          }}
        >
          Remove
        </button>
      </div>

      {/* Content */}
      <div style={{
        flex: 1,
        overflow: 'auto',
        padding: '16px'
      }}>
        {isImage ? (
          <img
            src={`${apiUrl}/api/artifacts/${artifact.id}/download/`}
            alt={artifact.title || 'Artifact'}
            style={{
              width: '100%',
              height: 'auto',
              borderRadius: '4px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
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
        ) : content && typeof content === 'string' && content.startsWith('blob:') && filename.split('.').pop()?.toLowerCase() === 'pdf' ? (
          <div style={{ textAlign: 'center' }}>
            <iframe
              src={content}
              style={{
                width: '100%',
                height: '500px',
                border: '1px solid var(--border)',
                borderRadius: '4px'
              }}
              title={artifact.title || 'PDF Document'}
              onError={(e) => {
                const target = e.target as HTMLIFrameElement;
                const parent = target.parentElement;
                if (parent) {
                  parent.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--muted); font-size: 16px;">❌ PDF preview not available. <button onclick="window.open(\'' + content + '\', \'_blank\')" style="background: #3b82f6; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; margin-top: 12px;">PDF\'yi Aç</button></div>';
                }
              }}
            />
            <div style={{ marginTop: 12, fontSize: 13, color: 'var(--muted)' }}>
              📄 PDF Document Preview
            </div>
          </div>
        ) : content === 'UNSUPPORTED_FILE_TYPE' ? (
          <div style={{
            padding: '40px',
            textAlign: 'center',
            color: 'var(--muted)',
            fontSize: '14px'
          }}>
            📄 {artifact.type === 'requirements_doc' ? 'Document' : artifact.type} dosyaları için önizleme desteklenmiyor
          </div>
        ) : content === 'ERROR_LOADING_CONTENT' ? (
          <div style={{
            padding: '40px',
            textAlign: 'center',
            color: '#ef4444',
            fontSize: '14px'
          }}>
            ❌ İçerik yüklenirken hata oluştu
          </div>
        ) : content ? (
          <pre style={{
            margin: 0,
            fontSize: '12px',
            fontFamily: 'Monaco, Menlo, monospace',
            background: '#1e1e1e',
            color: '#d4d4d4',
            padding: '12px',
            borderRadius: '4px',
            overflow: 'auto',
            whiteSpace: 'pre-wrap'
          }}>
            {content.length > 10000 ? content.substring(0, 10000) + '\n\n[... içerik kısaltıldı ...]' : content}
          </pre>
        ) : (
          <div style={{
            padding: '40px',
            textAlign: 'center',
            color: 'var(--muted)',
            fontSize: '14px'
          }}>
            ⏳ İçerik yükleniyor...
          </div>
        )}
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
          src={`${apiUrl}/api/artifacts/${artifact.id}/preview`}
          alt={artifact.title || 'Artifact'}
          style={{
            width: '100%',
            height: 'auto',
            borderRadius: '4px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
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

  if (isPDF) {
    if (content && typeof content === 'string' && content.startsWith('blob:')) {
      return (
        <div style={{ textAlign: 'center' }}>
          <iframe
            src={content}
            style={{
              width: '100%',
              height: '600px',
              border: '1px solid var(--border)',
              borderRadius: '4px'
            }}
            title={artifact.title || 'PDF Document'}
            onError={(e) => {
              const target = e.target as HTMLIFrameElement;
              const parent = target.parentElement;
              if (parent) {
                parent.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--muted); font-size: 16px;">❌ PDF preview not available. <button onclick="window.open(\'' + content + '\', \'_blank\')" style="background: #3b82f6; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; margin-top: 12px;">PDF\'yi Aç</button></div>';
              }
            }}
          />
        </div>
      );
    } else {
      return (
        <div style={{
          padding: '40px',
          textAlign: 'center',
          color: 'var(--muted)',
          fontSize: '14px'
        }}>
          ⏳ PDF yükleniyor...
        </div>
      );
    }
  }

  if (content === 'UNSUPPORTED_FILE_TYPE') {
    return (
      <div style={{
        padding: '40px',
        textAlign: 'center',
        color: 'var(--muted)',
        fontSize: '14px'
      }}>
        📄 {artifact.type === 'requirements_doc' ? 'Document' : artifact.type} dosyaları için önizleme desteklenmiyor
      </div>
    );
  }

  if (content === 'ERROR_LOADING_CONTENT') {
    return (
      <div style={{
        padding: '40px',
        textAlign: 'center',
        color: '#ef4444',
        fontSize: '14px'
      }}>
        ❌ İçerik yüklenirken hata oluştu
      </div>
    );
  }

  if (content) {
    return (
      <pre style={{
        margin: 0,
        fontSize: '13px',
        fontFamily: 'Monaco, Menlo, monospace',
        background: '#1e1e1e',
        color: '#d4d4d4',
        padding: '16px',
        borderRadius: '4px',
        overflow: 'visible',
        whiteSpace: 'pre-wrap',
        lineHeight: '1.5'
      }}>
        {content}
      </pre>
    );
  }

  return (
    <div style={{
      padding: '40px',
      textAlign: 'center',
      color: 'var(--muted)',
      fontSize: '14px'
    }}>
      ⏳ İçerik yükleniyor...
    </div>
  );
};

// AI Artifact Modal Component
const AIArtifactModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onCreate: () => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  isLoading: boolean;
  error: string;
  selectedArtifacts: Artifact[];
  artifactContents: {[key: number]: string};
  checkedArtifactIds: Set<number>;
  onToggleArtifact: (artifactId: number) => void;
}> = ({ isOpen, onClose, onCreate, description, onDescriptionChange, isLoading, error, selectedArtifacts, artifactContents, checkedArtifactIds, onToggleArtifact }) => {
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
        background: 'var(--bg)',
        borderRadius: '8px',
        boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)',
        width: '90%',
        maxWidth: '700px',
        maxHeight: '90vh',
        overflow: 'auto',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Header */}
        <div style={{
          padding: '20px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>✨ Create Artifact with AI</h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: 'var(--muted)'
            }}
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px', flex: 1 }}>
          {/* Description Input */}
          <label style={{ display: 'block', marginBottom: '12px', fontSize: '14px', fontWeight: 500 }}>
            Describe what artifact you want to create:
          </label>
          <textarea
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="E.g., 'Create a Python function that reverses a string and returns its character count'"
            disabled={isLoading}
            style={{
              width: '100%',
              minHeight: '120px',
              padding: '12px',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              fontSize: '14px',
              fontFamily: 'inherit',
              resize: 'vertical',
              background: 'var(--input-bg)',
              color: 'var(--text)',
              opacity: isLoading ? 0.6 : 1,
              cursor: isLoading ? 'not-allowed' : 'text'
            }}
          />

          {/* Reference Artifacts Selection */}
          {selectedArtifacts.length > 0 && (
            <div style={{ marginTop: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', fontWeight: 500, color: 'var(--muted)' }}>
                📚 Reference Artifacts (optional - AI will use selected artifacts for context):
              </label>
              <div style={{
                background: 'var(--panel-bg)',
                padding: '12px',
                borderRadius: '6px',
                maxHeight: '150px',
                overflow: 'auto',
                border: '1px solid var(--border)'
              }}>
                {selectedArtifacts.map(art => {
                  const isChecked = checkedArtifactIds.has(art.id);
                  return (
                    <div key={art.id} style={{
                      padding: '10px',
                      marginBottom: '8px',
                      background: isChecked ? 'rgba(59, 130, 246, 0.1)' : 'var(--bg)',
                      borderRadius: '4px',
                      fontSize: '12px',
                      borderLeft: '2px solid ' + (isChecked ? 'var(--accent)' : 'transparent'),
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                    onClick={() => onToggleArtifact(art.id)}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleArtifact(art.id)}
                        style={{
                          marginTop: '2px',
                          cursor: 'pointer'
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <strong>{art.title || art.filename}</strong>
                        <div style={{ color: 'var(--muted)', fontSize: '11px', marginTop: '2px' }}>
                          {art.type} · {artifactContents[art.id]?.substring(0, 50)}...
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '8px', fontStyle: 'italic' }}>
                ℹ️ Selected artifacts will be sent to AI as reference material
              </div>
            </div>
          )}

          {/* Error Display */}
          {error && (
            <div style={{
              marginTop: '12px',
              padding: '12px',
              background: '#fee2e2',
              color: '#dc2626',
              borderRadius: '6px',
              fontSize: '14px'
            }}>
              ⚠️ {error}
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <div style={{
              marginTop: '12px',
              textAlign: 'center',
              color: 'var(--muted)'
            }}>
              <div style={{
                display: 'inline-block',
                width: '20px',
                height: '20px',
                border: '2px solid var(--border)',
                borderTop: '2px solid var(--accent)',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite'
              }}></div>
              <div style={{ marginTop: '8px', fontSize: '14px' }}>Generating artifact...</div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '16px 20px',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '12px'
        }}>
          <button
            onClick={onClose}
            disabled={isLoading}
            style={{
              padding: '8px 16px',
              background: 'var(--border)',
              color: 'var(--text)',
              border: 'none',
              borderRadius: '6px',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: 500,
              opacity: isLoading ? 0.6 : 1
            }}
          >
            Cancel
          </button>
          <button
            onClick={onCreate}
            disabled={isLoading || !description.trim()}
            style={{
              padding: '8px 16px',
              background: 'var(--accent)',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: isLoading || !description.trim() ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: 600,
              opacity: isLoading || !description.trim() ? 0.6 : 1
            }}
          >
            {isLoading ? 'Creating...' : '✨ Create'}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default EvaluationTaskPreview;
