import { useRouter } from 'next/router';
import { useEffect, useState, useCallback } from 'react';
import { useNotification } from '../contexts/NotificationContext';
import PdfAnnotationViewer from '../components/PdfAnnotationViewer';
import CodeEditorViewer from '../components/CodeEditorViewer';
import AnnotationQuestionRenderer from '../components/AnnotationQuestionRenderer';
import CodeDiffViewer from '../components/CodeDiffViewer';
import { AnnotationHQuestion, AnnotationEntry } from '../types/templateLab';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// File extension helpers
const PDF_EXTENSIONS = ['pdf'];
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'];
const CODE_EXTENSIONS = ['py', 'js', 'ts', 'jsx', 'tsx', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rb', 'php', 'swift', 'kt', 'rs', 'scala', 'r', 'sql', 'sh', 'bash', 'zsh', 'html', 'css', 'scss', 'less', 'json', 'xml', 'yaml', 'yml', 'md', 'txt'];

const getFileExtension = (filename: string): string => {
  return filename?.split('.').pop()?.toLowerCase() || '';
};

const getFileType = (filename: string): 'pdf' | 'image' | 'code' | 'unknown' => {
  const ext = getFileExtension(filename);
  if (PDF_EXTENSIONS.includes(ext)) return 'pdf';
  if (IMAGE_EXTENSIONS.includes(ext)) return 'image';
  if (CODE_EXTENSIONS.includes(ext)) return 'code';
  return 'unknown';
};

const getLanguageFromExtension = (filename: string): string => {
  const ext = getFileExtension(filename);
  const languageMap: { [key: string]: string } = {
    'py': 'python',
    'js': 'javascript',
    'ts': 'typescript',
    'jsx': 'javascript',
    'tsx': 'typescript',
    'java': 'java',
    'c': 'c',
    'cpp': 'cpp',
    'h': 'c',
    'hpp': 'cpp',
    'cs': 'csharp',
    'go': 'go',
    'rb': 'ruby',
    'php': 'php',
    'swift': 'swift',
    'kt': 'kotlin',
    'rs': 'rust',
    'scala': 'scala',
    'r': 'r',
    'sql': 'sql',
    'sh': 'shell',
    'bash': 'shell',
    'zsh': 'shell',
    'html': 'html',
    'css': 'css',
    'scss': 'scss',
    'less': 'less',
    'json': 'json',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml',
    'md': 'markdown',
    'txt': 'plaintext',
  };
  return languageMap[ext] || 'plaintext';
};

interface Artifact {
  id: number;
  title: string;
  filename: string;
  file_path: string;
  type: string;
  description?: string;
  file_size?: number;
  mime_type?: string;
  generation_method?: string;
  display_position?: number;
}

interface ArtifactAnnotation {
  id: number | string;
  artifact_id: number;
  user_id?: number | null;
  page_number: number;
  type: string;
  data: any;
  created_at?: string;
  updated_at?: string;
}

interface EvaluationResultData {
  evaluation: {
    id: number;
    task_id: number;
    study_id: number;
    participant_id: number;
    status: string;
    started_at?: string;
    completed_at?: string;
    time_spent_seconds?: number;
  };
  task: {
    title: string;
    description: string;
    task_type: string;
    evaluation_method: string;
    instructions?: string;
    rating_criteria?: any[];
  };
  participant: {
    email: string;
    name: string;
  };
  participant_work: {
    annotations: any[];
    artifact_annotations?: { [artifactId: number]: ArtifactAnnotation[] };
    question_responses: { [key: string]: { type: string; value: any; created_at?: string } };
  };
  artifacts?: Artifact[];
  review?: {
    id: number;
    quality_score?: number;
    consistency_score?: number;
    completeness_score?: number;
    review_notes?: string;
    reviewed_at?: string;
    reviewer_email: string;
    reviewer_name: string;
  };
}

// Helper component for displaying code edit responses
function CodeEditDisplay({ response, artifacts }: { 
  response: { type: string; value: any; created_at?: string }; 
  artifacts: Artifact[];
}) {
  const [expandedEdits, setExpandedEdits] = useState<{[key: number]: boolean}>({});

  const toggleEdit = (idx: number) => {
    setExpandedEdits(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  const edits = Array.isArray(response.value) ? response.value : [];

  if (edits.length === 0) {
    return (
      <div style={{ 
        padding: 24, 
        background: 'var(--panel-bg)', 
        borderRadius: 12,
        textAlign: 'center',
        color: 'var(--muted)'
      }}>
        <span style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>📝</span>
        No code edits were made for this question.
      </div>
    );
  }

  const totalAdded = edits.reduce((sum: number, e: any) => sum + (e.lines_added || 0), 0);
  const totalRemoved = edits.reduce((sum: number, e: any) => sum + (e.lines_removed || 0), 0);

  return (
    <div style={{ 
      background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.05) 0%, rgba(59, 130, 246, 0.05) 100%)',
      borderRadius: 12,
      border: '1px solid var(--success)',
      overflow: 'hidden'
    }}>
      <div style={{ 
        padding: '16px 20px',
        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(59, 130, 246, 0.1) 100%)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 22 }}>💻</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>Code Edits</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {edits.length} file{edits.length !== 1 ? 's' : ''} modified
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ padding: '6px 12px', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', borderRadius: 8, fontSize: 13, fontWeight: 700 }}>
            +{totalAdded} lines
          </span>
          <span style={{ padding: '6px 12px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', borderRadius: 8, fontSize: 13, fontWeight: 700 }}>
            -{totalRemoved} lines
          </span>
        </div>
      </div>

      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {edits.map((edit: any, idx: number) => {
          const artifact = artifacts.find(a => a.id === edit.artifact_id);
          const filename = artifact?.filename || artifact?.title || `Artifact #${edit.artifact_id}`;
          const isExpanded = expandedEdits[idx];

          return (
            <div key={idx} style={{ background: 'var(--bg)', borderRadius: 10, border: '1px solid var(--border)', overflow: 'hidden' }}>
              <button
                onClick={() => toggleEdit(idx)}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  background: isExpanded ? 'linear-gradient(135deg, var(--success) 0%, #059669 100%)' : 'var(--panel-bg)',
                  color: isExpanded ? 'white' : 'var(--text)',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  transition: 'all 0.2s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 16 }}>📄</span>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{filename}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ padding: '3px 8px', background: isExpanded ? 'rgba(255,255,255,0.2)' : 'rgba(34, 197, 94, 0.15)', color: isExpanded ? 'white' : '#22c55e', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    +{edit.lines_added || 0}
                  </span>
                  <span style={{ padding: '3px 8px', background: isExpanded ? 'rgba(255,255,255,0.2)' : 'rgba(239, 68, 68, 0.15)', color: isExpanded ? 'white' : '#ef4444', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    -{edit.lines_removed || 0}
                  </span>
                  <span style={{ fontSize: 14 }}>{isExpanded ? '🔼' : '🔽'}</span>
                </div>
              </button>

              {edit.edit_summary && (
                <div style={{ padding: '8px 16px', background: 'rgba(16, 185, 129, 0.08)', borderBottom: isExpanded ? '1px solid var(--border)' : 'none', fontSize: 12, color: 'var(--muted)' }}>
                  <strong>Summary:</strong> {edit.edit_summary}
                </div>
              )}

              {isExpanded && (
                <div style={{ maxHeight: 500, overflow: 'auto' }}>
                  <CodeDiffViewer
                    originalContent={edit.original_content || ''}
                    editedContent={edit.edited_content || ''}
                    filename={filename}
                    maxHeight={450}
                    viewMode="side-by-side"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function EvaluationResultPage() {
  const router = useRouter();
  const { studyId, evaluationId } = router.query;
  const { addNotification } = useNotification();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<EvaluationResultData | null>(null);
  const [artifactUrls, setArtifactUrls] = useState<{ [id: number]: string }>({});
  const [artifactContents, setArtifactContents] = useState<{ [id: number]: string }>({});
  const [selectedArtifactIndex, setSelectedArtifactIndex] = useState(0);

  const getAuthToken = useCallback(() => {
    try {
      if (typeof window !== 'undefined') {
        return localStorage.getItem('userId') || '';
      }
      return '';
    } catch {
      return '';
    }
  }, []);

  // Fetch a single artifact preview URL - returns the URL or null
  const fetchSingleArtifactUrl = useCallback(async (artifactId: number): Promise<{ id: number; url: string } | null> => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/artifacts/${artifactId}/preview`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        return { id: artifactId, url };
      }
    } catch (e) {
      console.error(`Error fetching artifact ${artifactId} preview:`, e);
    }
    return null;
  }, [getAuthToken]);

  // Fetch all artifact URLs in parallel and set state once
  const fetchAllArtifactUrls = useCallback(async (artifacts: Artifact[]) => {
    // Only fetch for PDF and image files (code files use CodeEditorViewer which fetches its own content)
    const pdfAndImageArtifacts = artifacts.filter(a => {
      const fileType = getFileType(a.filename);
      return fileType === 'pdf' || fileType === 'image';
    });
    
    if (pdfAndImageArtifacts.length === 0) return;

    const results = await Promise.all(
      pdfAndImageArtifacts.map(artifact => fetchSingleArtifactUrl(artifact.id))
    );
    
    // Build the URLs map from all successful results
    const urlsMap: { [id: number]: string } = {};
    results.forEach(result => {
      if (result) {
        urlsMap[result.id] = result.url;
      }
    });
    
    // Set all URLs at once to avoid race conditions
    setArtifactUrls(urlsMap);
  }, [fetchSingleArtifactUrl]);

  // Load artifact content for AnnotationQuestionRenderer (text content for code files, blob URLs for PDFs)
  const loadArtifactContent = useCallback(async (artifact: Artifact) => {
    try {
      const token = getAuthToken();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';

      // For images - just mark as image
      if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt)) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'IMAGE_FILE' }));
        return;
      }

      // For PDF files - load as blob URL
      if (fileExt === 'pdf') {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: token ? { 'X-User-Id': token } : {},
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

      // For text-based files - load as text content
      const textExtensions = ['txt', 'md', 'json', 'xml', 'html', 'css', 'scss', 'js', 'ts', 'tsx', 'jsx', 'py', 'java', 'cpp', 'c', 'h', 'yml', 'yaml', 'rb', 'php', 'go', 'rs', 'swift', 'kt'];
      if (textExtensions.includes(fileExt)) {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: token ? { 'X-User-Id': token } : {},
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
  }, [getAuthToken]);

  // Load all artifact contents for AnnotationQuestionRenderer
  const loadAllArtifactContents = useCallback(async (artifacts: Artifact[]) => {
    await Promise.all(artifacts.map(artifact => loadArtifactContent(artifact)));
  }, [loadArtifactContent]);

  useEffect(() => {
    if (!studyId || !evaluationId) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        const token = getAuthToken();
        console.log('[EvaluationResult] Fetching details:', { studyId, evaluationId, token: token ? 'present' : 'missing' });
        
        const res = await fetch(
          `${API}/api/studies/${studyId}/evaluations/${evaluationId}/details/`,
          {
            headers: token ? { 'X-User-Id': token } : {},
          }
        );

        console.log('[EvaluationResult] Response status:', res.status);

        if (res.ok) {
          const result = await res.json();
          setData(result);
          
          // Fetch preview URLs for all PDF/image artifacts
          if (result.artifacts && result.artifacts.length > 0) {
            fetchAllArtifactUrls(result.artifacts);
            // Also load artifact contents for AnnotationQuestionRenderer
            loadAllArtifactContents(result.artifacts);
          }
        } else {
          const error = await res.json();
          console.error('[EvaluationResult] Error response:', error);
          addNotification(error.detail || 'Failed to load evaluation details', 'error');
        }
      } catch (e) {
        console.error('Error fetching evaluation details:', e);
        addNotification('Error loading evaluation details', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [studyId, evaluationId, addNotification, getAuthToken, fetchAllArtifactUrls, loadAllArtifactContents]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(artifactUrls).forEach((url: string) => {
        if (url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      });
      Object.values(artifactContents).forEach((content: string) => {
        if (content.startsWith('blob:')) {
          URL.revokeObjectURL(content);
        }
      });
    };
  }, [artifactUrls, artifactContents]);

  const formatTime = (seconds?: number) => {
    if (!seconds) return 'N/A';
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  };

  const getScoreColor = (score?: number) => {
    if (!score) return 'var(--muted)';
    if (score >= 8) return 'var(--success)';
    if (score >= 6) return 'var(--warning)';
    return 'var(--danger)';
  };

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg)'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
          <p style={{ color: 'var(--muted)' }}>Loading evaluation details...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg)'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>❌</div>
          <p style={{ color: 'var(--muted)' }}>Failed to load evaluation details</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => {
                router.push('/researcher/evaluation-results');
              }}
              style={{
                padding: '10px 16px',
                background: 'var(--panel-bg)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              ← Back to Study Results
            </button>
          <button
            onClick={() => {
              const sidRaw = Array.isArray(studyId) ? studyId[0] : studyId;
              const sidNum = sidRaw ? Number(sidRaw) : null;

              // If this page was opened from another window, ask opener to open the study (fast, no reload)
              try {
                if (typeof window !== 'undefined' && window.opener && !window.opener.closed) {
                  window.opener.postMessage({ type: 'open-study', studyId: sidNum }, window.location.origin);
                  // close this window if it was opened as a pop-up/tab
                  try { window.close(); } catch (e) {}
                  return;
                }
              } catch (e) {
                // ignore
              }

              // Fallback: check localStorage token placed by opener
              try {
                const stored = typeof window !== 'undefined' ? localStorage.getItem('lastOpenedStudyForEval') : null;
                if (stored) {
                  const obj = JSON.parse(stored);
                  if (obj && obj.id) {
                    // navigate to researcher home with studyId query so the SPA opens the study
                    router.push(`/researcher/home?studyId=${obj.id}`);
                    // clear the stored value to avoid reuse
                    try { localStorage.removeItem('lastOpenedStudyForEval'); } catch (e) {}
                    return;
                  }
                }
              } catch (e) {
                // ignore
              }

              // final fallback: if we have studyId, navigate by query, else router.back()
              if (sidNum) router.push(`/researcher/home?studyId=${sidNum}`);
              else router.back();
            }}
            style={{
              marginTop: 16,
              padding: '10px 20px',
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            ← Go Back
          </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg)',
      padding: '24px'
    }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 24
        }}>
          <div>
            <h1 style={{
              margin: 0,
              fontSize: 28,
              fontWeight: 700,
              color: 'var(--text)'
            }}>
              📊 Evaluation Result
            </h1>
            <p style={{ margin: '8px 0 0', color: 'var(--muted)', fontSize: 14 }}>
              Detailed view of participant work and reviewer assessment
            </p>
          </div>
          <button
            onClick={() => router.push('/researcher/evaluation-results')}
            style={{
              padding: '10px 20px',
              background: 'var(--card-bg)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14
            }}
          >
            ← Back to Study Results
          </button>
        </div>

        {/* Task & Participant Info */}
        <div style={{
          background: 'var(--card-bg)',
          borderRadius: 12,
          padding: 24,
          border: '1px solid var(--border)',
          marginBottom: 24
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            <div>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                📝 Task
              </h3>
              <div style={{
                background: 'rgba(59, 130, 246, 0.05)',
                padding: 16,
                borderRadius: 8,
                border: '1px solid rgba(59, 130, 246, 0.2)'
              }}>
                <div style={{ fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                  {data.task.title}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {data.task.description || 'No description'}
                </div>
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                👤 Participant
              </h3>
              <div style={{
                background: 'rgba(139, 92, 246, 0.05)',
                padding: 16,
                borderRadius: 8,
                border: '1px solid rgba(139, 92, 246, 0.2)'
              }}>
                <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text)' }}>
                  {data.participant.name}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {data.participant.email}
                </div>
                <div style={{
                  marginTop: 12,
                  paddingTop: 12,
                  borderTop: '1px solid var(--border)',
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}>
                  <span style={{ color: 'var(--muted)' }}>⏱️ Time Spent:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text)' }}>
                    {formatTime(data.evaluation.time_spent_seconds)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Artifact Viewer Section */}
        {data.artifacts && data.artifacts.length > 0 && (
          <div style={{
            background: 'var(--card-bg)',
            borderRadius: 12,
            padding: 24,
            border: '1px solid var(--border)',
            marginBottom: 24
          }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>
              📎 Task Artifacts - Participant's Work
            </h2>
            <p style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--muted)' }}>
              View the artifacts the participant worked on. Annotations made by the participant are shown on the documents.
            </p>
            
            {/* Artifact Tabs */}
            {data.artifacts.length > 1 && (
              <div style={{
                display: 'flex',
                gap: 8,
                marginBottom: 16,
                flexWrap: 'wrap'
              }}>
                {data.artifacts.map((artifact, idx) => (
                  <button
                    key={artifact.id}
                    onClick={() => setSelectedArtifactIndex(idx)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: 8,
                      border: selectedArtifactIndex === idx ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: selectedArtifactIndex === idx ? 'rgba(59, 130, 246, 0.1)' : 'var(--panel-bg)',
                      color: selectedArtifactIndex === idx ? 'var(--primary)' : 'var(--text)',
                      cursor: 'pointer',
                      fontWeight: selectedArtifactIndex === idx ? 600 : 400,
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span style={{
                      background: selectedArtifactIndex === idx ? 'var(--primary)' : 'var(--muted)',
                      color: 'white',
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      {idx + 1}
                    </span>
                    {artifact.title || artifact.filename}
                  </button>
                ))}
              </div>
            )}
            
            {/* Selected Artifact Viewer */}
            {(() => {
              const artifact = data.artifacts[selectedArtifactIndex];
              if (!artifact) return null;
              
              const fileType = getFileType(artifact.filename);
              const artifactUrl = artifactUrls[artifact.id];
              
              // Determine badge display
              const getBadgeInfo = () => {
                switch (fileType) {
                  case 'image':
                    return { label: '🖼️ Image (PDF)', bg: 'rgba(139, 92, 246, 0.1)', color: 'rgb(139, 92, 246)' };
                  case 'code':
                    return { label: '💻 Code', bg: 'rgba(16, 185, 129, 0.1)', color: 'rgb(16, 185, 129)' };
                  case 'pdf':
                    return { label: '📄 PDF Document', bg: 'rgba(59, 130, 246, 0.1)', color: 'var(--primary)' };
                  default:
                    return { label: '📁 File', bg: 'rgba(107, 114, 128, 0.1)', color: 'var(--muted)' };
                }
              };
              const badgeInfo = getBadgeInfo();
              
              return (
                <div
                  style={{
                    background: 'var(--panel-bg)',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    overflow: 'hidden'
                  }}
                >
                  {/* Artifact Header */}
                  <div style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border)',
                    background: 'rgba(59, 130, 246, 0.05)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12
                  }}>
                    <div style={{
                      background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                      color: 'white',
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 12,
                      fontWeight: 700
                    }}>
                      {selectedArtifactIndex + 1}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>
                        {artifact.title || artifact.filename}
                      </div>
                      {artifact.description && (
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                          {artifact.description}
                        </div>
                      )}
                    </div>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 600,
                      background: badgeInfo.bg,
                      color: badgeInfo.color
                    }}>
                      {badgeInfo.label}
                    </span>
                  </div>
                  
                  {/* Artifact Viewer - Different viewer based on file type */}
                  <div style={{ minHeight: 600, background: 'var(--bg)' }}>
                    {fileType === 'code' ? (
                      // Code files use CodeEditorViewer
                      <CodeEditorViewer
                        artifactId={artifact.id}
                        initialLanguage={getLanguageFromExtension(artifact.filename)}
                        readOnly={true}
                      />
                    ) : (fileType === 'pdf' || fileType === 'image') ? (
                      // PDF and image files use PdfAnnotationViewer
                      artifactUrl ? (
                        <PdfAnnotationViewer
                          artifactId={artifact.id}
                          fileUrl={artifactUrl}
                          initialPage={1}
                          mode="reviewer"
                          externalAnnotations={data.participant_work.artifact_annotations?.[artifact.id] || []}
                        />
                      ) : (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          height: 400,
                          color: 'var(--muted)'
                        }}>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
                            <p>Loading artifact...</p>
                          </div>
                        </div>
                      )
                    ) : (
                      // Unknown file types
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: 400,
                        color: 'var(--muted)'
                      }}>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: 48, marginBottom: 12 }}>📁</div>
                          <p style={{ margin: 0 }}>Preview not available for this file type</p>
                          <p style={{ margin: '8px 0 0', fontSize: 13 }}>{artifact.filename}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Participant's Work */}
        <div style={{
          background: 'var(--card-bg)',
          borderRadius: 12,
          padding: 24,
          border: '1px solid var(--border)',
          marginBottom: 24
        }}>
          <h2 style={{ margin: '0 0 20px', fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>
            📝 Participant's Responses
          </h2>

          {data.task.rating_criteria && data.task.rating_criteria.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {data.task.rating_criteria.map((q: any, idx: number) => {
                const qId = String(q.id);
                const response = data.participant_work.question_responses[qId];

                return (
                  <div
                    key={q.id}
                    style={{
                      background: 'var(--panel-bg)',
                      padding: 20,
                      borderRadius: 8,
                      border: '1px solid var(--border)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'start', gap: 12, marginBottom: 12 }}>
                      <div style={{
                        background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                        color: 'white',
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 14,
                        fontWeight: 700,
                        flexShrink: 0
                      }}>
                        {idx + 1}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text)', marginBottom: 4 }}>
                          {q.question || q.label || q.text || `Question ${idx + 1}`}
                        </div>
                        {q.description && (
                          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
                            {q.description}
                          </div>
                        )}
                      </div>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 600,
                        background: 'var(--primary-bg)',
                        color: 'var(--primary)'
                      }}>
                        {q.type}
                      </span>
                    </div>

                    {/* Response Content - Type-specific rendering */}
                    <div style={{ marginTop: 12 }}>
                      {!response || response.value === null ? (
                        <div style={{ 
                          padding: 16, 
                          background: 'var(--panel-bg)', 
                          borderRadius: 8,
                          color: 'var(--muted)',
                          fontStyle: 'italic',
                          textAlign: 'center'
                        }}>
                          No response provided
                        </div>
                      ) : q.type === 'annotation_h' ? (
                        <AnnotationQuestionRenderer
                          question={q as AnnotationHQuestion}
                          artifacts={data.artifacts || []}
                          artifactContents={artifactContents}
                          annotations={Array.isArray(response.value) ? response.value as AnnotationEntry[] : []}
                          onAnnotationsChange={() => {}}
                          readOnly={true}
                        />
                      ) : q.type === 'rating' ? (
                        <div style={{ 
                          padding: 16, 
                          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(234, 179, 8, 0.1) 100%)',
                          borderRadius: 12,
                          border: '1px solid rgba(245, 158, 11, 0.2)'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span style={{ fontSize: 28 }}>⭐</span>
                            <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--warning-border)' }}>
                              {response.value}
                            </span>
                            <span style={{ color: 'var(--muted)', fontSize: 14 }}>
                              / {q.scale_max || 5}
                            </span>
                          </div>
                        </div>
                      ) : q.type === 'multiple_choice' ? (
                        <div style={{ padding: 16, background: 'var(--panel-bg)', borderRadius: 12 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 18 }}>☑️</span>
                            <span style={{ fontWeight: 600 }}>
                              {Array.isArray(response.value) ? response.value.join(', ') : response.value}
                            </span>
                          </div>
                        </div>
                      ) : q.type === 'text' ? (
                        <div style={{ 
                          padding: 16, 
                          background: 'var(--panel-bg)',
                          borderRadius: 12,
                          whiteSpace: 'pre-wrap',
                          lineHeight: 1.6
                        }}>
                          {response.value || 'No text provided'}
                        </div>
                      ) : q.type === 'code_edit' ? (
                        <CodeEditDisplay response={response} artifacts={data.artifacts || []} />
                      ) : (
                        <div style={{ padding: 16, background: 'var(--panel-bg)', borderRadius: 12 }}>
                          <pre style={{ margin: 0, fontSize: 12, overflow: 'auto' }}>
                            {JSON.stringify(response.value, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{
              textAlign: 'center',
              padding: 40,
              background: 'var(--panel-bg)',
              borderRadius: 8,
              border: '1px solid var(--border)'
            }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>❓</div>
              <p style={{ margin: 0, color: 'var(--muted)' }}>No questions in this task</p>
            </div>
          )}

          {/* Annotations */}
          {data.participant_work.annotations.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                ✏️ Annotations ({data.participant_work.annotations.length})
              </h3>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 16,
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: 14,
                color: 'var(--text)'
              }}>
                Participant made {data.participant_work.annotations.length} annotation(s) on the artifacts
              </div>
            </div>
          )}
        </div>

        {/* Reviewer's Assessment */}
        {data.review ? (
          <div style={{
            background: 'var(--card-bg)',
            borderRadius: 12,
            padding: 24,
            border: '1px solid var(--border)'
          }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>
              ⭐ Reviewer's Assessment
            </h2>

            <div style={{
              background: 'rgba(245, 158, 11, 0.05)',
              padding: 20,
              borderRadius: 8,
              border: '1px solid rgba(245, 158, 11, 0.2)',
              marginBottom: 20
            }}>
              <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text)' }}>
                {data.review.reviewer_name}
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                {data.review.reviewer_email}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>
                Reviewed on {data.review.reviewed_at ? new Date(data.review.reviewed_at).toLocaleString() : 'N/A'}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 20 }}>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 20,
                borderRadius: 8,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Quality</div>
                <div style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: getScoreColor(data.review.quality_score)
                }}>
                  {data.review.quality_score || '-'}/10
                </div>
              </div>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 20,
                borderRadius: 8,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Consistency</div>
                <div style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: getScoreColor(data.review.consistency_score)
                }}>
                  {data.review.consistency_score || '-'}/10
                </div>
              </div>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 20,
                borderRadius: 8,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Completeness</div>
                <div style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: getScoreColor(data.review.completeness_score)
                }}>
                  {data.review.completeness_score || '-'}/10
                </div>
              </div>
            </div>

            {data.review.review_notes && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 8 }}>
                  REVIEWER NOTES:
                </div>
                <div style={{
                  background: 'var(--panel-bg)',
                  padding: 16,
                  borderRadius: 8,
                  fontSize: 14,
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  whiteSpace: 'pre-wrap'
                }}>
                  {data.review.review_notes}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{
            background: 'var(--card-bg)',
            borderRadius: 12,
            padding: 40,
            border: '1px solid var(--border)',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
            <h3 style={{ margin: '0 0 8px', fontSize: 18, color: 'var(--text)' }}>No Review Yet</h3>
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              This evaluation hasn't been reviewed yet
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
