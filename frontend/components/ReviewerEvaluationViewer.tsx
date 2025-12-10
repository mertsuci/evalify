import React, { useState, useEffect, useRef } from 'react';
import { useNotification } from '../contexts/NotificationContext';
import PdfAnnotationViewer from './PdfAnnotationViewer';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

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

interface Annotation {
  id: number;
  artifact_id: number;
  annotation_text: string;
  highlighted_text?: string;
  start_position?: number;
  end_position?: number;
  line_number?: number;
  annotation_type?: string;
  created_at?: string;
}

interface Rating {
  id: number;
  artifact_id: number;
  criterion_id?: number;
  criterion_name?: string;
  criterion_description?: string;
  rating_value?: number;
  rating_text?: string;
}

interface Comment {
  id: number;
  comment_text: string;
  comment_type?: string;
  created_at?: string;
}

interface CodeEdit {
  id: number;
  artifact_id: number;
  artifact_title?: string;
  artifact_filename?: string;
  original_content: string;
  edited_content: string;
  edit_summary?: string;
  lines_added: number;
  lines_removed: number;
  participant_name?: string;
  created_at?: string;
  updated_at?: string;
}

// PDF/artifact annotations (drawings, highlights, shapes) made by participant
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

interface EvaluationDetails {
  evaluation: {
    id: number;
    task_id: number;
    study_id: number;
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
    rating_criteria?: any[]; // Template Lab questions
  };
  study: {
    title: string;
    description: string;
  };
  artifacts: Artifact[];
  participant_work: {
    annotations: Annotation[];
    artifact_annotations?: ArtifactAnnotation[]; // PDF/artifact annotations (drawings, highlights, shapes)
    ratings: Rating[];
    comments: Comment[];
    question_responses?: {[key: string]: {type: string, value: any, created_at?: string}}; // Template Lab responses
  };
  my_review?: {
    id: number;
    status: string;
    quality_score?: number;
    consistency_score?: number;
    completeness_score?: number;
    review_notes?: string;
    reviewed_at?: string;
  };
}

interface Props {
  evaluationId: number;
  onClose: () => void;
  onReviewSubmitted?: () => void;
}

export default function ReviewerEvaluationViewer({ evaluationId, onClose, onReviewSubmitted }: Props) {
  const { addNotification } = useNotification();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [details, setDetails] = useState<EvaluationDetails | null>(null);
  const [artifactContents, setArtifactContents] = useState<{[key: number]: string}>({});
  const [selectedArtifactId, setSelectedArtifactId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'artifacts' | 'annotations' | 'ratings' | 'comments' | 'code-edits' | 'questions' | 'review'>('artifacts');
  
  // Code edits state
  const [codeEdits, setCodeEdits] = useState<CodeEdit[]>([]);
  const [selectedCodeEdit, setSelectedCodeEdit] = useState<CodeEdit | null>(null);
  const [showDiffView, setShowDiffView] = useState(false);
  
  // Review form state
  const [reviewId, setReviewId] = useState<number | null>(null);
  const [qualityScore, setQualityScore] = useState<number>(5);
  const [consistencyScore, setConsistencyScore] = useState<number>(5);
  const [completenessScore, setCompletenessScore] = useState<number>(5);
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [isReviewCompleted, setIsReviewCompleted] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  const scrollRefs = useRef<(HTMLDivElement | null)[]>([]);

  const getUserId = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  };

  // Fetch evaluation details
  useEffect(() => {
    const fetchDetails = async () => {
      setLoading(true);
      try {
        const userId = getUserId();
        const res = await fetch(`${API}/api/reviewer/evaluations/${evaluationId}/details/`, {
          headers: userId ? { 'X-User-Id': userId } : {},
        });
        
        if (res.ok) {
          const data: EvaluationDetails = await res.json();
          setDetails(data);
          
          if (data.artifacts.length > 0) {
            setSelectedArtifactId(data.artifacts[0].id);
          }
          
          // If review exists, populate form
          if (data.my_review) {
            setReviewId(data.my_review.id);
            setQualityScore(data.my_review.quality_score !== null && data.my_review.quality_score !== undefined ? data.my_review.quality_score : 5);
            setConsistencyScore(data.my_review.consistency_score !== null && data.my_review.consistency_score !== undefined ? data.my_review.consistency_score : 5);
            setCompletenessScore(data.my_review.completeness_score !== null && data.my_review.completeness_score !== undefined ? data.my_review.completeness_score : 5);
            setReviewNotes(data.my_review.review_notes || '');
            setIsReviewCompleted(data.my_review.status === 'approved');
          }
        } else {
          const errorData = await res.json().catch(() => ({}));
          addNotification(errorData.detail || 'Failed to load evaluation details', 'error');
        }
      } catch (e) {
        console.error('Error fetching evaluation details:', e);
        addNotification('Error loading evaluation details', 'error');
      } finally {
        setLoading(false);
      }
    };
    
    fetchDetails();
  }, [evaluationId]);

  // Fetch code edits
  useEffect(() => {
    const fetchCodeEdits = async () => {
      try {
        const userId = getUserId();
        const res = await fetch(`${API}/api/reviewer/evaluations/${evaluationId}/code-edits/`, {
          headers: userId ? { 'X-User-Id': userId } : {},
        });
        
        if (res.ok) {
          const data = await res.json();
          setCodeEdits(data);
        }
      } catch (e) {
        console.error('Error fetching code edits:', e);
      }
    };
    
    fetchCodeEdits();
  }, [evaluationId]);

  // Load artifact content
  const loadArtifactContent = async (artifact: Artifact) => {
    if (artifactContents[artifact.id] !== undefined) return;

    try {
      const userId = getUserId();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';

      // For images
      if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt)) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'IMAGE_FILE' }));
        return;
      }

      // For PDF files
      if (fileExt === 'pdf') {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: userId ? { 'X-User-Id': userId } : {},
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
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: userId ? { 'X-User-Id': userId } : {},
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

  // Load content for all artifacts when details are fetched
  useEffect(() => {
    if (details?.artifacts) {
      details.artifacts.forEach(artifact => loadArtifactContent(artifact));
    }
  }, [details?.artifacts]);

  // Start review
  const startReview = async () => {
    try {
      const userId = getUserId();
      const res = await fetch(`${API}/api/reviewer/evaluations/${evaluationId}/start-review/`, {
        method: 'POST',
        headers: userId ? { 'X-User-Id': userId } : {},
      });
      
      if (res.ok) {
        const data = await res.json();
        setReviewId(data.review_id);
        addNotification('Review started', 'success');
      } else {
        const errorData = await res.json().catch(() => ({}));
        addNotification(errorData.detail || 'Failed to start review', 'error');
      }
    } catch (e) {
      console.error('Error starting review:', e);
      addNotification('Error starting review', 'error');
    }
  };

  // Submit review
  const submitReview = async () => {
    if (!reviewId) {
      addNotification('Please start the review first', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const userId = getUserId();
      const res = await fetch(`${API}/api/reviewer/reviews/${reviewId}/submit/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(userId ? { 'X-User-Id': userId } : {}),
        },
        body: JSON.stringify({
          quality_score: qualityScore,
          consistency_score: consistencyScore,
          completeness_score: completenessScore,
          review_notes: reviewNotes,
          is_update: isEditMode
        })
      });
      
      if (res.ok) {
        setIsReviewCompleted(true);
        setIsEditMode(false);
        addNotification(isEditMode ? 'Review updated successfully!' : 'Review submitted successfully!', 'success');
        if (onReviewSubmitted) {
          onReviewSubmitted();
        }
      } else {
        const errorData = await res.json().catch(() => ({}));
        addNotification(errorData.detail || 'Failed to submit review', 'error');
      }
    } catch (e) {
      console.error('Error submitting review:', e);
      addNotification('Error submitting review', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Get annotations for specific artifact
  const getAnnotationsForArtifact = (artifactId: number) => {
    return details?.participant_work.annotations.filter(a => a.artifact_id === artifactId) || [];
  };

  // Get PDF/artifact annotations (drawings, highlights, shapes) for specific artifact
  const getArtifactAnnotationsForArtifact = (artifactId: number) => {
    return details?.participant_work.artifact_annotations?.filter(a => a.artifact_id === artifactId) || [];
  };

  // Get ratings for specific artifact
  const getRatingsForArtifact = (artifactId: number) => {
    return details?.participant_work.ratings.filter(r => r.artifact_id === artifactId) || [];
  };

  const formatTime = (seconds?: number) => {
    if (!seconds) return '-';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const renderArtifactContent = (artifact: Artifact) => {
    const content = artifactContents[artifact.id];
    const filename = artifact.filename || artifact.title || '';
    const fileExt = filename.split('.').pop()?.toLowerCase() || '';
    const annotations = getAnnotationsForArtifact(artifact.id);

    if (content === undefined) {
      return <div style={{ padding: 20, textAlign: 'center', color: 'var(--muted)' }}>Loading...</div>;
    }

    if (content === 'ERROR_LOADING_CONTENT') {
      return <div style={{ padding: 20, textAlign: 'center', color: '#ef4444' }}>Failed to load content</div>;
    }

    if (content === 'UNSUPPORTED_FILE_TYPE') {
      return <div style={{ padding: 20, textAlign: 'center', color: 'var(--muted)' }}>Unsupported file type</div>;
    }

    if (content === 'IMAGE_FILE') {
      const userId = getUserId();
      return (
        <div style={{ position: 'relative' }}>
          <img
            src={`${API}/api/artifacts/${artifact.id}/preview`}
            alt={artifact.title}
            style={{ maxWidth: '100%', maxHeight: '500px', objectFit: 'contain' }}
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/placeholder-image.png';
            }}
          />
          {annotations.length > 0 && (
            <div style={{ 
              position: 'absolute', 
              top: 8, 
              right: 8, 
              background: '#f59e0b', 
              color: 'white', 
              padding: '4px 8px', 
              borderRadius: 12,
              fontSize: 12,
              fontWeight: 600
            }}>
              {annotations.length} annotation{annotations.length !== 1 ? 's' : ''}
            </div>
          )}
        </div>
      );
    }

    if (fileExt === 'pdf') {
      // Get participant's PDF annotations for this artifact
      const artifactAnnotations = getArtifactAnnotationsForArtifact(artifact.id);
      
      return (
        <div style={{ width: '100%', minHeight: 500 }}>
          <PdfAnnotationViewer 
            artifactId={artifact.id} 
            fileUrl={content} 
            initialPage={1}
            readOnly={true}
            externalAnnotations={artifactAnnotations}
          />
          {artifactAnnotations.length > 0 && (
            <div style={{ 
              marginTop: 8,
              padding: '8px 12px',
              background: 'rgba(245, 158, 11, 0.1)',
              borderRadius: 8,
              fontSize: 13,
              color: '#f59e0b'
            }}>
              💬 Showing {artifactAnnotations.length} participant annotation{artifactAnnotations.length !== 1 ? 's' : ''} on this PDF
            </div>
          )}
        </div>
      );
    }

    // Text content with line numbers
    const lines = content.split('\n');
    return (
      <div style={{ 
        fontFamily: 'monospace', 
        fontSize: 13, 
        background: '#1e1e1e', 
        color: '#d4d4d4',
        borderRadius: 8,
        overflow: 'auto',
        maxHeight: 500
      }}>
        {lines.map((line, idx) => {
          const lineNumber = idx + 1;
          const lineAnnotations = annotations.filter(a => a.line_number === lineNumber);
          
          return (
            <div 
              key={idx} 
              style={{ 
                display: 'flex',
                background: lineAnnotations.length > 0 ? 'rgba(245, 158, 11, 0.15)' : undefined,
                borderLeft: lineAnnotations.length > 0 ? '3px solid #f59e0b' : '3px solid transparent'
              }}
            >
              <span style={{ 
                width: 50, 
                padding: '2px 8px', 
                textAlign: 'right', 
                color: '#858585',
                borderRight: '1px solid #404040',
                userSelect: 'none',
                flexShrink: 0
              }}>
                {lineNumber}
              </span>
              <pre style={{ 
                margin: 0, 
                padding: '2px 12px', 
                flex: 1,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word'
              }}>
                {line || ' '}
              </pre>
              {lineAnnotations.length > 0 && (
                <span style={{ 
                  padding: '2px 8px', 
                  color: '#f59e0b',
                  fontSize: 11
                }}>
                  💬 {lineAnnotations.length}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) {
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
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
          <div>Loading evaluation details...</div>
        </div>
      </div>
    );
  }

  if (!details) {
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
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>❌</div>
          <div>Failed to load evaluation details</div>
          <button 
            onClick={onClose}
            style={{ 
              marginTop: 16, 
              padding: '10px 20px', 
              background: 'var(--bg)', 
              border: '1px solid var(--border)', 
              borderRadius: 8, 
              cursor: 'pointer' 
            }}
          >
            Close
          </button>
        </div>
      </div>
    );
  }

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
        padding: '16px 24px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'var(--bg)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 24 }}>📋</span>
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>Review: {details.task.title}</h2>
              <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                {details.study.title} • Completed in {formatTime(details.evaluation.time_spent_seconds)}
              </p>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {isReviewCompleted && (
            <span style={{ 
              background: '#3b82f6', 
              color: 'white', 
              padding: '6px 12px', 
              borderRadius: 20,
              fontSize: 13,
              fontWeight: 600
            }}>
              ✓ Review Submitted
            </span>
          )}
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px',
              background: 'var(--panel-bg)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 500
            }}
          >
            ✕ Close
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{
        display: 'flex',
        borderBottom: '1px solid var(--border)',
        background: 'var(--bg)',
        padding: '0 24px',
        flexWrap: 'wrap'
      }}>
        {[
          { id: 'artifacts', label: '📁 Artifacts', count: details.artifacts.length },
          { id: 'annotations', label: '💬 Annotations', count: details.participant_work.annotations.length },
          { id: 'ratings', label: '⭐ Ratings', count: details.participant_work.ratings.length },
          { id: 'comments', label: '📝 Comments', count: details.participant_work.comments.length },
          { id: 'code-edits', label: '✏️ Code Edits', count: codeEdits.length },
          { id: 'questions', label: '❓ Questions', count: details.task.rating_criteria?.length || 0 },
          { id: 'review', label: '✍️ Your Review' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            style={{
              padding: '12px 20px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === tab.id ? '3px solid #f59e0b' : '3px solid transparent',
              cursor: 'pointer',
              fontWeight: activeTab === tab.id ? 600 : 400,
              color: activeTab === tab.id ? '#f59e0b' : 'var(--text)',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span style={{
                background: activeTab === tab.id ? '#f59e0b' : 'var(--border)',
                color: activeTab === tab.id ? 'white' : 'var(--text)',
                padding: '2px 8px',
                borderRadius: 10,
                fontSize: 11,
                fontWeight: 600
              }}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
        {/* Artifacts Tab */}
        {activeTab === 'artifacts' && (
          <div style={{ display: 'grid', gridTemplateColumns: '250px 1fr', gap: 24, height: '100%' }}>
            {/* Artifact list */}
            <div style={{ 
              background: 'var(--bg)', 
              borderRadius: 12, 
              padding: 16,
              border: '1px solid var(--border)'
            }}>
              <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 600 }}>Artifacts ({details.artifacts.length})</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {details.artifacts.map(artifact => (
                  <button
                    key={artifact.id}
                    onClick={() => setSelectedArtifactId(artifact.id)}
                    style={{
                      padding: 12,
                      background: selectedArtifactId === artifact.id ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' : 'var(--panel-bg)',
                      color: selectedArtifactId === artifact.id ? 'white' : 'var(--text)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ fontWeight: 500, fontSize: 13 }}>{artifact.title}</div>
                    <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>
                      {artifact.filename} • {getAnnotationsForArtifact(artifact.id).length} annotations
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Artifact viewer */}
            <div style={{ 
              background: 'var(--bg)', 
              borderRadius: 12, 
              overflow: 'hidden',
              border: '1px solid var(--border)'
            }}>
              {selectedArtifactId && details.artifacts.find(a => a.id === selectedArtifactId) && (
                <>
                  <div style={{ 
                    padding: 16, 
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16 }}>
                        {details.artifacts.find(a => a.id === selectedArtifactId)?.title}
                      </h3>
                      <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 12 }}>
                        {details.artifacts.find(a => a.id === selectedArtifactId)?.description}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <span style={{ 
                        background: 'var(--panel-bg)', 
                        padding: '4px 10px', 
                        borderRadius: 6,
                        fontSize: 12
                      }}>
                        💬 {getAnnotationsForArtifact(selectedArtifactId).length} annotations
                      </span>
                      <span style={{ 
                        background: 'var(--panel-bg)', 
                        padding: '4px 10px', 
                        borderRadius: 6,
                        fontSize: 12
                      }}>
                        ⭐ {getRatingsForArtifact(selectedArtifactId).length} ratings
                      </span>
                    </div>
                  </div>
                  <div style={{ padding: 16, overflow: 'auto', maxHeight: 'calc(100vh - 350px)' }}>
                    {renderArtifactContent(details.artifacts.find(a => a.id === selectedArtifactId)!)}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Annotations Tab */}
        {activeTab === 'annotations' && (
          <div style={{ maxWidth: 900, margin: '0 auto' }}>
            <h3 style={{ marginBottom: 20 }}>Participant Annotations ({details.participant_work.annotations.length})</h3>
            {details.participant_work.annotations.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                <span style={{ fontSize: 48 }}>💬</span>
                <p>No annotations made by participant</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {details.participant_work.annotations.map(annotation => {
                  const artifact = details.artifacts.find(a => a.id === annotation.artifact_id);
                  return (
                    <div 
                      key={annotation.id}
                      style={{
                        background: 'var(--bg)',
                        padding: 20,
                        borderRadius: 12,
                        border: '1px solid var(--border)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                        <span style={{ 
                          background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                          color: 'white',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: 12,
                          fontWeight: 500
                        }}>
                          {artifact?.title || `Artifact #${annotation.artifact_id}`}
                        </span>
                        {annotation.line_number && (
                          <span style={{ color: 'var(--muted)', fontSize: 12 }}>
                            Line {annotation.line_number}
                          </span>
                        )}
                      </div>
                      {annotation.highlighted_text && (
                        <div style={{ 
                          background: 'rgba(245, 158, 11, 0.1)',
                          borderLeft: '3px solid #f59e0b',
                          padding: 12,
                          marginBottom: 12,
                          fontFamily: 'monospace',
                          fontSize: 13,
                          borderRadius: '0 8px 8px 0'
                        }}>
                          {annotation.highlighted_text}
                        </div>
                      )}
                      <p style={{ margin: 0, lineHeight: 1.6 }}>{annotation.annotation_text}</p>
                      {annotation.created_at && (
                        <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                          Created: {new Date(annotation.created_at).toLocaleString()}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Ratings Tab */}
        {activeTab === 'ratings' && (
          <div style={{ maxWidth: 900, margin: '0 auto' }}>
            <h3 style={{ marginBottom: 20 }}>Participant Ratings ({details.participant_work.ratings.length})</h3>
            {details.participant_work.ratings.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                <span style={{ fontSize: 48 }}>⭐</span>
                <p>No ratings given by participant</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                {details.participant_work.ratings.map(rating => {
                  const artifact = details.artifacts.find(a => a.id === rating.artifact_id);
                  return (
                    <div 
                      key={rating.id}
                      style={{
                        background: 'var(--bg)',
                        padding: 20,
                        borderRadius: 12,
                        border: '1px solid var(--border)'
                      }}
                    >
                      <div style={{ marginBottom: 12 }}>
                        <span style={{ 
                          background: 'var(--panel-bg)',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: 12
                        }}>
                          {artifact?.title || `Artifact #${rating.artifact_id}`}
                        </span>
                      </div>
                      {rating.criterion_name && (
                        <div style={{ marginBottom: 8 }}>
                          <strong>{rating.criterion_name}</strong>
                          {rating.criterion_description && (
                            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                              {rating.criterion_description}
                            </p>
                          )}
                        </div>
                      )}
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: 8,
                        marginTop: 12 
                      }}>
                        <span style={{ fontSize: 24 }}>⭐</span>
                        <span style={{ fontSize: 28, fontWeight: 700, color: '#f59e0b' }}>
                          {rating.rating_value !== undefined ? rating.rating_value : '-'}
                        </span>
                        <span style={{ color: 'var(--muted)' }}>/10</span>
                      </div>
                      {rating.rating_text && (
                        <p style={{ margin: '12px 0 0', fontSize: 14, color: 'var(--muted)' }}>
                          {rating.rating_text}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Comments Tab */}
        {activeTab === 'comments' && (
          <div style={{ maxWidth: 900, margin: '0 auto' }}>
            <h3 style={{ marginBottom: 20 }}>Participant Comments ({details.participant_work.comments.length})</h3>
            {details.participant_work.comments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                <span style={{ fontSize: 48 }}>📝</span>
                <p>No additional comments from participant</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {details.participant_work.comments.map(comment => (
                  <div 
                    key={comment.id}
                    style={{
                      background: 'var(--bg)',
                      padding: 20,
                      borderRadius: 12,
                      border: '1px solid var(--border)'
                    }}
                  >
                    {comment.comment_type && (
                      <span style={{ 
                        background: 'var(--panel-bg)',
                        padding: '4px 10px',
                        borderRadius: 6,
                        fontSize: 12,
                        marginBottom: 12,
                        display: 'inline-block'
                      }}>
                        {comment.comment_type}
                      </span>
                    )}
                    <p style={{ margin: 0, lineHeight: 1.6 }}>{comment.comment_text}</p>
                    {comment.created_at && (
                      <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                        {new Date(comment.created_at).toLocaleString()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Code Edits Tab */}
        {activeTab === 'code-edits' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {codeEdits.length === 0 ? (
              <div style={{
                background: 'var(--bg)',
                padding: 40,
                borderRadius: 12,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <span style={{ fontSize: 48, marginBottom: 16, display: 'block' }}>✏️</span>
                <h3 style={{ margin: '0 0 8px' }}>No Code Edits</h3>
                <p style={{ color: 'var(--muted)', margin: 0 }}>
                  The participant didn't make any code edits during this evaluation.
                </p>
              </div>
            ) : (
              <>
                {/* Code Edits Summary */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 16
                }}>
                  <div style={{
                    background: 'var(--bg)',
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    textAlign: 'center'
                  }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#3b82f6' }}>
                      {codeEdits.reduce((sum, e) => sum + e.lines_added, 0)}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>Lines Added</div>
                  </div>
                  <div style={{
                    background: 'var(--bg)',
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    textAlign: 'center'
                  }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#ef4444' }}>
                      {codeEdits.reduce((sum, e) => sum + e.lines_removed, 0)}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>Lines Removed</div>
                  </div>
                  <div style={{
                    background: 'var(--bg)',
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    textAlign: 'center'
                  }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)' }}>
                      {codeEdits.length}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>Files Edited</div>
                  </div>
                </div>

                {/* Code Edits List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {codeEdits.map(edit => (
                    <div
                      key={edit.id}
                      style={{
                        background: 'var(--bg)',
                        padding: 20,
                        borderRadius: 12,
                        border: selectedCodeEdit?.id === edit.id ? '2px solid var(--accent)' : '1px solid var(--border)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                        <div>
                          <h4 style={{ margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
                            📄 {edit.artifact_filename || edit.artifact_title || `Artifact #${edit.artifact_id}`}
                          </h4>
                          {edit.participant_name && (
                            <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                              Edited by: {edit.participant_name}
                            </p>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <span style={{
                            padding: '4px 10px',
                            background: 'rgba(59, 130, 246, 0.1)',
                            color: '#3b82f6',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600
                          }}>
                            +{edit.lines_added}
                          </span>
                          <span style={{
                            padding: '4px 10px',
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#ef4444',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600
                          }}>
                            -{edit.lines_removed}
                          </span>
                        </div>
                      </div>

                      {/* Toggle Diff View */}
                      <button
                        onClick={() => {
                          if (selectedCodeEdit?.id === edit.id) {
                            setSelectedCodeEdit(null);
                          } else {
                            setSelectedCodeEdit(edit);
                          }
                        }}
                        style={{
                          width: '100%',
                          padding: '10px 16px',
                          background: selectedCodeEdit?.id === edit.id ? 'var(--accent)' : 'var(--panel-bg)',
                          color: selectedCodeEdit?.id === edit.id ? 'white' : 'var(--text)',
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          cursor: 'pointer',
                          fontWeight: 500,
                          marginBottom: selectedCodeEdit?.id === edit.id ? 16 : 0
                        }}
                      >
                        {selectedCodeEdit?.id === edit.id ? '🔼 Hide Diff View' : '🔽 Show Diff View'}
                      </button>

                      {/* Diff View */}
                      {selectedCodeEdit?.id === edit.id && (
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: 16,
                          marginTop: 12
                        }}>
                          {/* Original */}
                          <div style={{
                            background: '#1e1e1e',
                            borderRadius: 8,
                            overflow: 'hidden'
                          }}>
                            <div style={{
                              padding: '8px 12px',
                              background: 'rgba(239, 68, 68, 0.1)',
                              borderBottom: '1px solid rgba(255,255,255,0.1)',
                              fontSize: 12,
                              fontWeight: 600,
                              color: '#ef4444'
                            }}>
                              📝 Original Code
                            </div>
                            <pre style={{
                              margin: 0,
                              padding: 12,
                              fontSize: 12,
                              fontFamily: 'Monaco, Menlo, "Courier New", monospace',
                              color: '#d4d4d4',
                              overflow: 'auto',
                              maxHeight: 400,
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word'
                            }}>
                              {edit.original_content}
                            </pre>
                          </div>

                          {/* Edited */}
                          <div style={{
                            background: '#1e1e1e',
                            borderRadius: 8,
                            overflow: 'hidden'
                          }}>
                            <div style={{
                              padding: '8px 12px',
                              background: 'rgba(59, 130, 246, 0.1)',
                              borderBottom: '1px solid rgba(255,255,255,0.1)',
                              fontSize: 12,
                              fontWeight: 600,
                              color: '#3b82f6'
                            }}>
                              ✏️ Edited Code
                            </div>
                            <pre style={{
                              margin: 0,
                              padding: 12,
                              fontSize: 12,
                              fontFamily: 'Monaco, Menlo, "Courier New", monospace',
                              color: '#d4d4d4',
                              overflow: 'auto',
                              maxHeight: 400,
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word'
                            }}>
                              {edit.edited_content}
                            </pre>
                          </div>
                        </div>
                      )}

                      {edit.updated_at && (
                        <p style={{ margin: '12px 0 0', fontSize: 11, color: 'var(--muted)' }}>
                          Last updated: {new Date(edit.updated_at).toLocaleString()}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Questions Tab - Template Lab Questions and Answers */}
        {activeTab === 'questions' && (
          <div style={{ maxWidth: 900, margin: '0 auto' }}>
            <h3 style={{ marginBottom: 20 }}>Template Lab Questions & Participant Responses</h3>
            
            {!details.task.rating_criteria || details.task.rating_criteria.length === 0 ? (
              <div style={{
                background: 'var(--bg)',
                padding: 40,
                borderRadius: 12,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <span style={{ fontSize: 48, marginBottom: 16, display: 'block' }}>❓</span>
                <h3 style={{ margin: '0 0 8px' }}>No Questions</h3>
                <p style={{ color: 'var(--muted)', margin: 0 }}>
                  This task doesn't have any Template Lab questions.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {details.task.rating_criteria.map((question: any, index: number) => {
                  const response = details.participant_work.question_responses?.[question.id];
                  
                  return (
                    <div 
                      key={question.id}
                      style={{
                        background: 'var(--bg)',
                        padding: 24,
                        borderRadius: 12,
                        border: '1px solid var(--border)'
                      }}
                    >
                      {/* Question Header */}
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                          <span style={{
                            background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                            color: 'white',
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 13,
                            fontWeight: 700
                          }}>
                            {index + 1}
                          </span>
                          <h4 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
                            {question.label || question.text || `Question ${index + 1}`}
                          </h4>
                          <span style={{
                            marginLeft: 'auto',
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 500,
                            background: question.type === 'rating' ? 'rgba(59, 130, 246, 0.1)' :
                                       question.type === 'multiple_choice' ? 'rgba(245, 158, 11, 0.1)' :
                                       question.type === 'text' ? 'rgba(16, 185, 129, 0.1)' :
                                       'rgba(139, 92, 246, 0.1)',
                            color: question.type === 'rating' ? '#3b82f6' :
                                  question.type === 'multiple_choice' ? '#f59e0b' :
                                  question.type === 'text' ? '#10b981' :
                                  '#8b5cf6'
                          }}>
                            {question.type === 'rating' ? '📊 Rating' :
                             question.type === 'multiple_choice' ? '☑️ Multiple Choice' :
                             question.type === 'text' ? '📝 Text' :
                             question.type === 'annotation' ? '💬 Annotation' :
                             question.type}
                          </span>
                        </div>
                        {question.description && (
                          <p style={{ margin: '4px 0 0 40px', fontSize: 13, color: 'var(--muted)' }}>
                            {question.description}
                          </p>
                        )}
                      </div>

                      {/* Participant Response */}
                      <div style={{
                        background: 'var(--panel-bg)',
                        padding: 16,
                        borderRadius: 8,
                        marginTop: 12
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>
                            PARTICIPANT ANSWER:
                          </span>
                          {response && (
                            <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {response.created_at && `• ${new Date(response.created_at).toLocaleString()}`}
                            </span>
                          )}
                        </div>
                        
                        {!response ? (
                          <p style={{ 
                            margin: 0, 
                            fontSize: 14, 
                            color: 'var(--muted)', 
                            fontStyle: 'italic' 
                          }}>
                            No response provided
                          </p>
                        ) : (
                          <>
                            {/* Rating Response */}
                            {question.type === 'rating' && (
                              <div>
                                <div style={{ 
                                  display: 'flex', 
                                  alignItems: 'center', 
                                  gap: 12 
                                }}>
                                  <div style={{
                                    flex: 1,
                                    height: 8,
                                    background: 'var(--border)',
                                    borderRadius: 4,
                                    position: 'relative' as const,
                                    overflow: 'hidden'
                                  }}>
                                    <div style={{
                                      position: 'absolute' as const,
                                      left: 0,
                                      top: 0,
                                      height: '100%',
                                      width: `${((response.value as number) / (question.max || 10)) * 100}%`,
                                      background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                                      borderRadius: 4
                                    }} />
                                  </div>
                                  <span style={{
                                    fontSize: 20,
                                    fontWeight: 700,
                                    color: '#3b82f6',
                                    minWidth: 50,
                                    textAlign: 'center'
                                  }}>
                                    {response.value} / {question.max || 10}
                                  </span>
                                </div>
                                {question.min_label && question.max_label && (
                                  <div style={{ 
                                    display: 'flex', 
                                    justifyContent: 'space-between', 
                                    fontSize: 11, 
                                    color: 'var(--muted)', 
                                    marginTop: 6 
                                  }}>
                                    <span>{question.min_label}</span>
                                    <span>{question.max_label}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Multiple Choice Response */}
                            {question.type === 'multiple_choice' && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {question.options?.map((option: string, i: number) => {
                                  const isSelected = question.allow_multiple 
                                    ? Array.isArray(response.value) && response.value.includes(option)
                                    : response.value === option;
                                  
                                  return (
                                    <div
                                      key={i}
                                      style={{
                                        padding: 12,
                                        borderRadius: 8,
                                        border: isSelected 
                                          ? '2px solid #f59e0b' 
                                          : '1px solid var(--border)',
                                        background: isSelected 
                                          ? 'rgba(245, 158, 11, 0.1)' 
                                          : 'var(--bg)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10
                                      }}
                                    >
                                      <span style={{ fontSize: 16 }}>
                                        {isSelected ? '✅' : '⬜'}
                                      </span>
                                      <span style={{ 
                                        fontSize: 14,
                                        fontWeight: isSelected ? 600 : 400,
                                        color: isSelected ? '#f59e0b' : 'var(--text)'
                                      }}>
                                        {option}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Text Response */}
                            {question.type === 'text' && (
                              <div style={{
                                background: 'var(--bg)',
                                padding: 12,
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                                whiteSpace: 'pre-wrap',
                                fontSize: 14,
                                lineHeight: 1.6
                              }}>
                                {response.value || <span style={{ color: 'var(--muted)', fontStyle: 'italic' }}>No text provided</span>}
                              </div>
                            )}

                            {/* Annotation Response */}
                            {question.type === 'annotation' && (
                              <div style={{
                                background: 'var(--bg)',
                                padding: 12,
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                                whiteSpace: 'pre-wrap',
                                fontSize: 14,
                                lineHeight: 1.6
                              }}>
                                {response.value || <span style={{ color: 'var(--muted)', fontStyle: 'italic' }}>No annotation provided</span>}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Review Tab */}
        {activeTab === 'review' && (
          <div style={{ maxWidth: 700, margin: '0 auto' }}>
            <div style={{
              background: 'var(--bg)',
              padding: 24,
              borderRadius: 12,
              border: '1px solid var(--border)'
            }}>
              <h3 style={{ margin: '0 0 8px' }}>Your Review</h3>
              <p style={{ color: 'var(--muted)', margin: '0 0 24px', fontSize: 14 }}>
                Evaluate the quality of this participant's work. Rate each aspect from 0 (poor) to 10 (excellent).
              </p>

              {!reviewId && !isReviewCompleted && (
                <div style={{ textAlign: 'center', padding: 20 }}>
                  <p style={{ marginBottom: 16 }}>Click below to start your review</p>
                  <button
                    onClick={startReview}
                    style={{
                      padding: '12px 32px',
                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                      color: 'white',
                      border: 'none',
                      borderRadius: 8,
                      cursor: 'pointer',
                      fontWeight: 600,
                      fontSize: 16
                    }}
                  >
                    ▶ Start Review
                  </button>
                </div>
              )}

              {(reviewId || isReviewCompleted) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                  {/* Edit Mode Toggle for completed reviews */}
                  {isReviewCompleted && !isEditMode && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => setIsEditMode(true)}
                        style={{
                          padding: '8px 16px',
                          background: 'var(--bg)',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          cursor: 'pointer',
                          fontSize: 13,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        ✏️ Edit Review
                      </button>
                    </div>
                  )}

                  {/* Quality Score */}
                  <div>
                    <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
                      Quality Score
                      <span style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: 8 }}>
                        How well did the participant complete the task?
                      </span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.5"
                        value={qualityScore}
                        onChange={(e) => setQualityScore(parseFloat(e.target.value))}
                        disabled={isReviewCompleted && !isEditMode}
                        style={{ flex: 1, cursor: (isReviewCompleted && !isEditMode) ? 'not-allowed' : 'pointer' }}
                      />
                      <span style={{ 
                        minWidth: 50, 
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: 20,
                        color: qualityScore >= 7 ? '#3b82f6' : qualityScore >= 4 ? '#f59e0b' : '#ef4444'
                      }}>
                        {qualityScore}
                      </span>
                    </div>
                  </div>

                  {/* Consistency Score */}
                  <div>
                    <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
                      Consistency Score
                      <span style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: 8 }}>
                        Were the annotations/ratings consistent and logical?
                      </span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.5"
                        value={consistencyScore}
                        onChange={(e) => setConsistencyScore(parseFloat(e.target.value))}
                        disabled={isReviewCompleted && !isEditMode}
                        style={{ flex: 1, cursor: (isReviewCompleted && !isEditMode) ? 'not-allowed' : 'pointer' }}
                      />
                      <span style={{ 
                        minWidth: 50, 
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: 20,
                        color: consistencyScore >= 7 ? '#3b82f6' : consistencyScore >= 4 ? '#f59e0b' : '#ef4444'
                      }}>
                        {consistencyScore}
                      </span>
                    </div>
                  </div>

                  {/* Completeness Score */}
                  <div>
                    <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
                      Completeness Score
                      <span style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: 8 }}>
                        Did the participant provide thorough feedback?
                      </span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.5"
                        value={completenessScore}
                        onChange={(e) => setCompletenessScore(parseFloat(e.target.value))}
                        disabled={isReviewCompleted && !isEditMode}
                        style={{ flex: 1, cursor: (isReviewCompleted && !isEditMode) ? 'not-allowed' : 'pointer' }}
                      />
                      <span style={{ 
                        minWidth: 50, 
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: 20,
                        color: completenessScore >= 7 ? '#3b82f6' : completenessScore >= 4 ? '#f59e0b' : '#ef4444'
                      }}>
                        {completenessScore}
                      </span>
                    </div>
                  </div>

                  {/* Review Notes */}
                  <div>
                    <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
                      Review Notes (Optional)
                    </label>
                    <textarea
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      disabled={isReviewCompleted && !isEditMode}
                      placeholder="Add any additional notes about this evaluation..."
                      style={{
                        width: '100%',
                        minHeight: 120,
                        padding: 12,
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: (isReviewCompleted && !isEditMode) ? 'var(--bg)' : 'var(--panel-bg)',
                        color: 'var(--text)',
                        resize: 'vertical',
                        fontFamily: 'inherit',
                        fontSize: 14
                      }}
                    />
                  </div>

                  {/* Submit Button - for new reviews or edit mode */}
                  {(!isReviewCompleted || isEditMode) && (
                    <div style={{ display: 'flex', gap: 12 }}>
                      {isEditMode && (
                        <button
                          onClick={() => setIsEditMode(false)}
                          style={{
                            padding: '14px 24px',
                            background: 'var(--bg)',
                            color: 'var(--text)',
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                            cursor: 'pointer',
                            fontWeight: 500,
                            fontSize: 14
                          }}
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        onClick={submitReview}
                        disabled={submitting}
                        style={{
                          flex: 1,
                          padding: '14px 32px',
                          background: submitting ? 'var(--muted)' : 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                          color: 'white',
                          border: 'none',
                          borderRadius: 8,
                          cursor: submitting ? 'not-allowed' : 'pointer',
                          fontWeight: 600,
                          fontSize: 16,
                          boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
                        }}
                      >
                        {submitting ? 'Submitting...' : isEditMode ? '✓ Update Review' : '✓ Submit Review'}
                      </button>
                    </div>
                  )}

                  {/* Completed status - only show when not in edit mode */}
                  {isReviewCompleted && !isEditMode && (
                    <div style={{
                      background: 'linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%)',
                      padding: 20,
                      borderRadius: 12,
                      textAlign: 'center',
                      border: '1px solid #3b82f6'
                    }}>
                      <span style={{ fontSize: 32 }}>✅</span>
                      <p style={{ margin: '12px 0 0', fontWeight: 600, color: '#065f46' }}>
                        Review submitted successfully!
                      </p>
                      <p style={{ margin: '8px 0 0', fontSize: 14, color: '#1d4ed8' }}>
                        Average Score: {((qualityScore + consistencyScore + completenessScore) / 3).toFixed(1)}/10
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
