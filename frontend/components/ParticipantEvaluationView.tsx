import React, { useState, useEffect, useRef, useCallback } from 'react';
import PdfAnnotationViewer from './PdfAnnotationViewer';
import dynamic from 'next/dynamic';

// Dynamically import Monaco Editor to avoid SSR issues
const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

// Language detection based on file extension
const getLanguageFromFilename = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const languageMap: { [key: string]: string } = {
    'js': 'javascript',
    'jsx': 'javascript',
    'ts': 'typescript',
    'tsx': 'typescript',
    'py': 'python',
    'java': 'java',
    'c': 'c',
    'cpp': 'cpp',
    'cc': 'cpp',
    'h': 'c',
    'hpp': 'cpp',
    'cs': 'csharp',
    'go': 'go',
    'rs': 'rust',
    'rb': 'ruby',
    'php': 'php',
    'swift': 'swift',
    'kt': 'kotlin',
    'scala': 'scala',
    'r': 'r',
    'sql': 'sql',
    'html': 'html',
    'css': 'css',
    'scss': 'scss',
    'less': 'less',
    'json': 'json',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml',
    'md': 'markdown',
    'sh': 'shell',
    'bash': 'shell',
    'zsh': 'shell',
    'txt': 'plaintext',
  };
  return languageMap[ext] || 'plaintext';
};

// Check if file is a code file (only programming languages, not text files)
// Text files like txt, md should remain as PDF for annotation support
const isCodeFile = (filename: string): boolean => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const codeExtensions = [
    'py', 'js', 'jsx', 'ts', 'tsx', 'java', 'c', 'cpp', 'cc', 'h', 'hpp',
    'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala'
  ];
  return codeExtensions.includes(ext);
};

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

interface CodeEdit {
  artifact_id: number;
  original_content: string;
  edited_content: string;
  edit_summary?: string;
  lines_added?: number;
  lines_removed?: number;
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
  const [originalContents, setOriginalContents] = useState<{[key: number]: string}>({});
  const [editedContents, setEditedContents] = useState<{[key: number]: string}>({});
  const [codeEdits, setCodeEdits] = useState<{[key: number]: CodeEdit}>({});
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [newAnnotation, setNewAnnotation] = useState<string>('');
  const [annotationLineNumber, setAnnotationLineNumber] = useState<string>('');
  const [selectedArtifactId, setSelectedArtifactId] = useState<number | null>(artifacts[0]?.id || null);
  const [showAnnotationPanel, setShowAnnotationPanel] = useState(true);
  const [savingEdit, setSavingEdit] = useState<number | null>(null);
  const [editMode, setEditMode] = useState<{[key: number]: boolean}>({});
  const scrollRefs = useRef<(HTMLDivElement | null)[]>([]);

  const getAuthToken = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  };

  // Load artifact content
  const loadArtifactContent = async (artifact: Artifact) => {
    if (artifactContents[artifact.id] !== undefined) return;

    try {
      const token = getAuthToken();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';
      // Fetch once and decide based on Content-Type (some artifacts are converted to PDF server-side)
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
        headers: token ? { 'X-User-Id': token } : {},
      });

      if (!res.ok) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        return;
      }

      const contentType = (res.headers.get('Content-Type') || '').toLowerCase();

      if (contentType.includes('pdf')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        return;
      }

      if (contentType.startsWith('image/')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        return;
      }

      try {
        const text = await res.text();
        setArtifactContents(prev => ({ ...prev, [artifact.id]: text }));
        // Store original content for code files (for diff comparison later)
        if (isCodeFile(filename)) {
          setOriginalContents(prev => ({ ...prev, [artifact.id]: text }));
          setEditedContents(prev => ({ ...prev, [artifact.id]: text }));
        }
      } catch (e) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
      }
    } catch (err) {
      console.error('Error loading artifact content:', err);
      setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
    }
  };

  // Load existing code edits
  const loadCodeEdits = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/code-edits/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const edits = await res.json();
        const editsMap: {[key: number]: CodeEdit} = {};
        const editedMap: {[key: number]: string} = {};
        edits.forEach((edit: any) => {
          editsMap[edit.artifact_id] = edit;
          editedMap[edit.artifact_id] = edit.edited_content;
        });
        setCodeEdits(editsMap);
        setEditedContents(prev => ({ ...prev, ...editedMap }));
      }
    } catch (err) {
      console.error('Error loading code edits:', err);
    }
  };

  // Save code edit
  const saveCodeEdit = async (artifactId: number) => {
    const original = originalContents[artifactId] || '';
    const edited = editedContents[artifactId] || '';
    
    if (original === edited) {
      alert('No changes to save');
      return;
    }

    setSavingEdit(artifactId);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/code-edits/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          artifact_id: artifactId,
          original_content: original,
          edited_content: edited,
          edit_summary: ''
        })
      });

      if (!res.ok) throw new Error('Failed to save code edit');

      const result = await res.json();
      setCodeEdits(prev => ({
        ...prev,
        [artifactId]: {
          artifact_id: artifactId,
          original_content: original,
          edited_content: edited,
          lines_added: result.lines_added,
          lines_removed: result.lines_removed
        }
      }));
      setEditMode(prev => ({ ...prev, [artifactId]: false }));
      alert(`Code saved! (+${result.lines_added} / -${result.lines_removed} lines)`);
    } catch (e) {
      console.error('Error saving code edit:', e);
      alert('Failed to save code edit');
    } finally {
      setSavingEdit(null);
    }
  };

  // Reset code to original
  const resetCode = (artifactId: number) => {
    const original = originalContents[artifactId] || '';
    setEditedContents(prev => ({ ...prev, [artifactId]: original }));
    setEditMode(prev => ({ ...prev, [artifactId]: false }));
  };

  // Load content for all artifacts
  useEffect(() => {
    artifacts.forEach(artifact => loadArtifactContent(artifact));
    loadCodeEdits();
  }, [artifacts]);

  // Load existing annotations
  useEffect(() => {
    const fetchAnnotations = async () => {
      try {
        const token = getAuthToken();
        const res = await fetch(`${API}/api/evaluations/${evaluationId}/annotations/`, {
          headers: token ? { 'X-User-Id': token } : {},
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
      const lineNum = annotationLineNumber ? parseInt(annotationLineNumber, 10) : null;
      
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/annotations/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          artifact_id: selectedArtifactId,
          annotation_text: newAnnotation,
          annotation_type: 'comment',
          line_number: lineNum
        })
      });

      if (!res.ok) throw new Error('Failed to add annotation');

      const annotation = await res.json();
      setAnnotations(prev => [...prev, annotation]);
      setNewAnnotation('');
      setAnnotationLineNumber('');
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
                fontSize: 14,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span>{artifact.title || artifact.filename}</span>
                {/* Edit badge for code files */}
                {isCodeFile(artifact.filename || artifact.title || '') && codeEdits[artifact.id] && (
                  <span style={{
                    padding: '2px 8px',
                    background: '#10b981',
                    color: 'white',
                    borderRadius: 4,
                    fontSize: 11,
                    fontWeight: 600
                  }}>
                    ✓ Edited
                  </span>
                )}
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
                  editedContent={editedContents[artifact.id]}
                  isEditMode={editMode[artifact.id] || false}
                  onEditModeChange={(mode: boolean) => setEditMode(prev => ({ ...prev, [artifact.id]: mode }))}
                  onContentChange={(content: string) => setEditedContents(prev => ({ ...prev, [artifact.id]: content }))}
                  onSave={() => saveCodeEdit(artifact.id)}
                  onReset={() => resetCode(artifact.id)}
                  isSaving={savingEdit === artifact.id}
                  hasUnsavedChanges={editedContents[artifact.id] !== originalContents[artifact.id]}
                  apiUrl={API}
                  annotations={annotations}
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

              {/* Line Number Input (optional) */}
              <div style={{ marginBottom: 8 }}>
                <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                  Line Number (optional - for code files)
                </label>
                <input
                  type="number"
                  min="1"
                  value={annotationLineNumber}
                  onChange={(e) => setAnnotationLineNumber(e.target.value)}
                  placeholder="e.g., 15"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--panel-bg)',
                    color: 'var(--text)',
                    fontSize: 14
                  }}
                />
              </div>

              {/* Add Annotation */}
              <textarea
                value={newAnnotation}
                onChange={(e) => setNewAnnotation(e.target.value)}
                placeholder="Add your annotation here... (e.g., 'This function has a bug on line 15')"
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
                ➕ Add Annotation {annotationLineNumber && `(Line ${annotationLineNumber})`}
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
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>📎 {artifact?.title || 'Unknown Artifact'}</span>
                          {ann.line_number && (
                            <span style={{
                              padding: '2px 6px',
                              background: 'var(--accent)',
                              color: 'white',
                              borderRadius: 4,
                              fontSize: 10,
                              fontWeight: 600
                            }}>
                              Line {ann.line_number}
                            </span>
                          )}
                        </div>
                        <div style={{ marginTop: 6 }}>{ann.annotation_text}</div>
                        {ann.highlighted_text && (
                          <div style={{
                            marginTop: 8,
                            padding: 8,
                            background: 'rgba(59, 130, 246, 0.1)',
                            borderRadius: 4,
                            fontFamily: 'Monaco, Menlo, monospace',
                            fontSize: 11,
                            color: 'var(--text)'
                          }}>
                            "{ann.highlighted_text}"
                          </div>
                        )}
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

// Artifact Content Component with Code Editor Support
const ArtifactContent: React.FC<{
  artifact: Artifact;
  content?: string;
  editedContent?: string;
  isEditMode?: boolean;
  onEditModeChange?: (mode: boolean) => void;
  onContentChange?: (content: string) => void;
  onSave?: () => void;
  onReset?: () => void;
  isSaving?: boolean;
  hasUnsavedChanges?: boolean;
  apiUrl: string;
  annotations?: Annotation[];
  onAddAnnotation?: (text: string, lineNumber?: number, highlightedText?: string) => void;
}> = ({ 
  artifact, 
  content, 
  editedContent,
  isEditMode = false,
  onEditModeChange,
  onContentChange,
  onSave,
  onReset,
  isSaving = false,
  hasUnsavedChanges = false,
  apiUrl, 
  annotations = [], 
  onAddAnnotation 
}) => {
  const filename = artifact.filename || artifact.title || '';
  const fileExt = filename.split('.').pop()?.toLowerCase() || '';
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt);
  const isPDF = fileExt === 'pdf';
  const isCode = isCodeFile(filename);
  const language = getLanguageFromFilename(filename);
  
  // Get annotations for this artifact
  const artifactAnnotations = annotations.filter(a => a.artifact_id === artifact.id);
  
  // Get highlighted line numbers from annotations
  const highlightedLines = artifactAnnotations
    .filter(a => a.line_number)
    .map(a => a.line_number as number);

  if (isImage) {
    return (
      <div style={{ textAlign: 'center' }}>
        <img
          src={`${apiUrl}/api/artifacts/${artifact.id}/preview`}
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

  // If server returned a blob URL (likely a PDF), render using PdfAnnotationViewer.
  if (content && typeof content === 'string' && content.startsWith('blob:')) {
    return (
      <div style={{ width: '100%', minHeight: 400 }}>
        <PdfAnnotationViewer artifactId={artifact.id} fileUrl={content} initialPage={1} />
      </div>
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
        ❌ Error loading content. Please try refreshing the page.
        <br /><br />
        <button 
          onClick={() => window.location.reload()}
          style={{
            padding: '8px 16px',
            background: 'var(--accent)',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer'
          }}
        >
          🔄 Refresh
        </button>
      </div>
    );
  }

  // Code file with Monaco Editor
  if (content && isCode) {
    const displayContent = isEditMode ? (editedContent || content) : content;
    
    return (
      <div style={{ height: '100%', minHeight: '500px', display: 'flex', flexDirection: 'column' }}>
        {/* Edit Controls for Code */}
        <div style={{
          padding: '8px 12px',
          background: isEditMode ? 'rgba(16, 185, 129, 0.1)' : 'var(--panel-bg)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!isEditMode ? (
              <button
                onClick={(e) => { e.stopPropagation(); onEditModeChange?.(true); }}
                style={{
                  padding: '6px 12px',
                  background: 'var(--accent)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                ✏️ Edit Code
              </button>
            ) : (
              <>
                <button
                  onClick={(e) => { e.stopPropagation(); onSave?.(); }}
                  disabled={isSaving || !hasUnsavedChanges}
                  style={{
                    padding: '6px 12px',
                    background: isSaving || !hasUnsavedChanges ? 'var(--muted)' : '#10b981',
                    color: 'white',
                    border: 'none',
                    borderRadius: 4,
                    cursor: isSaving || !hasUnsavedChanges ? 'not-allowed' : 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  {isSaving ? '💾 Saving...' : '💾 Save Changes'}
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); onReset?.(); }}
                  style={{
                    padding: '6px 12px',
                    background: '#ef4444',
                    color: 'white',
                    border: 'none',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  ↩️ Reset
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); onEditModeChange?.(false); }}
                  style={{
                    padding: '6px 12px',
                    background: 'var(--panel-bg)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 12
                  }}
                >
                  ✕ Cancel
                </button>
              </>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>
            {isEditMode ? (
              <span style={{ color: hasUnsavedChanges ? '#f59e0b' : '#10b981' }}>
                {hasUnsavedChanges ? '⚠️ Unsaved changes' : '✓ No changes'}
              </span>
            ) : (
              <span>Click "Edit Code" to make changes</span>
            )}
          </div>
        </div>

        {/* Annotation indicators */}
        {artifactAnnotations.length > 0 && (
          <div style={{
            padding: '8px 12px',
            background: 'rgba(59, 130, 246, 0.1)',
            borderBottom: '1px solid var(--border)',
            fontSize: 12,
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap'
          }}>
            <span style={{ fontWeight: 600 }}>📝 {artifactAnnotations.length} Annotations:</span>
            {artifactAnnotations.map((ann, i) => (
              <span 
                key={ann.id || i}
                style={{
                  padding: '2px 8px',
                  background: 'var(--accent)',
                  color: 'white',
                  borderRadius: 4,
                  fontSize: 11
                }}
                title={ann.annotation_text}
              >
                {ann.line_number ? `Line ${ann.line_number}` : `#${i + 1}`}
              </span>
            ))}
          </div>
        )}
        
        <div style={{ flex: 1, minHeight: '450px' }}>
          <MonacoEditor
            height="100%"
            language={language}
            value={displayContent}
            theme="vs-dark"
            onChange={(value) => {
              if (isEditMode && onContentChange) {
                onContentChange(value || '');
              }
            }}
            options={{
              readOnly: !isEditMode,
              minimap: { enabled: true },
              fontSize: 14,
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              wordWrap: 'on',
              automaticLayout: true,
              folding: true,
              glyphMargin: true,
              renderLineHighlight: 'all',
              renderWhitespace: 'selection',
              // Highlight lines with annotations
              lineDecorationsWidth: highlightedLines.length > 0 ? 10 : 0,
            }}
            onMount={(editor, monaco) => {
              // Add decorations for annotated lines
              if (highlightedLines.length > 0) {
                const decorations = highlightedLines.map(lineNum => ({
                  range: new monaco.Range(lineNum, 1, lineNum, 1),
                  options: {
                    isWholeLine: true,
                    className: 'annotated-line-highlight',
                    glyphMarginClassName: 'annotation-glyph',
                    glyphMarginHoverMessage: { value: '📝 Has annotation' },
                    linesDecorationsClassName: 'annotation-line-decoration',
                    overviewRuler: {
                      color: '#3b82f6',
                      position: monaco.editor.OverviewRulerLane.Right
                    }
                  }
                }));
                editor.deltaDecorations([], decorations);
              }
              
              // Add custom CSS for annotations
              const styleId = 'monaco-annotation-styles';
              if (!document.getElementById(styleId)) {
                const style = document.createElement('style');
                style.id = styleId;
                style.textContent = `
                  .annotated-line-highlight {
                    background: rgba(59, 130, 246, 0.15) !important;
                    border-left: 3px solid #3b82f6 !important;
                  }
                  .annotation-glyph {
                    background: #3b82f6;
                    border-radius: 50%;
                    margin-left: 3px;
                  }
                  .annotation-line-decoration {
                    background: #3b82f6;
                    width: 3px !important;
                  }
                `;
                document.head.appendChild(style);
              }
            }}
          />
        </div>
      </div>
    );
  }

  // Plain text content (non-code files)
  if (content && content !== 'IMAGE_FILE') {
    return (
      <div style={{ position: 'relative' }}>
        {/* Annotation indicators for text */}
        {artifactAnnotations.length > 0 && (
          <div style={{
            padding: '8px 12px',
            background: 'rgba(59, 130, 246, 0.1)',
            borderBottom: '1px solid var(--border)',
            marginBottom: 12,
            fontSize: 12,
            borderRadius: '4px 4px 0 0'
          }}>
            <span style={{ fontWeight: 600 }}>📝 {artifactAnnotations.length} Annotations on this artifact</span>
          </div>
        )}
        <pre style={{
          margin: 0,
          fontSize: '13px',
          fontFamily: 'Monaco, Menlo, "Courier New", monospace',
          background: '#1e1e1e',
          color: '#d4d4d4',
          padding: '16px',
          borderRadius: '4px',
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
          lineHeight: '1.6',
          maxHeight: '500px'
        }}>
          {content}
        </pre>
      </div>
    );
  }

  return (
    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)', fontSize: '14px' }}>
      <div style={{ marginBottom: 12 }}>⏳ Loading content...</div>
      <div style={{ 
        width: 40, 
        height: 40, 
        border: '3px solid var(--border)',
        borderTopColor: 'var(--accent)',
        borderRadius: '50%',
        margin: '0 auto',
        animation: 'spin 1s linear infinite'
      }} />
    </div>
  );
};

export default ParticipantEvaluationView;
