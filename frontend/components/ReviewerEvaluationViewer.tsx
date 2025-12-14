import React, { useState, useEffect, useRef } from 'react';
import { useNotification } from '../contexts/NotificationContext';
import PdfAnnotationViewer from './PdfAnnotationViewer';
import InfoButton from './InfoButton';
import AnnotationQuestionRenderer from './AnnotationQuestionRenderer';
import CodeDiffViewer from './CodeDiffViewer';
import { 
  AnnotationHQuestion, 
  AnnotationEntry, 
  ANNOTATION_COLORS 
} from '../types/templateLab';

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

// Component to display code_edit question responses with proper diff view
function CodeEditQuestionDisplay({ response, artifacts }: { 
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

  // Calculate total lines
  const totalAdded = edits.reduce((sum: number, e: any) => sum + (e.lines_added || 0), 0);
  const totalRemoved = edits.reduce((sum: number, e: any) => sum + (e.lines_removed || 0), 0);

  return (
    <div style={{ 
      background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.05) 0%, rgba(59, 130, 246, 0.05) 100%)',
      borderRadius: 12,
      border: '1px solid var(--success)',
      overflow: 'hidden'
    }}>
      {/* Summary Header */}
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
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>
              Code Edits
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {edits.length} file{edits.length !== 1 ? 's' : ''} modified
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ 
            padding: '6px 12px', 
            background: 'rgba(34, 197, 94, 0.15)', 
            color: '#22c55e',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 700
          }}>
            +{totalAdded} lines
          </span>
          <span style={{ 
            padding: '6px 12px', 
            background: 'rgba(239, 68, 68, 0.15)', 
            color: '#ef4444',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 700
          }}>
            -{totalRemoved} lines
          </span>
        </div>
      </div>

      {/* Code Edits List */}
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {edits.map((edit: any, idx: number) => {
          const artifact = artifacts.find(a => a.id === edit.artifact_id);
          const filename = artifact?.filename || artifact?.title || `Artifact #${edit.artifact_id}`;
          const isExpanded = expandedEdits[idx];

          return (
            <div 
              key={idx}
              style={{
                background: 'var(--bg)',
                borderRadius: 10,
                border: '1px solid var(--border)',
                overflow: 'hidden'
              }}
            >
              {/* File Header */}
              <button
                onClick={() => toggleEdit(idx)}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  background: isExpanded 
                    ? 'linear-gradient(135deg, var(--success) 0%, #059669 100%)' 
                    : 'var(--panel-bg)',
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
                  <span style={{ 
                    padding: '3px 8px', 
                    background: isExpanded ? 'rgba(255,255,255,0.2)' : 'rgba(34, 197, 94, 0.15)', 
                    color: isExpanded ? 'white' : '#22c55e',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 700
                  }}>
                    +{edit.lines_added || 0}
                  </span>
                  <span style={{ 
                    padding: '3px 8px', 
                    background: isExpanded ? 'rgba(255,255,255,0.2)' : 'rgba(239, 68, 68, 0.15)', 
                    color: isExpanded ? 'white' : '#ef4444',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 700
                  }}>
                    -{edit.lines_removed || 0}
                  </span>
                  <span style={{ fontSize: 14 }}>
                    {isExpanded ? '🔼' : '🔽'}
                  </span>
                </div>
              </button>

              {/* Edit Summary */}
              {edit.edit_summary && (
                <div style={{
                  padding: '8px 16px',
                  background: 'rgba(16, 185, 129, 0.08)',
                  borderBottom: isExpanded ? '1px solid var(--border)' : 'none',
                  fontSize: 12,
                  color: 'var(--muted)'
                }}>
                  <strong>Summary:</strong> {edit.edit_summary}
                </div>
              )}

              {/* Diff View - Only shown when expanded */}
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

// Component for displaying Code Edits Tab - merges both legacy code_edits table data AND Template Lab code_edit question responses
interface CodeEditsTabContentProps {
  codeEdits: CodeEdit[];
  details: EvaluationDetails | null;
  artifacts: any[];
}

function CodeEditsTabContent({ codeEdits, details, artifacts }: CodeEditsTabContentProps) {
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  
  // Extract code_edit question responses from Template Lab
  const questionCodeEdits = React.useMemo(() => {
    if (!details?.participant_work?.question_responses) return [];
    
    // question_responses is an object with questionId as key
    const responses = details.participant_work.question_responses;
    return Object.entries(responses)
      .filter(([_, r]: [string, any]) => r.type === 'code_edit' && r.value)
      .map(([questionId, r]: [string, any]) => {
        const data = r.value;
        // Find artifact info
        const artifactId = data.artifact_id;
        const artifact = artifacts.find((a: any) => a.id === artifactId);
        
        // Parse edits
        const edits = Array.isArray(data.edits) ? data.edits : 
                      (data.edited_content ? [{
                        original_content: data.original_content || '',
                        edited_content: data.edited_content || ''
                      }] : []);
        
        return {
          type: 'question' as const,
          id: `q-${questionId}`,
          questionId: parseInt(questionId),
          questionText: data.question_text || `Question #${questionId}`,
          artifactId,
          artifactFilename: artifact?.filename || artifact?.title || `Artifact #${artifactId}`,
          edits,
          updatedAt: r.created_at
        };
      });
  }, [details, artifacts]);

  // Convert legacy code edits to common format
  const legacyCodeEdits = React.useMemo(() => {
    return codeEdits.map(edit => ({
      type: 'legacy' as const,
      id: `l-${edit.id}`,
      artifactId: edit.artifact_id,
      artifactFilename: edit.artifact_filename || edit.artifact_title || `Artifact #${edit.artifact_id}`,
      edits: [{
        original_content: edit.original_content || '',
        edited_content: edit.edited_content || '',
        lines_added: edit.lines_added,
        lines_removed: edit.lines_removed,
        edit_summary: edit.edit_summary
      }],
      linesAdded: edit.lines_added,
      linesRemoved: edit.lines_removed,
      participantName: edit.participant_name,
      updatedAt: edit.updated_at
    }));
  }, [codeEdits]);

  // Combine both sources
  const allCodeEdits = [...questionCodeEdits, ...legacyCodeEdits];
  
  // Calculate totals
  const totals = React.useMemo(() => {
    let added = 0, removed = 0;
    
    legacyCodeEdits.forEach(e => {
      added += e.linesAdded || 0;
      removed += e.linesRemoved || 0;
    });
    
    // For question edits, calculate from diffs
    questionCodeEdits.forEach(q => {
      q.edits.forEach((edit: any) => {
        const origLines = (edit.original_content || '').split('\n');
        const editLines = (edit.edited_content || '').split('\n');
        // Simple estimation
        if (editLines.length > origLines.length) {
          added += editLines.length - origLines.length;
        } else {
          removed += origLines.length - editLines.length;
        }
      });
    });
    
    return { added, removed, files: allCodeEdits.length };
  }, [legacyCodeEdits, questionCodeEdits, allCodeEdits]);

  const toggleExpanded = (id: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (allCodeEdits.length === 0) {
    return (
      <div style={{
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.05) 0%, rgba(217, 119, 6, 0.05) 100%)',
        padding: 48,
        borderRadius: 16,
        textAlign: 'center',
        border: '2px dashed rgba(245, 158, 11, 0.3)'
      }}>
        <div style={{
          width: 80,
          height: 80,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.15) 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px',
          fontSize: 36
        }}>
          📝
        </div>
        <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700 }}>No Code Edits</h3>
        <p style={{ color: 'var(--muted)', margin: 0, fontSize: 14 }}>
          The participant didn't make any code edits during this evaluation.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Summary Stats */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: 16,
        marginBottom: 24
      }}>
        <div style={{
          background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(37, 99, 235, 0.08) 100%)',
          padding: 20,
          borderRadius: 16,
          border: '1px solid rgba(59, 130, 246, 0.2)',
          textAlign: 'center'
        }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: '#22c55e', marginBottom: 4 }}>
            +{totals.added}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>
            <span style={{ color: '#22c55e' }}>↑</span> Lines Added
          </div>
        </div>
        <div style={{
          background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(220, 38, 38, 0.08) 100%)',
          padding: 20,
          borderRadius: 16,
          border: '1px solid rgba(239, 68, 68, 0.2)',
          textAlign: 'center'
        }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: '#ef4444', marginBottom: 4 }}>
            -{totals.removed}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>
            <span style={{ color: '#ef4444' }}>↓</span> Lines Removed
          </div>
        </div>
        <div style={{
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(217, 119, 6, 0.08) 100%)',
          padding: 20,
          borderRadius: 16,
          border: '1px solid rgba(245, 158, 11, 0.2)',
          textAlign: 'center'
        }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--warning)', marginBottom: 4 }}>
            {totals.files}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>
            <span style={{ color: 'var(--warning)' }}>📄</span> Code Edits
          </div>
        </div>
      </div>

      {/* Code Edits List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {allCodeEdits.map((item) => {
          const isExpanded = expandedItems.has(item.id);
          
          return (
            <div
              key={item.id}
              style={{
                background: 'var(--bg)',
                borderRadius: 16,
                border: isExpanded ? '2px solid var(--warning)' : '1px solid var(--border)',
                boxShadow: isExpanded ? '0 8px 24px rgba(245, 158, 11, 0.15)' : '0 2px 8px rgba(0,0,0,0.04)',
                overflow: 'hidden',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
            >
              {/* Header */}
              <button
                onClick={() => toggleExpanded(item.id)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 16,
                  background: isExpanded 
                    ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.1) 100%)'
                    : 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: item.type === 'question' 
                      ? 'linear-gradient(135deg, rgba(168, 85, 247, 0.15) 0%, rgba(139, 92, 246, 0.15) 100%)'
                      : 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.15) 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    flexShrink: 0
                  }}>
                    {item.type === 'question' ? '❓' : '📄'}
                  </div>
                  <div>
                    <h4 style={{ margin: '0 0 4px', fontWeight: 600, fontSize: 15 }}>
                      {item.artifactFilename}
                    </h4>
                    {item.type === 'question' && (item as any).questionText && (
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                        Question: {(item as any).questionText}
                      </p>
                    )}
                    {item.type === 'legacy' && (item as any).participantName && (
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                        Edited by: <span style={{ fontWeight: 500 }}>{(item as any).participantName}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {item.type === 'question' && (
                    <span style={{
                      padding: '4px 8px',
                      background: 'rgba(168, 85, 247, 0.15)',
                      color: '#a855f7',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 600
                    }}>
                      Template Lab
                    </span>
                  )}
                  <span style={{ fontSize: 16 }}>
                    {isExpanded ? '🔼' : '🔽'}
                  </span>
                </div>
              </button>

              {/* Expanded Content */}
              {isExpanded && (
                <div style={{ padding: 16, borderTop: '1px solid var(--border)' }}>
                  {item.edits.map((edit: any, editIdx: number) => (
                    <div key={editIdx} style={{ marginBottom: editIdx < item.edits.length - 1 ? 16 : 0 }}>
                      {edit.edit_summary && (
                        <div style={{
                          padding: '8px 12px',
                          background: 'rgba(16, 185, 129, 0.08)',
                          borderRadius: 8,
                          marginBottom: 12,
                          fontSize: 12,
                          color: 'var(--muted)'
                        }}>
                          <strong>Summary:</strong> {edit.edit_summary}
                        </div>
                      )}
                      <div style={{ maxHeight: 500, overflow: 'auto', borderRadius: 8 }}>
                        <CodeDiffViewer
                          originalContent={edit.original_content || ''}
                          editedContent={edit.edited_content || ''}
                          filename={item.artifactFilename}
                          maxHeight={450}
                          viewMode="side-by-side"
                        />
                      </div>
                    </div>
                  ))}
                  
                  {item.updatedAt && (
                    <p style={{ margin: '12px 0 0', fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>
                      🕐 Last updated: {new Date(item.updatedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ReviewerEvaluationViewer({ evaluationId, onClose, onReviewSubmitted }: Props) {
  const { addNotification } = useNotification();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [details, setDetails] = useState<EvaluationDetails | null>(null);
  const [artifactContents, setArtifactContents] = useState<{[key: number]: string}>({});
  const [selectedArtifactId, setSelectedArtifactId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'artifacts' | 'annotations' | 'code-edits' | 'review'>('artifacts');
  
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
            setIsReviewCompleted(data.my_review.status === 'approved' || data.my_review.status === 'completed');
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
    return details?.participant_work?.annotations?.filter(a => a.artifact_id === artifactId) || [];
  };

  // Get PDF/artifact annotations (drawings, highlights, shapes) for specific artifact
  const getArtifactAnnotationsForArtifact = (artifactId: number) => {
    return details?.participant_work?.artifact_annotations?.filter(a => a.artifact_id === artifactId) || [];
  };

  // Get ratings for specific artifact
  const getRatingsForArtifact = (artifactId: number) => {
    return details?.participant_work?.ratings?.filter(r => r.artifact_id === artifactId) || [];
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
      return <div style={{ padding: 20, textAlign: 'center', color: 'var(--danger)' }}>Failed to load content</div>;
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
              background: 'var(--warning)', 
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
              color: 'var(--warning)'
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
        background: 'var(--code-bg)', 
        color: 'var(--code-text)',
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
                borderLeft: lineAnnotations.length > 0 ? '3px solid var(--warning)' : '3px solid transparent'
              }}
            >
              <span style={{ 
                width: 50, 
                padding: '2px 8px', 
                textAlign: 'right', 
                color: 'var(--muted)',
                borderRight: '1px solid var(--border)',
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
                  color: 'var(--warning)',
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
        padding: '20px 28px',
        borderBottom: '2px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.03) 0%, rgba(217, 119, 6, 0.06) 100%)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '24px',
            boxShadow: '0 4px 12px rgba(245, 158, 11, 0.3)'
          }}>
            📋
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>
              {details.task.title}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
              <span style={{
                padding: '4px 10px',
                background: 'rgba(245, 158, 11, 0.1)',
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--warning-border)'
              }}>
                📚 {details.study.title}
              </span>
              <span style={{
                padding: '4px 10px',
                background: 'var(--panel-bg)',
                borderRadius: 6,
                fontSize: 12,
                color: 'var(--muted)'
              }}>
                ⏱️ {formatTime(details.evaluation.time_spent_seconds)}
              </span>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <InfoButton
            title="Reviewer Evaluation Guide"
            content={
              <div>
                <p style={{ marginTop: 0 }}><strong>Artifacts:</strong> View the materials evaluated by the participant.</p>
                <p><strong>Annotations:</strong> Review comments and notes made by the participant.</p>
                <p><strong>Code Edits:</strong> See any code changes made during the evaluation.</p>
                <p><strong>Your Review:</strong> Provide quality scores and feedback on the participant's work.</p>
                <p style={{ marginBottom: 0, fontSize: 12, color: 'var(--muted)' }}>💡 Tip: Use the tabs to navigate between different sections of the evaluation.</p>
              </div>
            }
            position="left"
          />
          {isReviewCompleted && (
            <span style={{ 
              background: 'linear-gradient(135deg, var(--success) 0%, var(--success) 100%)',
              color: 'white', 
              padding: '8px 16px', 
              borderRadius: 20,
              fontSize: 13,
              fontWeight: 600,
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}>
              ✓ Review Submitted
            </span>
          )}
          <button
            onClick={onClose}
            style={{
              padding: '10px 20px',
              background: 'var(--panel-bg)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'var(--border)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'var(--panel-bg)'}
          >
            ✕ Close
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{
        display: 'flex',
        borderBottom: '2px solid var(--border)',
        background: 'var(--bg)',
        padding: '0 28px',
        gap: 4
      }}>
        {[
          { id: 'artifacts', label: 'Artifacts', icon: '📁', count: details.artifacts?.length || 0 },
          { id: 'annotations', label: 'Annotations', icon: '💬', count: (details.participant_work?.annotations?.length || 0) + (details.participant_work?.artifact_annotations?.length || 0) },
          { id: 'code-edits', label: 'Code Edits', icon: '✏️', count: codeEdits.length },
          { id: 'review', label: isReviewCompleted ? (isEditMode ? 'Edit Review' : 'View Review') : 'Your Review', icon: isReviewCompleted ? (isEditMode ? '✏️' : '👁') : '✍️' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            style={{
              padding: '14px 24px',
              background: activeTab === tab.id ? 'rgba(245, 158, 11, 0.1)' : 'transparent',
              border: 'none',
              borderBottom: activeTab === tab.id ? '3px solid var(--warning)' : '3px solid transparent',
              borderRadius: '8px 8px 0 0',
              cursor: 'pointer',
              fontWeight: activeTab === tab.id ? 600 : 500,
              color: activeTab === tab.id ? 'var(--warning-border)' : 'var(--muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              transition: 'all 0.2s ease',
              fontSize: 14
            }}
            onMouseEnter={(e) => {
              if (activeTab !== tab.id) {
                e.currentTarget.style.background = 'rgba(245, 158, 11, 0.05)';
                e.currentTarget.style.color = 'var(--warning)';
              }
            }}
            onMouseLeave={(e) => {
              if (activeTab !== tab.id) {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--muted)';
              }
            }}
          >
            <span style={{ fontSize: 16 }}>{tab.icon}</span>
            {tab.label}
            {tab.count !== undefined && (
              <span style={{
                background: activeTab === tab.id 
                  ? 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)' 
                  : 'var(--panel-bg)',
                color: activeTab === tab.id ? 'white' : 'var(--muted)',
                padding: '3px 10px',
                borderRadius: 12,
                fontSize: 11,
                fontWeight: 700,
                minWidth: 24,
                textAlign: 'center' as const
              }}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: 28, background: 'var(--panel-bg)' }}>
        {/* Artifacts Tab */}
        {activeTab === 'artifacts' && (
          <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 24, height: '100%' }}>
            {/* Artifact list */}
            <div style={{ 
              background: 'var(--bg)', 
              borderRadius: 16, 
              padding: 20,
              border: '1px solid var(--border)',
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <span style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14
                }}>📁</span>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Artifacts</h3>
                <span style={{
                  marginLeft: 'auto',
                  background: 'rgba(245, 158, 11, 0.1)',
                  color: 'var(--warning-border)',
                  padding: '4px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600
                }}>{details.artifacts.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {details.artifacts.map(artifact => (
                  <button
                    key={artifact.id}
                    onClick={() => setSelectedArtifactId(artifact.id)}
                    style={{
                      padding: 14,
                      background: selectedArtifactId === artifact.id 
                        ? 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)' 
                        : 'var(--panel-bg)',
                      color: selectedArtifactId === artifact.id ? 'white' : 'var(--text)',
                      border: selectedArtifactId === artifact.id ? 'none' : '1px solid var(--border)',
                      borderRadius: 12,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s ease',
                      boxShadow: selectedArtifactId === artifact.id 
                        ? '0 4px 12px rgba(245, 158, 11, 0.3)' 
                        : 'none'
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{artifact.title}</div>
                    <div style={{ 
                      fontSize: 12, 
                      opacity: selectedArtifactId === artifact.id ? 0.9 : 0.6,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8
                    }}>
                      <span>{artifact.filename}</span>
                      <span style={{
                        padding: '2px 6px',
                        background: selectedArtifactId === artifact.id 
                          ? 'rgba(255,255,255,0.2)' 
                          : 'rgba(245, 158, 11, 0.1)',
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 600,
                        color: selectedArtifactId === artifact.id ? 'white' : 'var(--warning-border)'
                      }}>
                        💬 {getAnnotationsForArtifact(artifact.id).length}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Artifact viewer */}
            <div style={{ 
              background: 'var(--bg)', 
              borderRadius: 16, 
              overflow: 'hidden',
              border: '1px solid var(--border)',
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
            }}>
              {selectedArtifactId && details.artifacts.find(a => a.id === selectedArtifactId) && (
                <>
                  <div style={{ 
                    padding: '18px 20px', 
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.03) 0%, rgba(217, 119, 6, 0.06) 100%)'
                  }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                        {details.artifacts.find(a => a.id === selectedArtifactId)?.title}
                      </h3>
                      <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                        {details.artifacts.find(a => a.id === selectedArtifactId)?.description}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <span style={{ 
                        background: 'rgba(245, 158, 11, 0.1)', 
                        padding: '6px 12px', 
                        borderRadius: 8,
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--warning-border)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6
                      }}>
                        💬 {getAnnotationsForArtifact(selectedArtifactId).length} annotations
                      </span>
                    </div>
                  </div>
                  <div style={{ padding: 20, overflow: 'auto', maxHeight: 'calc(100vh - 380px)' }}>
                    {renderArtifactContent(details.artifacts.find(a => a.id === selectedArtifactId)!)}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Annotations Tab */}
        {activeTab === 'annotations' && (
          <div style={{ maxWidth: 950, margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <span style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)'
              }}>💬</span>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Participant Annotations</h3>
                <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                  {details.participant_work?.annotations?.length || 0} annotation{(details.participant_work?.annotations?.length || 0) !== 1 ? 's' : ''} made during evaluation
                </p>
              </div>
            </div>
            {(details.participant_work?.annotations?.length || 0) === 0 ? (
              <div style={{ 
                textAlign: 'center', 
                padding: 60, 
                background: 'var(--bg)',
                borderRadius: 16,
                border: '2px dashed var(--border)'
              }}>
                <span style={{ fontSize: 56, display: 'block', marginBottom: 16 }}>💬</span>
                <h4 style={{ margin: '0 0 8px', fontWeight: 600 }}>No Annotations</h4>
                <p style={{ color: 'var(--muted)', margin: 0 }}>The participant didn't make any annotations during this evaluation.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {(details.participant_work?.annotations || []).map((annotation, index) => {
                  const artifact = details.artifacts.find(a => a.id === annotation.artifact_id);
                  return (
                    <div 
                      key={annotation.id}
                      style={{
                        background: 'var(--bg)',
                        padding: 24,
                        borderRadius: 16,
                        border: '1px solid var(--border)',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <span style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12,
                            fontWeight: 700,
                            color: 'white'
                          }}>{index + 1}</span>
                          <span style={{ 
                            background: 'rgba(245, 158, 11, 0.1)',
                            color: 'var(--warning-border)',
                            padding: '6px 12px',
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 600
                          }}>
                            📁 {artifact?.title || `Artifact #${annotation.artifact_id}`}
                          </span>
                        </div>
                        {annotation.line_number && (
                          <span style={{ 
                            background: 'var(--panel-bg)',
                            padding: '6px 12px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 600,
                            color: 'var(--muted)'
                          }}>
                            Line {annotation.line_number}
                          </span>
                        )}
                      </div>
                      {annotation.highlighted_text && (
                        <div style={{ 
                          background: 'rgba(245, 158, 11, 0.08)',
                          borderLeft: '4px solid var(--warning)',
                          padding: 16,
                          marginBottom: 16,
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

            {/* PDF/Artifact Annotations (drawings, highlights, shapes) */}
            {details.participant_work?.artifact_annotations && details.participant_work.artifact_annotations.length > 0 && (
              <div style={{ marginTop: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
                  <span style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, var(--success) 0%, var(--success-hover) 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
                  }}>✏️</span>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>PDF/Document Annotations</h3>
                    <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                      {details.participant_work?.artifact_annotations?.length || 0} visual annotation{(details.participant_work?.artifact_annotations?.length || 0) !== 1 ? 's' : ''} (highlights, drawings, shapes)
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Group by artifact */}
                  {Array.from(new Set((details.participant_work?.artifact_annotations || []).map(a => a.artifact_id))).map(artifactId => {
                    const artifact = details.artifacts.find(a => a.id === artifactId);
                    const artifactAnns = details.participant_work?.artifact_annotations?.filter(a => a.artifact_id === artifactId) || [];
                    
                    return (
                      <div 
                        key={artifactId}
                        style={{
                          background: 'var(--bg)',
                          padding: 24,
                          borderRadius: 16,
                          border: '1px solid var(--border)',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                        }}
                      >
                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center', 
                          marginBottom: 16,
                          paddingBottom: 12,
                          borderBottom: '1px solid var(--border)'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span style={{
                              width: 32,
                              height: 32,
                              borderRadius: 8,
                              background: 'linear-gradient(135deg, var(--success) 0%, var(--success-hover) 100%)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 14,
                              color: 'white'
                            }}>📄</span>
                            <span style={{ fontWeight: 600 }}>
                              {artifact?.title || `Artifact #${artifactId}`}
                            </span>
                          </div>
                          <span style={{ 
                            background: 'rgba(16, 185, 129, 0.1)',
                            color: 'var(--success)',
                            padding: '6px 12px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 600
                          }}>
                            {artifactAnns.length} annotation{artifactAnns.length !== 1 ? 's' : ''}
                          </span>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {artifactAnns.map((ann, idx) => (
                            <div
                              key={ann.id}
                              style={{
                                padding: '8px 12px',
                                background: ann.type === 'highlight' ? 'rgba(245, 158, 11, 0.15)' :
                                           ann.type === 'pen' ? 'rgba(239, 68, 68, 0.15)' :
                                           ann.type === 'rect' ? 'rgba(59, 130, 246, 0.15)' :
                                           ann.type === 'comment' ? 'rgba(139, 92, 246, 0.15)' :
                                           'rgba(100, 100, 100, 0.15)',
                                borderRadius: 8,
                                fontSize: 13,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6
                              }}
                            >
                              <span>
                                {ann.type === 'highlight' ? '🟡' :
                                 ann.type === 'pen' ? '🖊️' :
                                 ann.type === 'rect' ? '⬜' :
                                 ann.type === 'comment' ? '💬' : '📍'}
                              </span>
                              <span style={{ textTransform: 'capitalize' }}>{ann.type}</span>
                              <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                                (Page {ann.page_number})
                              </span>
                            </div>
                          ))}
                        </div>

                        <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                          💡 View these annotations in the Artifacts tab by selecting this file
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Template Lab Question Responses Section */}
            {details.task?.rating_criteria && details.task.rating_criteria.length > 0 && details.participant_work?.question_responses && (
              <div style={{ marginTop: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
                  <span style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)'
                  }}>📋</span>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Template Lab Responses</h3>
                    <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                      Responses to structured evaluation questions
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {(details.task?.rating_criteria || []).map((question: any, index: number) => {
                    const questionId = String(question.id || `q${index}`);
                    const response = details.participant_work?.question_responses?.[questionId];
                    const questionType = question.type || 'unknown';

                    return (
                      <div 
                        key={questionId}
                        style={{
                          background: 'var(--bg)',
                          padding: 24,
                          borderRadius: 16,
                          border: '1px solid var(--border)',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                        }}
                      >
                        {/* Question Header */}
                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'flex-start', 
                          marginBottom: 16 
                        }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: 8, 
                              marginBottom: 8 
                            }}>
                              <span style={{
                                padding: '4px 10px',
                                background: 'var(--primary-bg)',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 600,
                                color: 'var(--primary)'
                              }}>
                                {questionType === 'rating' ? '⭐ Rating' :
                                 questionType === 'multiple_choice' ? '☑️ Multiple Choice' :
                                 questionType === 'text' ? '📝 Text' :
                                 questionType === 'annotation' ? '✏️ Annotation' :
                                 questionType === 'annotation_h' ? '🎨 Highlight & Comment' :
                                 questionType === 'code_edit' ? '💻 Code Edit' : questionType}
                              </span>
                              {question.is_required && (
                                <span style={{ color: 'var(--danger)', fontSize: 11 }}>Required</span>
                              )}
                            </div>
                            <h4 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
                              {question.prompt || question.criterion}
                            </h4>
                          </div>
                        </div>

                        {/* Response Content */}
                        {!response ? (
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
                        ) : questionType === 'annotation_h' ? (
                          <AnnotationQuestionRenderer
                            question={question as AnnotationHQuestion}
                            artifacts={details?.artifacts || []}
                            artifactContents={artifactContents}
                            annotations={Array.isArray(response.value) ? response.value as AnnotationEntry[] : []}
                            onAnnotationsChange={() => {}} // Read-only
                            readOnly={true}
                          />
                        ) : questionType === 'rating' ? (
                          <div style={{ 
                            padding: 16, 
                            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(234, 179, 8, 0.1) 100%)',
                            borderRadius: 12,
                            border: '1px solid rgba(245, 158, 11, 0.2)'
                          }}>
                            <div style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: 12 
                            }}>
                              <span style={{ fontSize: 28 }}>⭐</span>
                              <span style={{ 
                                fontSize: 24, 
                                fontWeight: 700,
                                color: 'var(--warning-border)'
                              }}>
                                {response.value}
                              </span>
                              <span style={{ color: 'var(--muted)', fontSize: 14 }}>
                                / {question.scale_max || 5}
                              </span>
                            </div>
                          </div>
                        ) : questionType === 'multiple_choice' ? (
                          <div style={{ 
                            padding: 16, 
                            background: 'var(--panel-bg)',
                            borderRadius: 12
                          }}>
                            <div style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: 8 
                            }}>
                              <span style={{ fontSize: 18 }}>☑️</span>
                              <span style={{ fontWeight: 600 }}>
                                {Array.isArray(response.value) 
                                  ? response.value.join(', ') 
                                  : response.value}
                              </span>
                            </div>
                          </div>
                        ) : questionType === 'text' ? (
                          <div style={{ 
                            padding: 16, 
                            background: 'var(--panel-bg)',
                            borderRadius: 12,
                            whiteSpace: 'pre-wrap',
                            lineHeight: 1.6
                          }}>
                            {response.value || 'No text provided'}
                          </div>
                        ) : questionType === 'code_edit' ? (
                          <CodeEditQuestionDisplay 
                            response={response}
                            artifacts={details?.artifacts || []}
                          />
                        ) : (
                          <div style={{ 
                            padding: 16, 
                            background: 'var(--panel-bg)',
                            borderRadius: 12 
                          }}>
                            <pre style={{ 
                              margin: 0, 
                              fontSize: 12,
                              overflow: 'auto' 
                            }}>
                              {JSON.stringify(response.value, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Code Edits Tab - Shows both legacy code_edits table AND Template Lab code_edit question responses */}
        {activeTab === 'code-edits' && (
          <CodeEditsTabContent 
            codeEdits={codeEdits}
            details={details}
            artifacts={details?.artifacts || []}
          />
        )}

        {/* Review Tab */}
        {activeTab === 'review' && (
          <div style={{ maxWidth: 720, margin: '0 auto' }}>
            <div style={{
              background: 'var(--bg)',
              padding: 32,
              borderRadius: 20,
              border: '1px solid var(--border)',
              boxShadow: '0 4px 20px rgba(0,0,0,0.06)'
            }}>
              {/* Header */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 16,
                marginBottom: 24,
                paddingBottom: 20,
                borderBottom: '2px solid var(--border)'
              }}>
                <div style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 26,
                  boxShadow: '0 4px 12px rgba(245, 158, 11, 0.3)'
                }}>
                  ⭐
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Your Review</h3>
                  <p style={{ color: 'var(--muted)', margin: '4px 0 0', fontSize: 14 }}>
                    Rate each aspect from 0 (poor) to 10 (excellent)
                  </p>
                </div>
              </div>

              {!reviewId && !isReviewCompleted && (
                <div style={{ 
                  textAlign: 'center', 
                  padding: 40,
                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.05) 0%, rgba(217, 119, 6, 0.05) 100%)',
                  borderRadius: 16,
                  border: '2px dashed rgba(245, 158, 11, 0.3)'
                }}>
                  <div style={{
                    width: 72,
                    height: 72,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.15) 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 20px',
                    fontSize: 32
                  }}>
                    🚀
                  </div>
                  <p style={{ marginBottom: 20, fontSize: 15, color: 'var(--text)' }}>Ready to evaluate this participant's work?</p>
                  <button
                    onClick={startReview}
                    style={{
                      padding: '14px 40px',
                      background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                      color: 'white',
                      border: 'none',
                      borderRadius: 12,
                      cursor: 'pointer',
                      fontWeight: 700,
                      fontSize: 16,
                      boxShadow: '0 4px 16px rgba(245, 158, 11, 0.35)',
                      transition: 'all 0.3s ease'
                    }}
                  >
                    ▶ Start Review
                  </button>
                </div>
              )}

              {(reviewId || isReviewCompleted) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
                  {/* Edit Mode Toggle for completed reviews */}
                  {isReviewCompleted && !isEditMode && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => setIsEditMode(true)}
                        style={{
                          padding: '10px 20px',
                          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(217, 119, 6, 0.1) 100%)',
                          border: '1px solid rgba(245, 158, 11, 0.3)',
                          borderRadius: 10,
                          cursor: 'pointer',
                          fontSize: 14,
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          color: 'var(--warning-border)',
                          transition: 'all 0.3s ease'
                        }}
                      >
                        ✏️ Edit Review
                      </button>
                    </div>
                  )}

                  {/* Quality Score */}
                  <div style={{
                    background: 'var(--panel-bg)',
                    padding: 20,
                    borderRadius: 14,
                    border: '1px solid var(--border)'
                  }}>
                    <label style={{ display: 'block', marginBottom: 12, fontWeight: 600, fontSize: 15 }}>
                      🎯 Quality Score
                      <span style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: 10, fontSize: 13 }}>
                        How well did the participant complete the task?
                      </span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.5"
                        value={qualityScore}
                        onChange={(e) => setQualityScore(parseFloat(e.target.value))}
                        disabled={isReviewCompleted && !isEditMode}
                        style={{ 
                          flex: 1, 
                          cursor: (isReviewCompleted && !isEditMode) ? 'not-allowed' : 'pointer',
                          height: 8,
                          accentColor: 'var(--warning)'
                        }}
                      />
                      <div style={{ 
                        minWidth: 60, 
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: 24,
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: qualityScore >= 7 
                          ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(37, 99, 235, 0.15) 100%)'
                          : qualityScore >= 4 
                            ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.15) 100%)'
                            : 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(220, 38, 38, 0.15) 100%)',
                        color: qualityScore >= 7 ? 'var(--primary)' : qualityScore >= 4 ? 'var(--warning)' : 'var(--danger)'
                      }}>
                        {qualityScore}
                      </div>
                    </div>
                  </div>

                  {/* Consistency Score */}
                  <div style={{
                    background: 'var(--panel-bg)',
                    padding: 20,
                    borderRadius: 14,
                    border: '1px solid var(--border)'
                  }}>
                    <label style={{ display: 'block', marginBottom: 12, fontWeight: 600, fontSize: 15 }}>
                      🔄 Consistency Score
                      <span style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: 10, fontSize: 13 }}>
                        Were the annotations/ratings consistent and logical?
                      </span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.5"
                        value={consistencyScore}
                        onChange={(e) => setConsistencyScore(parseFloat(e.target.value))}
                        disabled={isReviewCompleted && !isEditMode}
                        style={{ 
                          flex: 1, 
                          cursor: (isReviewCompleted && !isEditMode) ? 'not-allowed' : 'pointer',
                          height: 8,
                          accentColor: 'var(--warning)'
                        }}
                      />
                      <div style={{ 
                        minWidth: 60, 
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: 24,
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: consistencyScore >= 7 
                          ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(37, 99, 235, 0.15) 100%)'
                          : consistencyScore >= 4 
                            ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.15) 100%)'
                            : 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(220, 38, 38, 0.15) 100%)',
                        color: consistencyScore >= 7 ? 'var(--primary)' : consistencyScore >= 4 ? 'var(--warning)' : 'var(--danger)'
                      }}>
                        {consistencyScore}
                      </div>
                    </div>
                  </div>

                  {/* Completeness Score */}
                  <div style={{
                    background: 'var(--panel-bg)',
                    padding: 20,
                    borderRadius: 14,
                    border: '1px solid var(--border)'
                  }}>
                    <label style={{ display: 'block', marginBottom: 12, fontWeight: 600, fontSize: 15 }}>
                      ✅ Completeness Score
                      <span style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: 10, fontSize: 13 }}>
                        Did the participant provide thorough feedback?
                      </span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.5"
                        value={completenessScore}
                        onChange={(e) => setCompletenessScore(parseFloat(e.target.value))}
                        disabled={isReviewCompleted && !isEditMode}
                        style={{ 
                          flex: 1, 
                          cursor: (isReviewCompleted && !isEditMode) ? 'not-allowed' : 'pointer',
                          height: 8,
                          accentColor: 'var(--warning)'
                        }}
                      />
                      <div style={{ 
                        minWidth: 60, 
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: 24,
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: completenessScore >= 7 
                          ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(37, 99, 235, 0.15) 100%)'
                          : completenessScore >= 4 
                            ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.15) 100%)'
                            : 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(220, 38, 38, 0.15) 100%)',
                        color: completenessScore >= 7 ? 'var(--primary)' : completenessScore >= 4 ? 'var(--warning)' : 'var(--danger)'
                      }}>
                        {completenessScore}
                      </div>
                    </div>
                  </div>

                  {/* Review Notes */}
                  <div style={{
                    background: 'var(--panel-bg)',
                    padding: 20,
                    borderRadius: 14,
                    border: '1px solid var(--border)'
                  }}>
                    <label style={{ display: 'block', marginBottom: 12, fontWeight: 600, fontSize: 15 }}>
                      📝 Review Notes <span style={{ fontWeight: 400, color: 'var(--muted)', fontSize: 13 }}>(Optional)</span>
                    </label>
                    <textarea
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      disabled={isReviewCompleted && !isEditMode}
                      placeholder="Add any additional notes about this evaluation..."
                      style={{
                        width: '100%',
                        minHeight: 130,
                        padding: 16,
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: (isReviewCompleted && !isEditMode) ? 'var(--bg)' : 'var(--bg)',
                        color: 'var(--text)',
                        resize: 'vertical',
                        fontFamily: 'inherit',
                        fontSize: 14,
                        lineHeight: 1.6,
                        transition: 'border-color 0.3s ease'
                      }}
                    />
                  </div>

                  {/* Submit Button - for new reviews or edit mode */}
                  {(!isReviewCompleted || isEditMode) && (
                    <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                      {isEditMode && (
                        <button
                          onClick={() => setIsEditMode(false)}
                          style={{
                            padding: '14px 28px',
                            background: 'var(--bg)',
                            color: 'var(--text)',
                            border: '1px solid var(--border)',
                            borderRadius: 12,
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: 15,
                            transition: 'all 0.3s ease'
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
                          padding: '16px 32px',
                          background: submitting 
                            ? 'var(--muted)' 
                            : 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                          color: 'white',
                          border: 'none',
                          borderRadius: 12,
                          cursor: submitting ? 'not-allowed' : 'pointer',
                          fontWeight: 700,
                          fontSize: 16,
                          boxShadow: submitting ? 'none' : '0 4px 16px rgba(245, 158, 11, 0.35)',
                          transition: 'all 0.3s ease'
                        }}
                      >
                        {submitting ? '⏳ Submitting...' : isEditMode ? '✓ Update Review' : '✓ Submit Review'}
                      </button>
                    </div>
                  )}

                  {/* Completed status - only show when not in edit mode */}
                  {isReviewCompleted && !isEditMode && (
                    <div style={{
                      background: 'linear-gradient(135deg, var(--success-bg) 0%, var(--success-light) 100%)',
                      padding: 28,
                      borderRadius: 16,
                      textAlign: 'center',
                      border: '2px solid var(--success)',
                      boxShadow: '0 4px 16px rgba(16, 185, 129, 0.15)'
                    }}>
                      <div style={{
                        width: 64,
                        height: 64,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--success-light) 0%, var(--success) 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 16px',
                        fontSize: 28,
                        color: 'white',
                        boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
                      }}>
                        ✓
                      </div>
                      <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: 18, color: 'var(--success-text)' }}>
                        Review Submitted Successfully!
                      </p>
                      <div style={{
                        display: 'inline-block',
                        padding: '8px 20px',
                        background: 'rgba(255,255,255,0.6)',
                        borderRadius: 30,
                        marginTop: 8
                      }}>
                        <span style={{ fontSize: 14, color: 'var(--success-text)', fontWeight: 600 }}>
                          Average Score: <span style={{ fontSize: 18, fontWeight: 700 }}>{((qualityScore + consistencyScore + completenessScore) / 3).toFixed(1)}</span>/10
                        </span>
                      </div>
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
