import React, { useState, useEffect, useCallback } from 'react';
import StudyHierarchyNav, { NavItem } from './StudyHierarchyNav';
import ParticipantInvitePanel from './ParticipantInvitePanel';
import ReviewerInvitePanel from './ReviewerInvitePanel';
import StartStudyConfirmModal from './StartStudyConfirmModal';
import TaskStudyGroups, { EvaluationTask } from './TaskStudyGroups';
import PdfAnnotationViewer from './PdfAnnotationViewer';
import AnnotationQuestionRenderer from './AnnotationQuestionRenderer';
import CodeDiffViewer from './CodeDiffViewer';
import { saveAs } from 'file-saver';
import { 
  AnnotationHQuestion, 
  AnnotationEntry 
} from '../types/templateLab';

// Import centralized types and utilities
import {
  StudyStatus,
  EnrollmentStatus,
  Artifact,
  Task,
  Quiz,
  Participant,
  StudyData,
  StudyDesignWorkspaceProps,
} from '../types/study';
import {
  getStudyStatusConfig,
  getStudyStatusFlags,
  getStudyActions,
  countParticipantsByStatus,
  filterParticipantsByStatus,
} from '../utils/studyStatusUtils';

// Re-export types for backward compatibility
export type { StudyStatus, Artifact, Task, Quiz, Participant, StudyData, StudyDesignWorkspaceProps };

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || ''; } catch { return ''; }
};

// CSS Keyframes for spinner animation (injected once)
if (typeof document !== 'undefined') {
  const styleId = 'evalify-keyframes';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
      @keyframes slideIn {
        from { 
          opacity: 0; 
          transform: translateX(100%); 
        }
        to { 
          opacity: 1; 
          transform: translateX(0); 
        }
      }
    `;
    document.head.appendChild(style);
  }
}

// Toast notification type
interface ToastNotification {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

/**
 * Helper component to display code edit responses (same as ReviewerEvaluationViewer)
 */
function CodeEditResponseDisplay({ response, artifacts }: { 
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

/**
 * Study Design Workspace - For configuring studies before activation.
 * Uses sidebar navigation matching the monitoring dashboard layout.
 * Allows full editing of tasks, quizzes, artifacts, and invitations.
 */
const StudyDesignWorkspace: React.FC<StudyDesignWorkspaceProps> = ({
  study,
  viewMode = false,
  onClose,
  onInviteParticipant,
  onCreateQuiz,
  onAddQuiz,
  onAddTask,
  onEditTask,
  onPreviewTask,
  onDeleteArtifact,
  onPreviewArtifact,
  onDownloadArtifact,
  onViewQuiz,
  onActivateStudy,
  onStartStudy,
  onPauseStudy,
  onResumeStudy,
  onCompleteStudy,
  onArchiveStudy,
  onReopenStudy,
  onStudyStatusChanged,
}) => {
  const [activeSection, setActiveSection] = useState('overview');
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [studyArtifacts, setStudyArtifacts] = useState<Artifact[]>([]);
  const [loadingArtifacts, setLoadingArtifacts] = useState(false);
  const [showStartConfirmModal, setShowStartConfirmModal] = useState(false);
  const [startingStudy, setStartingStudy] = useState(false);
  
  // Local participants state - fetched from API for latest data
  const [localParticipants, setLocalParticipants] = useState<Participant[]>(study.participants || []);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  
  // Monitor progress state
  const [monitorData, setMonitorData] = useState<{
    participants: Array<{
      user_id: number;
      email: string;
      name: string;
      status: string;
      enrolled_at?: string;
      tasks_completed: number;
      tasks_total: number;
      completion_pct: number;
    }>;
    completionPercentage: number;
  } | null>(null);
  const [loadingMonitor, setLoadingMonitor] = useState(false);
  
  // Participant action states
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectingParticipantId, setRejectingParticipantId] = useState<number | string | null>(null);
  const [rejectingParticipantName, setRejectingParticipantName] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState<number | string | null>(null);
  const [batchApprovalProgress, setBatchApprovalProgress] = useState<{ current: number; total: number } | null>(null);
  
  // Unified participants view state
  const [participantStatusFilter, setParticipantStatusFilter] = useState<string>('all');
  const [participantSearchQuery, setParticipantSearchQuery] = useState('');
  const [viewingQuizParticipant, setViewingQuizParticipant] = useState<Participant | null>(null);
  const [quizAttemptDetails, setQuizAttemptDetails] = useState<any>(null);
  const [loadingQuizDetails, setLoadingQuizDetails] = useState(false);
  
  // Reviewer state
  const [studyReviewers, setStudyReviewers] = useState<any[]>([]);
  const [loadingReviewers, setLoadingReviewers] = useState(false);
  const [showReviewerInvitePanel, setShowReviewerInvitePanel] = useState(false);
  
  // Evaluation Reviews state (completed reviews by reviewers)
  const [evaluationReviews, setEvaluationReviews] = useState<any[]>([]);
  const [loadingEvaluationReviews, setLoadingEvaluationReviews] = useState(false);
  
  // Reviews tab state (reviewers vs evaluation-results)
  const [reviewsTab, setReviewsTab] = useState<'reviewers' | 'evaluation-results'>('reviewers');
  
  // Selected evaluation for detail view
  const [selectedEvaluationId, setSelectedEvaluationId] = useState<number | null>(null);
  const [evaluationDetails, setEvaluationDetails] = useState<any>(null);
  const [loadingEvaluationDetails, setLoadingEvaluationDetails] = useState(false);
  
  // Evaluation artifact content state for PdfAnnotationViewer
  const [evaluationArtifactContents, setEvaluationArtifactContents] = useState<{[key: number]: string}>({});
  const [selectedEvaluationArtifactId, setSelectedEvaluationArtifactId] = useState<number | null>(null);
  
  // Toast notifications for better UX feedback
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  
  // Toast helper functions
  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, message, type }]);
    // Auto-dismiss after 4 seconds
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  // Use centralized status flags
  const statusFlags = getStudyStatusFlags(study.status);
  const { isDraft, isActive, isInProgress, isPaused, isCompleted, isArchived, isRunning, canEdit: statusCanEdit } = statusFlags;
  
  // Can edit = draft only AND not in viewMode (used for hiding edit buttons)
  const canEdit = statusCanEdit && !viewMode;
  // Can take action = not in viewMode (for status-specific actions)
  const canTakeAction = !viewMode;
  // Legacy alias for compatibility
  const isDesignMode = isDraft && !viewMode;

  // Helper: display name for a reviewer (normalize multiple possible fields)
  const getReviewerDisplayName = (r: any) => {
    if (!r) return 'Unknown';
    const full = r.full_name || r.name || r.reviewer_name || r.reviewer_full_name || r.user?.full_name || undefined;
    const first = r.first_name || r.user?.first_name || undefined;
    const last = r.last_name || r.user?.last_name || undefined;
    if (full) return String(full);
    if (first || last) return `${first || ''} ${last || ''}`.trim();
    if (r.email) return String(r.email).split('@')[0];
    return 'Unknown';
  };

  const getReviewerAssignedDate = (r: any) => {
    return r?.assigned_at || r?.assigned_on || r?.invited_at || r?.invited_on || r?.created_at || null;
  };

  // Use centralized participant filtering - use localParticipants for fresh data
  const participants = localParticipants;
  const participantCounts = countParticipantsByStatus(participants);
  const approvedParticipants = filterParticipantsByStatus(participants, 'approved');
  const quizCompletedParticipants = filterParticipantsByStatus(participants, 'quiz_completed');
  const activeParticipants = filterParticipantsByStatus(participants, 'active');
  const completedParticipants = filterParticipantsByStatus(participants, 'completed');
  const invitedParticipants = filterParticipantsByStatus(participants, 'invited');
  const rejectedParticipants = filterParticipantsByStatus(participants, 'rejected');
  const hasApprovedParticipants = approvedParticipants.length > 0;
  const totalParticipants = participants.length;
  
  // Check min_participants requirement for Start Study
  const minParticipants = study.min_participants || 1;
  const meetsMinParticipants = approvedParticipants.length >= minParticipants;
  const canStartStudy = hasApprovedParticipants && meetsMinParticipants;

  // Fetch participants for the study
  const fetchStudyParticipants = useCallback(async () => {
    setLoadingParticipants(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/participants/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        // Map enrollment_status to match our Participant type
        const mappedParticipants = (Array.isArray(data) ? data : []).map((p: any) => ({
          ...p,
          enrollment_status: p.enrollment_status || 'invited',
        }));
        setLocalParticipants(mappedParticipants);
      }
    } catch (e) {
      console.error('Failed to fetch study participants:', e);
    } finally {
      setLoadingParticipants(false);
    }
  }, [study.id]);

  // Fetch artifacts for the study
  const fetchStudyArtifacts = useCallback(async () => {
    setLoadingArtifacts(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/artifacts/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setStudyArtifacts(data.artifacts || data || []);
      }
    } catch (e) {
      console.error('Failed to fetch study artifacts:', e);
    } finally {
      setLoadingArtifacts(false);
    }
  }, [study.id]);

  // Fetch reviewers for the study
  const fetchStudyReviewers = useCallback(async () => {
    setLoadingReviewers(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/reviewers/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const raw = data.reviewers || [];
        // Normalize reviewer objects so UI has predictable fields
        const normalized = (Array.isArray(raw) ? raw : []).map((r: any) => {
          const email = r.email || r.user?.email || r.reviewer_email || r.contact_email || '';
          const fullName = r.full_name || r.name || r.user?.full_name || r.reviewer_name || '';
          const first = r.first_name || r.user?.first_name || (fullName ? String(fullName).split(' ')[0] : undefined) || undefined;
          const last = r.last_name || r.user?.last_name || (fullName ? String(fullName).split(' ').slice(1).join(' ') : undefined) || undefined;

          return {
            ...r,
            email,
            full_name: fullName || undefined,
            first_name: first,
            last_name: last,
          };
        });

        setStudyReviewers(normalized);
      }
    } catch (e) {
      console.error('Failed to fetch study reviewers:', e);
    } finally {
      setLoadingReviewers(false);
    }
  }, [study.id]);

  // Fetch evaluation reviews (completed reviews by reviewers)
  const fetchEvaluationReviews = useCallback(async () => {
    setLoadingEvaluationReviews(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const raw = data.reviews || [];
        // Normalize reviews so UI can rely on participant_name and reviewer_name
        const normalized = (Array.isArray(raw) ? raw : []).map((r: any) => {
          const participantName = r.participant_name || r.participant_full_name || r.participant?.full_name ||
            (r.participant?.first_name || r.participant?.last_name ? `${r.participant?.first_name || ''} ${r.participant?.last_name || ''}`.trim() : undefined) ||
            r.participant?.email || r.participant_email || r.participant?.user?.email || r.participant?.name || undefined;

          const reviewerName = r.reviewer_name || r.reviewer_full_name || r.reviewer?.full_name ||
            (r.reviewer?.first_name || r.reviewer?.last_name ? `${r.reviewer?.first_name || ''} ${r.reviewer?.last_name || ''}`.trim() : undefined) ||
            r.reviewer?.email || r.reviewer_email || r.reviewer?.user?.email || undefined;

          return {
            ...r,
            participant_name: participantName || undefined,
            reviewer_name: reviewerName || undefined,
          };
        });

        setEvaluationReviews(normalized);
      }
    } catch (e) {
      console.error('Failed to fetch evaluation reviews:', e);
    } finally {
      setLoadingEvaluationReviews(false);
    }
  }, [study.id]);

  // Fetch evaluation details (participant work + reviewer results)
  const fetchEvaluationDetails = useCallback(async (evaluationId: number) => {
    setLoadingEvaluationDetails(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/reviewer/evaluations/${evaluationId}/details/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        
        // Keep question_responses as dict (like ReviewerEvaluationViewer expects)
        // Don't transform - we'll access it directly using rating_criteria
        
        setEvaluationDetails(data);
        
        // Load artifact content for PDFs
        if (data.artifacts && data.artifacts.length > 0) {
          // Select first artifact by default
          setSelectedEvaluationArtifactId(data.artifacts[0].id);
          // Load content for all artifacts
          data.artifacts.forEach((artifact: any) => {
            loadEvaluationArtifactContent(artifact);
          });
        }
      } else {
        showToast('Failed to load evaluation details', 'error');
      }
    } catch (e) {
      console.error('Failed to fetch evaluation details:', e);
      showToast('Error loading evaluation details', 'error');
    } finally {
      setLoadingEvaluationDetails(false);
    }
  }, [showToast]);

  // Load artifact content for evaluation details viewer
  const loadEvaluationArtifactContent = async (artifact: any) => {
    if (evaluationArtifactContents[artifact.id] !== undefined) return;

    try {
      const token = getAuthToken();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';

      // For PDF files
      if (fileExt === 'pdf' || artifact.mime_type?.includes('pdf')) {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: token ? { 'X-User-Id': token } : {},
        });
        if (res.ok) {
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          setEvaluationArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        } else {
          setEvaluationArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        }
        return;
      }

      // For images
      if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt)) {
        setEvaluationArtifactContents(prev => ({ ...prev, [artifact.id]: 'IMAGE_FILE' }));
        return;
      }

      // For text-based files
      const textExtensions = ['txt', 'md', 'json', 'xml', 'html', 'css', 'js', 'ts', 'tsx', 'jsx', 'py', 'java', 'cpp', 'c', 'h'];
      if (textExtensions.includes(fileExt)) {
        const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
          headers: token ? { 'X-User-Id': token } : {},
        });
        if (res.ok) {
          const text = await res.text();
          setEvaluationArtifactContents(prev => ({ ...prev, [artifact.id]: text }));
        } else {
          setEvaluationArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        }
      } else {
        setEvaluationArtifactContents(prev => ({ ...prev, [artifact.id]: 'UNSUPPORTED_FILE_TYPE' }));
      }
    } catch (err) {
      console.error('Error loading artifact content:', err);
      setEvaluationArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
    }
  };

  // Get artifact annotations for a specific artifact from evaluation details
  const getEvaluationArtifactAnnotations = (artifactId: number) => {
    return evaluationDetails?.participant_work?.artifact_annotations?.filter(
      (a: any) => a.artifact_id === artifactId
    ) || [];
  };

  // Fetch monitor progress data for active/in_progress/paused studies
  const fetchMonitorProgress = useCallback(async () => {
    if (!isRunning && !isPaused && !isCompleted) return;
    
    setLoadingMonitor(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/progress/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setMonitorData({
          participants: data.participants || [],
          completionPercentage: data.summary?.completion_percentage || 0,
        });
      }
    } catch (e) {
      console.error('Failed to fetch monitor progress:', e);
    } finally {
      setLoadingMonitor(false);
    }
  }, [study.id, isRunning, isPaused, isCompleted]);

  // Fetch participants on mount
  useEffect(() => {
    fetchStudyParticipants();
  }, [fetchStudyParticipants]);

  useEffect(() => {
    fetchStudyArtifacts();
  }, [fetchStudyArtifacts]);

  useEffect(() => {
    fetchMonitorProgress();
  }, [fetchMonitorProgress]);

  useEffect(() => {
    fetchStudyReviewers();
  }, [fetchStudyReviewers]);

  useEffect(() => {
    fetchEvaluationReviews();
  }, [fetchEvaluationReviews]);

  // ============================================================================
  // Participant Action Handlers
  // ============================================================================

  /**
   * Approve a participant - immediate action, no confirmation needed
   */
  const handleApproveParticipant = async (participantId: number | string) => {
    setActionLoading(participantId);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/participants/${participantId}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
      });
      
      if (res.ok) {
        showToast('Participant approved successfully', 'success');
        // Refresh participants list
        await fetchStudyParticipants();
        // Trigger study refresh to update participant list
        if (onStudyStatusChanged) {
          onStudyStatusChanged(study.status || 'active');
        }
      } else {
        const error = await res.json();
        console.error('Failed to approve participant:', error.detail || error.message);
        showToast(`Failed to approve: ${error.detail || 'Unknown error'}`, 'error');
      }
    } catch (e) {
      console.error('Error approving participant:', e);
      showToast('Failed to approve participant. Please try again.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  /**
   * Open rejection confirmation modal
   */
  const handleRejectParticipant = (participantId: number | string, participantName: string) => {
    setRejectingParticipantId(participantId);
    setRejectingParticipantName(participantName);
    setRejectionReason('');
    setRejectModalOpen(true);
  };

  /**
   * Confirm rejection with optional reason
   */
  const confirmRejectParticipant = async () => {
    if (!rejectingParticipantId) return;
    
    setActionLoading(rejectingParticipantId);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/participants/${rejectingParticipantId}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({ reason: rejectionReason || undefined }),
      });
      
      if (res.ok) {
        setRejectModalOpen(false);
        setRejectingParticipantId(null);
        setRejectionReason('');
        showToast('Participant rejected', 'info');
        // Refresh participants list
        await fetchStudyParticipants();
        // Trigger study refresh to update participant list
        if (onStudyStatusChanged) {
          onStudyStatusChanged(study.status || 'active');
        }
      } else {
        const error = await res.json();
        console.error('Failed to reject participant:', error.detail || error.message);
        showToast(`Failed to reject: ${error.detail || 'Unknown error'}`, 'error');
      }
    } catch (e) {
      console.error('Error rejecting participant:', e);
      showToast('Failed to reject participant. Please try again.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  /**
   * Batch approve all participants who passed the quiz threshold
   */
  const handleApproveAllPassing = async () => {
    const passingThreshold = study.activeQuiz?.passing_threshold || 70;
    const passingParticipants = quizCompletedParticipants.filter(
      p => (p.quiz_score || 0) >= passingThreshold
    );
    
    if (passingParticipants.length === 0) {
      showToast('No participants meet the passing threshold for approval.', 'info');
      return;
    }
    
    if (!confirm(`Approve ${passingParticipants.length} participant(s) who scored ≥${passingThreshold}%?`)) {
      return;
    }
    
    setBatchApprovalProgress({ current: 0, total: passingParticipants.length });
    
    let successCount = 0;
    let failCount = 0;
    
    for (let i = 0; i < passingParticipants.length; i++) {
      const participant = passingParticipants[i];
      setBatchApprovalProgress({ current: i + 1, total: passingParticipants.length });
      
      try {
        const token = getAuthToken();
        const res = await fetch(`${API}/api/studies/${study.id}/participants/${participant.id}/approve`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'X-User-Id': token } : {}),
          },
        });
        
        if (res.ok) {
          successCount++;
        } else {
          failCount++;
        }
      } catch (e) {
        failCount++;
      }
    }
    
    setBatchApprovalProgress(null);
    
    // Show summary with toast
    if (failCount > 0) {
      showToast(`Approved ${successCount} participant(s). ${failCount} failed.`, 'error');
    } else {
      showToast(`Successfully approved ${successCount} participant(s)!`, 'success');
    }
    
    // Refresh participants list
    await fetchStudyParticipants();
    
    // Trigger study refresh
    if (onStudyStatusChanged) {
      onStudyStatusChanged(study.status || 'active');
    }
  };

  // Check readiness for activation
  const readinessChecks = {
    hasTasks: (study.tasks?.length || study.task_count || 0) > 0,
    hasQuiz: study.hasQuiz && study.activeQuiz,
    hasDescription: !!study.description,
  };
  const isReadyToActivate = readinessChecks.hasTasks && readinessChecks.hasQuiz;

  // Calculate completion percentage for in_progress studies
  const completionPercentage = isInProgress && activeParticipants.length > 0
    ? Math.round((completedParticipants.length / activeParticipants.length) * 100)
    : 0;

  // Build navigation items based on study status
  const buildNavItems = (): NavItem[] => {
    const items: NavItem[] = [];

    // In viewMode, show all main sections regardless of status (read-only view)
    if (viewMode) {
      // Overview for view mode
      items.push({
        id: 'overview',
        label: 'Overview',
        icon: '📋',
        type: 'item',
        badge: { text: 'View Only', color: 'var(--muted)' }
      });
      items.push(
        {
          id: 'tasks',
          label: 'Evaluation Tasks',
          icon: '📝',
          type: 'item',
          count: study.tasks?.length || study.task_count || 0,
        },
        {
          id: 'artifacts',
          label: 'Artifacts',
          icon: '📁',
          type: 'item',
          count: studyArtifacts.length,
        },
        {
          id: 'quiz',
          label: 'Screening Quiz',
          icon: '❓',
          type: 'item',
          badge: study.hasQuiz ? { text: 'Set', color: 'var(--primary)' } : { text: 'Not Set', color: 'var(--muted)' },
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: study.participants?.length || 0,
        },
        {
          id: 'reviews',
          label: 'Reviews',
          icon: '👨‍🏫',
          type: 'item',
          count: studyReviewers.length,
        },
        {
          id: 'settings',
          label: 'Study Settings',
          icon: '⚙️',
          type: 'item',
        }
      );
      return items;
    }

    // Draft: Show all editable sections
    if (isDraft) {
      items.push(
        {
          id: 'overview',
          label: 'Overview',
          icon: '📋',
          type: 'item',
          badge: !isReadyToActivate ? { text: 'Setup', color: 'var(--warning)' } : { text: 'Ready', color: 'var(--primary)' },
        },
        {
          id: 'tasks',
          label: 'Evaluation Tasks',
          icon: '📝',
          type: 'item',
          count: study.tasks?.length || study.task_count || 0,
          badge: !readinessChecks.hasTasks ? { text: 'Required', color: 'var(--danger)' } : undefined,
        },
        {
          id: 'artifacts',
          label: 'Artifacts',
          icon: '📁',
          type: 'item',
          count: studyArtifacts.length,
        },
        {
          id: 'quiz',
          label: 'Screening Quiz',
          icon: '❓',
          type: 'item',
          badge: study.hasQuiz ? { text: 'Set', color: 'var(--primary)' } : { text: 'Required', color: 'var(--danger)' },
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: study.participants?.length || 0,
        },
        {
          id: 'reviews',
          label: 'Reviews',
          icon: '👨‍🏫',
          type: 'item',
          count: studyReviewers.length,
          badge: studyReviewers.length === 0 ? { text: 'Invite', color: 'var(--primary)' } : undefined,
        },
        {
          id: 'settings',
          label: 'Study Settings',
          icon: '⚙️',
          type: 'item',
        }
      );
    }

    // Active: Simplified unified participants navigation
    if (isActive) {
      items.push(
        {
          id: 'overview',
          label: 'Overview',
          icon: '📋',
          type: 'item',
          badge: { text: 'Recruiting', color: 'var(--success)' },
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: localParticipants.length,
          badge: quizCompletedParticipants.length > 0 
            ? { text: `${quizCompletedParticipants.length} pending`, color: 'var(--warning)' } 
            : canStartStudy 
              ? { text: 'Ready', color: 'var(--primary)' } 
              : undefined,
        },
        {
          id: 'monitor',
          label: 'Monitor Progress',
          icon: '📈',
          type: 'item',
        },
        {
          id: 'info',
          label: 'Study Info',
          icon: 'ℹ️',
          type: 'item',
        }
      );
    }

    // In Progress: Progress monitoring navigation
    if (isInProgress) {
      items.push(
        {
          id: 'overview',
          label: 'Overview',
          icon: '📋',
          type: 'item',
        },
        {
          id: 'monitor',
          label: 'Monitor Progress',
          icon: '📈',
          type: 'item',
          badge: { text: `${monitorData ? Math.round(monitorData.completionPercentage) : completionPercentage}%`, color: (monitorData?.completionPercentage || completionPercentage) >= 75 ? 'var(--primary)' : (monitorData?.completionPercentage || completionPercentage) >= 50 ? 'var(--warning)' : 'var(--primary)' },
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: activeParticipants.length,
        },
        {
          id: 'info',
          label: 'Study Info',
          icon: 'ℹ️',
          type: 'item',
        }
      );
    }

    // Paused: Show status and resume options
    if (isPaused) {
      items.push(
        {
          id: 'overview',
          label: 'Pause Status',
          icon: '⏸️',
          type: 'item',
        },
        {
          id: 'monitor',
          label: 'Monitor Progress',
          icon: '📈',
          type: 'item',
          badge: monitorData ? { text: `${Math.round(monitorData.completionPercentage)}%`, color: 'var(--warning)' } : undefined,
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: study.participants?.length || 0,
        },
        {
          id: 'info',
          label: 'Study Info',
          icon: 'ℹ️',
          type: 'item',
        }
      );
    }

    // Completed: Results navigation
    if (isCompleted) {
      items.push(
        {
          id: 'overview',
          label: 'Results Summary',
          icon: '📊',
          type: 'item',
        },
        {
          id: 'monitor',
          label: 'Final Progress',
          icon: '📈',
          type: 'item',
          badge: monitorData ? { text: `${Math.round(monitorData.completionPercentage)}%`, color: 'var(--primary)' } : undefined,
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: completedParticipants.length,
        },
        {
          id: 'info',
          label: 'Study Info',
          icon: 'ℹ️',
          type: 'item',
        }
      );
    }

    // Archived: Read-only summary
    if (isArchived) {
      items.push(
        {
          id: 'summary',
          label: 'Summary',
          icon: '📋',
          type: 'item',
        },
        {
          id: 'monitor',
          label: 'Final Progress',
          icon: '📈',
          type: 'item',
        },
        {
          id: 'info',
          label: 'Study Info',
          icon: 'ℹ️',
          type: 'item',
        }
      );
    }

    return items;
  };

  const navItems = buildNavItems();

  // Get status badge styling using centralized utility
  const statusConfig = getStudyStatusConfig(study.status);
  const statusBadge = {
    bg: statusConfig.bg,
    color: statusConfig.color,
    text: statusConfig.label,
    icon: statusConfig.icon,
  };

  // Handle navigation
  const handleNavSelect = (itemId: string) => {
    if (itemId === 'refresh') {
      // Refresh all study data
      fetchStudyArtifacts();
      fetchStudyParticipants();
      fetchMonitorProgress();
      fetchEvaluationReviews();
      fetchStudyReviewers();
      return;
    }
    setActiveSection(itemId);
  };

  // Render Overview section with readiness checklist
  const renderOverview = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Status and Info */}
      <div style={{ 
        background: 'var(--panel-bg)', 
        borderRadius: 12, 
        padding: 24, 
        border: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <span style={{ 
              padding: '6px 12px', 
              borderRadius: 20, 
              background: statusBadge.bg, 
              color: statusBadge.color,
              fontSize: 13,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}>
              {statusBadge.icon} {statusBadge.text}
            </span>
            {isDesignMode && (
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                Configure your study before activation
              </span>
            )}
          </div>
          <p style={{ color: 'var(--text)', lineHeight: 1.6, margin: 0 }}>
            {study.description || 'No description provided.'}
          </p>
        </div>
        {(isActive || isInProgress) && (
          <button
            onClick={() => setActiveSection('monitor')}
            style={{
              padding: '10px 20px',
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            📊 View Progress
          </button>
        )}
      </div>

      {/* Quick Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
        <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
            {study.tasks?.length || study.task_count || 0}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Evaluation Tasks</div>
        </div>
        <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
            {study.hasQuiz ? '1' : '0'}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Main Quiz</div>
        </div>
        <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
            {studyArtifacts.length}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Artifacts</div>
        </div>
        <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>
            {study.participants?.length || 0}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Participants</div>
        </div>
      </div>

      {/* Readiness Checklist - Only show in design mode */}
      {isDesignMode && (
        <div style={{ 
          background: 'var(--panel-bg)', 
          borderRadius: 12, 
          padding: 24, 
          border: '1px solid var(--border)' 
        }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700 }}>
            📋 Activation Readiness
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ 
                width: 24, 
                height: 24, 
                borderRadius: '50%', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                background: readinessChecks.hasTasks ? 'var(--info-bg)' : 'var(--danger-bg)',
                color: readinessChecks.hasTasks ? 'var(--primary-text)' : 'var(--danger-text)',
                fontSize: 14
              }}>
                {readinessChecks.hasTasks ? '✓' : '!'}
              </span>
              <span style={{ 
                color: readinessChecks.hasTasks ? 'var(--text)' : 'var(--danger-text)',
                fontWeight: readinessChecks.hasTasks ? 400 : 600
              }}>
                At least one evaluation task created
              </span>
              {!readinessChecks.hasTasks && (
                <button
                  onClick={onAddTask}
                  style={{
                    marginLeft: 'auto',
                    padding: '4px 12px',
                    background: 'var(--accent)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  + Add Task
                </button>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ 
                width: 24, 
                height: 24, 
                borderRadius: '50%', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                background: readinessChecks.hasQuiz ? 'var(--info-bg)' : 'var(--danger-bg)',
                color: readinessChecks.hasQuiz ? 'var(--primary-text)' : 'var(--danger-text)',
                fontSize: 14
              }}>
                {readinessChecks.hasQuiz ? '✓' : '!'}
              </span>
              <span style={{ 
                color: readinessChecks.hasQuiz ? 'var(--text)' : 'var(--danger-text)',
                fontWeight: readinessChecks.hasQuiz ? 400 : 600
              }}>
                Main quiz assigned for participant screening
              </span>
              {!readinessChecks.hasQuiz && (
                <button
                  onClick={onCreateQuiz}
                  style={{
                    marginLeft: 'auto',
                    padding: '4px 12px',
                    background: 'var(--primary)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  Set Quiz
                </button>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ 
                width: 24, 
                height: 24, 
                borderRadius: '50%', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                background: readinessChecks.hasDescription ? 'var(--info-bg)' : 'var(--warning-bg)',
                color: readinessChecks.hasDescription ? 'var(--primary-text)' : 'var(--warning-text)',
                fontSize: 14
              }}>
                {readinessChecks.hasDescription ? '✓' : '~'}
              </span>
              <span style={{ color: 'var(--text)' }}>
                Study description provided {!readinessChecks.hasDescription && '(optional)'}
              </span>
            </div>
          </div>

          {/* Activate Button - only show when can take action */}
          {canTakeAction && (
            <div style={{ marginTop: 20, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
              <button
                onClick={onActivateStudy}
                disabled={!isReadyToActivate}
                style={{
                  padding: '12px 24px',
                  background: isReadyToActivate ? 'var(--primary)' : 'var(--disabled-bg)',
                  color: isReadyToActivate ? 'white' : 'var(--muted)',
                  border: 'none',
                  borderRadius: 8,
                  cursor: isReadyToActivate ? 'pointer' : 'not-allowed',
                  fontWeight: 700,
                  fontSize: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                🚀 Open for Recruitment
              </button>
              {!isReadyToActivate && (
                <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                  Complete all required items above to activate your study
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Study Notice with Actions */}
      {isActive && (
        <div style={{ 
          background: 'var(--info-bg)', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid var(--success-border)' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>🟢</span>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--primary-text)' }}>Study is Active - Recruiting</div>
              <div style={{ fontSize: 13, color: 'var(--primary-text)' }}>
                Invite participants, they will take the quiz. Review their scores and approve or reject them.
                Once you have approved participants, you can start the study.
              </div>
            </div>
          </div>
          
          {/* Participant Summary */}
          <div style={{ 
            background: 'rgba(255,255,255,0.7)', 
            borderRadius: 8, 
            padding: 12, 
            marginBottom: 16,
            display: 'flex',
            gap: 20,
            flexWrap: 'wrap'
          }}>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary-text)' }}>{quizCompletedParticipants.length}</div>
              <div style={{ fontSize: 12, color: 'var(--primary-text)' }}>Awaiting Approval</div>
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary-text)' }}>{approvedParticipants.length}</div>
              <div style={{ fontSize: 12, color: 'var(--primary-text)' }}>Approved</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {/* Start Study Button - Only show when there are enough approved participants and can take action */}
            {canTakeAction && onStartStudy && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <button
                  onClick={() => setShowStartConfirmModal(true)}
                  disabled={!canStartStudy}
                  style={{
                    padding: '10px 20px',
                    background: canStartStudy ? 'var(--primary-dark)' : 'var(--muted)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 6,
                    cursor: canStartStudy ? 'pointer' : 'not-allowed',
                    fontWeight: 700,
                    fontSize: 14,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                  title={!canStartStudy 
                    ? `Need at least ${minParticipants} approved participants (have ${approvedParticipants.length})` 
                    : 'Begin the evaluation phase'}
                >
                  🚀 Start Study
                </button>
                {!canStartStudy && (
                  <span style={{ fontSize: 11, color: 'var(--danger)' }}>
                    {approvedParticipants.length}/{minParticipants} minimum participants
                  </span>
                )}
              </div>
            )}
            {canTakeAction && (
              <button
                onClick={() => setActiveSection('monitor')}
                style={{
                  padding: '8px 16px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                📊 View Progress
              </button>
            )}
            {canTakeAction && onPauseStudy && (
              <button
                onClick={onPauseStudy}
                style={{
                  padding: '8px 16px',
                  background: 'var(--warning)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                ⏸️ Pause Study
              </button>
            )}
          </div>
        </div>
      )}

      {/* In Progress Study Notice */}
      {isInProgress && (
        <div style={{ 
          background: 'var(--info-bg)', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid var(--primary-border)' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>🔄</span>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--primary-text)' }}>Study In Progress</div>
              <div style={{ fontSize: 13, color: 'var(--primary-text)' }}>
                Participants are actively completing evaluation tasks. Monitor progress from the dashboard.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => setActiveSection('monitor')}
              style={{
                padding: '8px 16px',
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              📊 View Progress
            </button>
            {canTakeAction && onPauseStudy && (
              <button
                onClick={onPauseStudy}
                style={{
                  padding: '8px 16px',
                  background: 'var(--warning)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                ⏸️ Pause Study
              </button>
            )}
            {canTakeAction && onCompleteStudy && (
              <button
                onClick={onCompleteStudy}
                style={{
                  padding: '8px 16px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                ✅ Complete Study
              </button>
            )}
          </div>
        </div>
      )}

      {/* Paused Study Notice with Actions */}
      {study.status === 'paused' && (
        <div style={{ 
          background: 'var(--warning-bg)', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid var(--warning)' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>⏸️</span>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--warning-text)' }}>Study is Paused</div>
              <div style={{ fontSize: 13, color: 'var(--warning-text)' }}>
                Participant access is temporarily suspended. You can make edits or resume when ready.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {canTakeAction && onResumeStudy && (
              <button
                onClick={onResumeStudy}
                style={{
                  padding: '8px 16px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                ▶️ Resume Study
              </button>
            )}
            {canTakeAction && onCompleteStudy && (
              <button
                onClick={onCompleteStudy}
                style={{
                  padding: '8px 16px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                ✅ Complete Study
              </button>
            )}
          </div>
        </div>
      )}

      {/* Completed Study Notice with Actions */}
      {study.status === 'completed' && (
        <div style={{ 
          background: 'var(--info-bg)', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid var(--primary-border)' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>✅</span>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--primary-text)' }}>Study Completed</div>
              <div style={{ fontSize: 13, color: 'var(--primary-text)' }}>
                This study has been marked as complete. Results can be viewed and exported.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => setActiveSection('monitor')}
              style={{
                padding: '8px 16px',
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              📊 View Results
            </button>
            {canTakeAction && onArchiveStudy && (
              <button
                onClick={onArchiveStudy}
                style={{
                  padding: '8px 16px',
                  background: 'var(--muted)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                📦 Archive Study
              </button>
            )}
            {canTakeAction && onReopenStudy && (
              <button
                onClick={onReopenStudy}
                style={{
                  padding: '8px 16px',
                  background: 'var(--accent)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                🔄 Reopen as Draft
              </button>
            )}
          </div>
        </div>
      )}

      {/* Archived Study Notice */}
      {study.status === 'archived' && (
        <div style={{ 
          background: 'var(--hover-bg)', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid var(--disabled-bg)' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>📦</span>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>Study Archived</div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                This study has been archived. You can reopen it if needed.
              </div>
            </div>
          </div>
          {canTakeAction && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {onReopenStudy && (
                <button
                  onClick={onReopenStudy}
                  style={{
                    padding: '8px 16px',
                    background: 'var(--accent)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: 13,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  🔄 Reopen as Draft
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  // Render Tasks section
  const renderTasks = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            Evaluation Tasks ({study.tasks?.length || study.task_count || 0})
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            {isDesignMode 
              ? 'Define the tasks participants will complete' 
              : 'View the tasks configured for this study'}
          </p>
        </div>
        {isDesignMode && (
          <button
            onClick={onAddTask}
            style={{
              padding: '10px 20px',
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <span>+</span> Add Task
          </button>
        )}
      </div>

      {study.tasks && study.tasks.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {study.tasks.map(t => (
            <div 
              key={t.id} 
              style={{ 
                padding: 20, 
                border: '1px solid var(--border)', 
                borderRadius: 12, 
                background: 'var(--panel-bg)', 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center' 
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 4 }}>{t.title}</div>
                {t.description && (
                  <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 8 }}>
                    {t.description}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
                  {t.task_type && (
                    <span style={{ 
                      padding: '2px 8px', 
                      background: 'var(--bg)', 
                      borderRadius: 4,
                      color: 'var(--muted)'
                    }}>
                      {t.task_type}
                    </span>
                  )}
                  {t.evaluation_method && (
                    <span style={{ 
                      padding: '2px 8px', 
                      background: 'var(--bg)', 
                      borderRadius: 4,
                      color: 'var(--muted)'
                    }}>
                      {t.evaluation_method}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button 
                  onClick={() => onPreviewTask && onPreviewTask(t.id)}
                  style={{ 
                    padding: '8px 14px', 
                    borderRadius: 6, 
                    border: '1px solid var(--border)', 
                    background: 'var(--bg)', 
                    cursor: 'pointer', 
                    fontSize: 13, 
                    fontWeight: 500 
                  }}
                >
                  👁 Preview
                </button>
                {isDesignMode && (
                  <button 
                    onClick={() => onEditTask && onEditTask(t.id)}
                    style={{ 
                      padding: '8px 14px', 
                      borderRadius: 6, 
                      border: 'none', 
                      background: 'var(--accent)', 
                      color: 'white',
                      cursor: 'pointer', 
                      fontSize: 13, 
                      fontWeight: 500 
                    }}
                  >
                    ✏️ Edit
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ 
          textAlign: 'center', 
          padding: 60, 
          color: 'var(--muted)', 
          background: 'var(--panel-bg)', 
          borderRadius: 12, 
          border: '2px dashed var(--border)' 
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
          <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 8 }}>No tasks created yet</div>
          <div style={{ fontSize: 14, marginBottom: 20 }}>
            Create evaluation tasks to define what participants will do
          </div>
          {isDesignMode && (
            <button
              onClick={onAddTask}
              style={{
                padding: '12px 24px',
                background: 'var(--accent)',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              + Create First Task
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Render Artifacts section
  const renderArtifacts = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            Study Artifacts ({studyArtifacts.length})
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            Files and materials used in evaluation tasks
          </p>
        </div>
      </div>

      {loadingArtifacts ? (
        <div style={{ textAlign: 'center', padding: 40 }}>Loading artifacts...</div>
      ) : studyArtifacts.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 16 }}>
          {studyArtifacts.map(artifact => (
            <div 
              key={artifact.id}
              style={{ 
                padding: 16, 
                border: '1px solid var(--border)', 
                borderRadius: 12, 
                background: 'var(--panel-bg)' 
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <span style={{ fontSize: 24 }}>📄</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ 
                    fontWeight: 600, 
                    overflow: 'hidden', 
                    textOverflow: 'ellipsis', 
                    whiteSpace: 'nowrap' 
                  }}>
                    {artifact.title || artifact.name || artifact.filename || 'Unnamed'}
                  </div>
                  {artifact.type && (
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{artifact.type}</div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => onPreviewArtifact && onPreviewArtifact(artifact)}
                  style={{
                    flex: 1,
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    cursor: 'pointer',
                    fontSize: 12
                  }}
                >
                  Preview
                </button>
                <button
                  onClick={() => onDownloadArtifact && onDownloadArtifact(artifact)}
                  style={{
                    flex: 1,
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    cursor: 'pointer',
                    fontSize: 12
                  }}
                >
                  Download
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ 
          textAlign: 'center', 
          padding: 60, 
          color: 'var(--muted)', 
          background: 'var(--panel-bg)', 
          borderRadius: 12, 
          border: '2px dashed var(--border)' 
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📁</div>
          <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 8 }}>No artifacts linked</div>
          <div style={{ fontSize: 14 }}>
            Artifacts are added when you create evaluation tasks
          </div>
        </div>
      )}
    </div>
  );

  // Render Quiz section
  const renderQuiz = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Main Quiz</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            Screening quiz for participant enrollment
          </p>
        </div>
        {isDesignMode && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={onCreateQuiz}
              style={{
                padding: '10px 20px',
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              {study.hasQuiz ? '✏️ Change Quiz' : '+ Set Quiz'}
            </button>
          </div>
        )}
      </div>

      {study.hasQuiz && study.activeQuiz ? (
        <div style={{ 
          padding: 24, 
          border: '2px solid var(--primary)', 
          borderRadius: 12, 
          background: 'var(--primary-bg)' 
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div style={{ 
                width: 56, 
                height: 56, 
                borderRadius: 12, 
                background: 'var(--primary)', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                fontSize: 28
              }}>
                📝
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 20, color: 'var(--primary-text)', marginBottom: 4 }}>
                  {study.activeQuiz.title}
                </div>
                <div style={{ fontSize: 14, color: 'var(--primary-text)' }}>
                  {study.activeQuiz.description || 'No description provided.'}
                </div>
              </div>
            </div>
            <button
              onClick={onViewQuiz}
              style={{
                padding: '8px 16px',
                background: 'var(--panel-bg)',
                color: 'var(--primary-text)',
                border: '1px solid var(--info-bg)',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 13
              }}
            >
              View Details
            </button>
          </div>
          
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(3, 1fr)', 
            gap: 20, 
            marginTop: 20, 
            paddingTop: 20, 
            borderTop: '1px solid var(--info-bg)' 
          }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--primary-light)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>
                Questions
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary-text)' }}>
                {study.activeQuiz.question_count || 0}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--primary-light)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>
                Time Limit
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary-text)' }}>
                {study.activeQuiz.time_limit_minutes ? `${study.activeQuiz.time_limit_minutes}m` : 'None'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--primary-light)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>
                Passing Score
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary-text)' }}>
                {study.activeQuiz.passing_threshold ? `${study.activeQuiz.passing_threshold}%` : 'None'}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ 
          textAlign: 'center', 
          padding: 60, 
          color: 'var(--muted)', 
          background: 'var(--panel-bg)', 
          borderRadius: 12, 
          border: '2px dashed var(--primary)' 
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>❓</div>
          <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 8, color: 'var(--primary-text)' }}>
            No main quiz assigned
          </div>
          <div style={{ fontSize: 14, marginBottom: 20 }}>
            A quiz is required for screening participants
          </div>
          {isDesignMode && (
            <button
              onClick={onCreateQuiz}
              style={{
                padding: '12px 24px',
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              + Select or Create Quiz
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Render Reviewers section (similar to Participants)
  const renderReviewers = () => {
    const getReviewerStatusBadge = (status?: string) => {
      switch (status) {
        case 'accepted':
          return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Accepted' };
        case 'pending':
          return { bg: 'var(--warning-bg)', color: 'var(--warning-text)', text: 'Pending' };
        case 'invited':
          return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Invited' };
        case 'active':
          return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Active' };
        case 'declined':
          return { bg: 'var(--danger-bg)', color: 'var(--danger-text)', text: 'Declined' };
        default:
          return { bg: 'var(--hover-bg)', color: 'var(--text-secondary)', text: status || 'Unknown' };
      }
    };

    const activeReviewers = studyReviewers.filter(r => r.status === 'active' || r.status === 'accepted');
    const pendingReviewers = studyReviewers.filter(r => r.status === 'pending' || r.status === 'invited');

    return (
      <div style={{ padding: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 600, color: 'var(--text)' }}>Reviewers</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
              Manage reviewers who will evaluate participant submissions
            </p>
          </div>
          <button
            onClick={() => setShowReviewerInvitePanel(true)}
            style={{
              padding: '10px 20px',
              background: 'linear-gradient(135deg, var(--primary), var(--primary-dark))',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <span style={{ fontSize: 18 }}>+</span>
            Invite Reviewers
          </button>
        </div>

        {/* Stats Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
          <div style={{ 
            padding: 20, 
            background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(59, 130, 246, 0.1))',
            borderRadius: 12,
            border: '1px solid rgba(59, 130, 246, 0.2)'
          }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary)' }}>{studyReviewers.length}</div>
            <div style={{ fontSize: 14, color: 'var(--muted)' }}>Total Reviewers</div>
          </div>
          <div style={{ 
            padding: 20, 
            background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(5, 150, 105, 0.1))',
            borderRadius: 12,
            border: '1px solid rgba(59, 130, 246, 0.2)'
          }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary)' }}>{activeReviewers.length}</div>
            <div style={{ fontSize: 14, color: 'var(--muted)' }}>Active Reviewers</div>
          </div>
          <div style={{ 
            padding: 20, 
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(217, 119, 6, 0.1))',
            borderRadius: 12,
            border: '1px solid rgba(245, 158, 11, 0.2)'
          }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--warning)' }}>{pendingReviewers.length}</div>
            <div style={{ fontSize: 14, color: 'var(--muted)' }}>Pending Invites</div>
          </div>
        </div>

        {/* Reviewers Table */}
        {loadingReviewers ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
            Loading reviewers...
          </div>
        ) : studyReviewers.length === 0 ? (
          <div style={{ 
            textAlign: 'center', 
            padding: 60, 
            background: 'var(--card-bg)',
            borderRadius: 12,
            border: '2px dashed var(--border)'
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>👥</div>
            <h3 style={{ margin: '0 0 8px', color: 'var(--text)' }}>No Reviewers Yet</h3>
            <p style={{ margin: '0 0 20px', color: 'var(--muted)' }}>
              Invite reviewers to evaluate participant submissions
            </p>
            <button
              onClick={() => setShowReviewerInvitePanel(true)}
              style={{
                padding: '12px 24px',
                background: 'linear-gradient(135deg, var(--primary), var(--primary-dark))',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 500
              }}
            >
              + Invite Reviewers
            </button>
          </div>
        ) : (
          <div style={{ 
            background: 'var(--card-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            overflow: 'hidden'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'rgba(59, 130, 246, 0.05)' }}>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 600, color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>Reviewer</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 600, color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>Email</th>
                  <th style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 600, color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>Status</th>
                  <th style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 600, color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>Assigned Tasks</th>
                  <th style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 600, color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>Completed</th>
                  <th style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 600, color: 'var(--text)', borderBottom: '1px solid var(--border)' }}>Invited On</th>
                </tr>
              </thead>
              <tbody>
                {studyReviewers.map((reviewer, index) => {
                  const badge = getReviewerStatusBadge(reviewer.status);
                  return (
                    <tr 
                      key={reviewer.user_id || index}
                      style={{ 
                        borderBottom: index < studyReviewers.length - 1 ? '1px solid var(--border)' : 'none',
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.03)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, var(--primary), var(--primary-dark))',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'white',
                            fontWeight: 600,
                            fontSize: 14
                          }}>
                            {(reviewer.first_name?.[0] || reviewer.email?.[0] || 'R').toUpperCase()}
                          </div>
                          <span style={{ fontWeight: 500, color: 'var(--text)' }}>
                            {reviewer.first_name && reviewer.last_name 
                              ? `${reviewer.first_name} ${reviewer.last_name}`
                              : reviewer.email?.split('@')[0] || 'Reviewer'}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '14px 16px', color: 'var(--muted)', fontSize: 14 }}>
                        {reviewer.email || '-'}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                        <span style={{
                          padding: '4px 12px',
                          background: badge.bg,
                          color: badge.color,
                          borderRadius: 20,
                          fontSize: 12,
                          fontWeight: 500
                        }}>
                          {badge.text}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 500, color: 'var(--text)' }}>
                        {reviewer.assigned_tasks || 0}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 500, color: 'var(--primary)' }}>
                        {reviewer.completed_tasks || 0}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
                        {reviewer.invited_at 
                          ? new Date(reviewer.invited_at).toLocaleDateString()
                          : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  // Render Evaluation Reviews section (completed reviews by reviewers)
  const renderEvaluationReviews = () => {
    if (loadingEvaluationReviews) {
      return (
        <div style={{ 
          textAlign: 'center', 
          padding: 60,
          color: 'var(--text)'
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
          <p>Loading evaluation reviews...</p>
        </div>
      );
    }

    return (
      <div style={{ display: 'flex', gap: 24 }}>
        {/* Main Content - Table */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between',
            marginBottom: 24 
          }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 600, color: 'var(--text)' }}>
                Evaluation Reviews
            </h2>
            <p style={{ margin: '8px 0 0', color: 'var(--muted)', fontSize: 14 }}>
              Completed reviews by reviewers on participant submissions
            </p>
          </div>
          <div style={{
            padding: '8px 16px',
            background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
            color: 'white',
            borderRadius: 8,
            fontWeight: 600,
            fontSize: 14
          }}>
            {evaluationReviews.length} Total Reviews
          </div>
        </div>

        {evaluationReviews.length === 0 ? (
          <div style={{ 
            textAlign: 'center', 
            padding: 60, 
            background: 'var(--card-bg)',
            borderRadius: 12,
            border: '2px dashed var(--border)'
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
            <h3 style={{ margin: '0 0 8px', color: 'var(--text)' }}>No Reviews Yet</h3>
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              Completed reviews will appear here once reviewers evaluate participant submissions
            </p>
          </div>
        ) : (
          <div style={{ 
            background: 'var(--card-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            overflow: 'auto'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 1000 }}>
              <thead>
                <tr style={{ background: 'rgba(59, 130, 246, 0.05)' }}>
                  <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '15%' }}>Task</th>
                  <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '13%' }}>Participant</th>
                  <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '13%' }}>Reviewer</th>
                  <th style={{ padding: '12px', textAlign: 'center', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '8%' }}>Quality</th>
                  <th style={{ padding: '12px', textAlign: 'center', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '8%' }}>Consistency</th>
                  <th style={{ padding: '12px', textAlign: 'center', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '10%' }}>Completeness</th>
                  <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '18%' }}>Notes</th>
                  <th style={{ padding: '12px', textAlign: 'center', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '10%' }}>Reviewed</th>
                  <th style={{ padding: '12px', textAlign: 'center', fontWeight: 600, fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', width: '10%' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {evaluationReviews.map((review: any, index: number) => {
                  const getScoreColor = (score: number | null) => {
                    if (!score) return 'var(--muted)';
                    if (score >= 8) return 'var(--success)';
                    if (score >= 6) return 'var(--warning)';
                    return 'var(--danger)';
                  };

                  return (
                    <tr 
                      key={review.id || index}
                      style={{ 
                        borderBottom: index < evaluationReviews.length - 1 ? '1px solid var(--border)' : 'none',
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.03)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--text)' }}>
                          {review.task_title || 'N/A'}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, var(--purple), var(--purple))',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'white',
                            fontWeight: 600,
                            fontSize: 11,
                            flexShrink: 0
                          }}>
                            {(review.participant_name?.[0] || 'P').toUpperCase()}
                          </div>
                          <span style={{ fontSize: 13, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {review.participant_name || 'Unknown'}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, var(--primary), var(--primary-dark))',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'white',
                            fontWeight: 600,
                            fontSize: 11,
                            flexShrink: 0
                          }}>
                            {(review.reviewer_name?.[0] || 'R').toUpperCase()}
                          </div>
                          <span style={{ fontSize: 13, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {review.reviewer_name || 'Unknown'}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <div style={{
                          display: 'inline-block',
                          padding: '3px 10px',
                          borderRadius: 6,
                          background: `${getScoreColor(review.quality_score)}15`,
                          color: getScoreColor(review.quality_score),
                          fontWeight: 600,
                          fontSize: 12
                        }}>
                          {review.quality_score ?? '-'}/10
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <div style={{
                          display: 'inline-block',
                          padding: '3px 10px',
                          borderRadius: 6,
                          background: `${getScoreColor(review.consistency_score)}15`,
                          color: getScoreColor(review.consistency_score),
                          fontWeight: 600,
                          fontSize: 12
                        }}>
                          {review.consistency_score ?? '-'}/10
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <div style={{
                          display: 'inline-block',
                          padding: '3px 10px',
                          borderRadius: 6,
                          background: `${getScoreColor(review.completeness_score)}15`,
                          color: getScoreColor(review.completeness_score),
                          fontWeight: 600,
                          fontSize: 12
                        }}>
                          {review.completeness_score ?? '-'}/10
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div 
                          style={{ 
                            fontSize: 12, 
                            color: 'var(--muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            cursor: review.review_notes ? 'help' : 'default'
                          }}
                          title={review.review_notes || '-'}
                        >
                          {review.review_notes || '-'}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--muted)', fontSize: 12 }}>
                        {review.reviewed_at 
                          ? new Date(review.reviewed_at).toLocaleDateString()
                          : '-'}
                      </td>
                          <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                        <button
                          onClick={() => {
                            // Save last opened study id so the result page can return reliably
                            try {
                              localStorage.setItem('lastOpenedStudyForEval', JSON.stringify({ id: study.id, ts: Date.now() }));
                            } catch (e) {
                              // ignore
                            }
                            // Navigate to dedicated evaluation result page
                            window.open(`/evaluation-result?studyId=${study.id}&evaluationId=${review.evaluation_id}`, '_blank');
                          }}
                          style={{
                            padding: '8px 16px',
                            background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                            color: 'white',
                            border: 'none',
                            borderRadius: 6,
                            cursor: 'pointer',
                            fontSize: 13,
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          👁️ View Result
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        </div>
        {/* End Main Content */}

        {/* Quick Access Panel */}
        {evaluationReviews.length > 0 && (
          <div style={{
            width: 320,
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 16
          }}>
            <div style={{
              background: 'var(--card-bg)',
              borderRadius: 12,
              border: '1px solid var(--border)',
              padding: 20,
              position: 'sticky',
              top: 0
            }}>
              <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                🚀 Quick Access
              </h3>
              
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                maxHeight: 'calc(100vh - 250px)',
                overflowY: 'auto',
                paddingRight: 8
              }}>
                {evaluationReviews.map((review: any, idx: number) => (
                  <button
                    key={review.id || idx}
                    onClick={() => {
                      try {
                        localStorage.setItem('lastOpenedStudyForEval', JSON.stringify({ id: study.id, ts: Date.now() }));
                      } catch (e) {}
                      window.open(`/evaluation-result?studyId=${study.id}&evaluationId=${review.evaluation_id}`, '_blank');
                    }}
                    style={{
                      padding: 12,
                      background: 'var(--panel-bg)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'rgba(59, 130, 246, 0.05)';
                      e.currentTarget.style.borderColor = 'var(--primary)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'var(--panel-bg)';
                      e.currentTarget.style.borderColor = 'var(--border)';
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                      {review.task_title || 'Task'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      👤 {review.participant_name || 'Unknown'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      👁️ {review.reviewer_name || 'Unknown'}
                    </div>
                    <div style={{
                      display: 'flex',
                      gap: 6,
                      marginTop: 4
                    }}>
                      <span style={{
                        fontSize: 10,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: review.quality_score >= 8 ? 'var(--success)15' : review.quality_score >= 6 ? 'var(--warning)15' : 'var(--danger)15',
                        color: review.quality_score >= 8 ? 'var(--success)' : review.quality_score >= 6 ? 'var(--warning)' : 'var(--danger)',
                        fontWeight: 600
                      }}>
                        Q: {review.quality_score || '-'}/10
                      </span>
                      <span style={{
                        fontSize: 10,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: review.consistency_score >= 8 ? 'var(--success)15' : review.consistency_score >= 6 ? 'var(--warning)15' : 'var(--danger)15',
                        color: review.consistency_score >= 8 ? 'var(--success)' : review.consistency_score >= 6 ? 'var(--warning)' : 'var(--danger)',
                        fontWeight: 600
                      }}>
                        C: {review.consistency_score || '-'}/10
                      </span>
                      <span style={{
                        fontSize: 10,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: review.completeness_score >= 8 ? 'var(--success)15' : review.completeness_score >= 6 ? 'var(--warning)15' : 'var(--danger)15',
                        color: review.completeness_score >= 8 ? 'var(--success)' : review.completeness_score >= 6 ? 'var(--warning)' : 'var(--danger)',
                        fontWeight: 600
                      }}>
                        C: {review.completeness_score || '-'}/10
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Render Participants section
  const renderParticipants = () => {
    const getParticipantStatusBadge = (status?: string) => {
      switch (status) {
        case 'active':
          return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Active' };
        case 'approved':
          return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Approved' };
        case 'quiz_completed':
          return { bg: 'var(--warning-bg)', color: 'var(--warning-text)', text: 'Pending Review' };
        case 'invited':
          return { bg: 'var(--hover-bg)', color: 'var(--text-secondary)', text: 'Invited' };
        case 'completed':
          return { bg: 'var(--hover-bg)', color: 'var(--text-secondary)', text: 'Completed' };
        case 'rejected':
          return { bg: 'var(--danger-bg)', color: 'var(--danger-text)', text: 'Rejected' };
        default:
          return { bg: 'var(--hover-bg)', color: 'var(--text-secondary)', text: status || 'Unknown' };
      }
    };

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              Participants ({study.participants?.length || 0})
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
              {isDesignMode && !isActive
                ? 'Activate the study to start inviting participants'
                : 'Manage study participants and invitations'}
            </p>
          </div>
          {(isActive || isDesignMode) && (
            <button
              onClick={() => setShowInvitePanel(true)}
              disabled={!isActive && isDesignMode}
              style={{
                padding: '10px 20px',
                background: isActive ? 'var(--accent)' : 'var(--disabled-bg)',
                color: isActive ? 'white' : 'var(--muted)',
                border: 'none',
                borderRadius: 8,
                cursor: isActive ? 'pointer' : 'not-allowed',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
              title={!isActive ? 'Activate study first to invite participants' : ''}
            >
              ✉️ Invite Participants
            </button>
          )}
        </div>

        {study.participants && study.participants.length > 0 ? (
          <div style={{ 
            overflowX: 'auto', 
            border: '1px solid var(--border)', 
            borderRadius: 12,
            background: 'var(--panel-bg)'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ background: 'var(--bg)' }}>
                <tr>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Name</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Email</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Status</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Quiz Score</th>
                </tr>
              </thead>
              <tbody>
                {study.participants.map((p) => {
                  const badge = getParticipantStatusBadge(p.enrollment_status);
                  return (
                    <tr key={p.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '14px 16px', fontWeight: 500 }}>
                        {p.full_name || p.name || '-'}
                      </td>
                      <td style={{ padding: '14px 16px', color: 'var(--muted)' }}>
                        {p.email || '-'}
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: 6,
                          background: badge.bg,
                          color: badge.color,
                          fontSize: 12,
                          fontWeight: 600
                        }}>
                          {badge.text}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        {p.quiz_score !== null && p.quiz_score !== undefined ? (
                          <span style={{ fontWeight: 600, color: p.quiz_score >= 50 ? 'var(--primary-text)' : 'var(--danger-text)' }}>
                            {p.quiz_score.toFixed(1)}%
                          </span>
                        ) : (
                          <span style={{ color: 'var(--muted)' }}>-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ 
            textAlign: 'center', 
            padding: 60, 
            color: 'var(--muted)', 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '2px dashed var(--border)' 
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>👥</div>
            <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 8 }}>No participants yet</div>
            <div style={{ fontSize: 14 }}>
              {isDesignMode && !isActive
                ? 'Activate the study to start inviting participants'
                : 'Invite people to join your study'}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Render Progress Dashboard - Main dashboard for In Progress status
  const renderProgressDashboard = () => {
    const activeCount = activeParticipants.length;
    const completedCount = completedParticipants.length;
    const totalActive = activeCount + completedCount;
    
    const progressPercentage = totalActive > 0 ? Math.round((completedCount / totalActive) * 100) : 0;

    return (
      <div>
        {/* Progress Header */}
        <div style={{ 
          background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
          borderRadius: 16, 
          padding: 28, 
          marginBottom: 24,
          color: 'white'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>📈 Progress Dashboard</h2>
              <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: 14 }}>
                Monitor participant progress and study completion
              </p>
            </div>
            <div style={{ 
              background: 'rgba(255,255,255,0.2)', 
              borderRadius: 12, 
              padding: '12px 20px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{progressPercentage}%</div>
              <div style={{ fontSize: 12, opacity: 0.9 }}>Completion Rate</div>
            </div>
          </div>
          
          {/* Progress Bar */}
          <div style={{ marginTop: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13, opacity: 0.9 }}>
              <span>Overall Completion</span>
              <span>{completedCount} / {totalActive} Participants</span>
            </div>
            <div style={{ 
              height: 8, 
              background: 'rgba(255,255,255,0.3)', 
              borderRadius: 4, 
              overflow: 'hidden' 
            }}>
              <div style={{ 
                height: '100%', 
                background: 'var(--panel-bg)',
                width: `${progressPercentage}%`,
                borderRadius: 4,
                transition: 'width 0.3s ease'
              }} />
            </div>
          </div>
        </div>

        {/* Participant Status Breakdown */}
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(3, 1fr)', 
          gap: 16, 
          marginBottom: 24 
        }}>
          <div style={{ 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            padding: 20, 
            border: '1px solid var(--border)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ 
                width: 44, height: 44, borderRadius: 10, 
                background: 'var(--info-bg)', 
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20
              }}>👥</div>
              <div>
                <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary-text)' }}>{activeCount}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Active Participants</div>
              </div>
            </div>
            <div style={{ fontSize: 12, color: 'var(--primary-text)', fontWeight: 600 }}>Currently working</div>
          </div>

          <div style={{ 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            padding: 20, 
            border: '1px solid var(--border)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ 
                width: 44, height: 44, borderRadius: 10, 
                background: 'var(--info-bg)', 
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20
              }}>✅</div>
              <div>
                <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary-text)' }}>{completedCount}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Completed</div>
              </div>
            </div>
            <div style={{ fontSize: 12, color: 'var(--primary-text)', fontWeight: 600 }}>Finished all tasks</div>
          </div>

          <div style={{ 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            padding: 20, 
            border: '1px solid var(--border)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ 
                width: 44, height: 44, borderRadius: 10, 
                background: 'var(--hover-bg)', 
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20
              }}>📊</div>
              <div>
                <div style={{ fontSize: 24, fontWeight: 700 }}>{study.tasks?.length || 0}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total Tasks</div>
              </div>
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Per participant</div>
          </div>
        </div>

        {/* Reviewer Status Section */}
        <div style={{ 
          background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)', 
          borderRadius: 16, 
          padding: 24, 
          marginBottom: 24,
          color: 'white'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
                👁️ Reviewer Status
              </h3>
              <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: 14 }}>
                Reviewers will verify and validate completed evaluations
              </p>
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ 
                background: 'rgba(255,255,255,0.2)', 
                borderRadius: 10, 
                padding: '10px 16px',
                textAlign: 'center'
              }}>
                <div style={{ fontSize: 22, fontWeight: 700 }}>
                  {studyReviewers.filter(r => r.status === 'accepted' || r.status === 'active').length}
                </div>
                <div style={{ fontSize: 11, opacity: 0.9 }}>Active</div>
              </div>
              <div style={{ 
                background: 'rgba(255,255,255,0.2)', 
                borderRadius: 10, 
                padding: '10px 16px',
                textAlign: 'center'
              }}>
                <div style={{ fontSize: 22, fontWeight: 700 }}>
                  {studyReviewers.filter(r => r.status === 'invited' || r.status === 'pending').length}
                </div>
                <div style={{ fontSize: 11, opacity: 0.9 }}>Pending</div>
              </div>
              <div style={{ 
                background: 'rgba(255,255,255,0.2)', 
                borderRadius: 10, 
                padding: '10px 16px',
                textAlign: 'center'
              }}>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{studyReviewers.length}</div>
                <div style={{ fontSize: 11, opacity: 0.9 }}>Total</div>
              </div>
            </div>
          </div>

          {/* Reviewer List Preview */}
          {studyReviewers.length > 0 && (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {studyReviewers.slice(0, 5).map((reviewer, idx) => (
                  <div 
                    key={idx}
                    style={{ 
                      background: 'rgba(255,255,255,0.2)', 
                      padding: '6px 12px', 
                      borderRadius: 20,
                      fontSize: 12,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span style={{ 
                      width: 8, 
                      height: 8, 
                      borderRadius: '50%', 
                      background: reviewer.status === 'accepted' || reviewer.status === 'active' 
                        ? 'var(--primary)' 
                        : reviewer.status === 'invited' || reviewer.status === 'pending'
                        ? 'var(--star-active)'
                        : 'var(--danger)'
                    }} />
                    {reviewer.email}
                  </div>
                ))}
                {studyReviewers.length > 5 && (
                  <div style={{ 
                    background: 'rgba(255,255,255,0.2)', 
                    padding: '6px 12px', 
                    borderRadius: 20,
                    fontSize: 12
                  }}>
                    +{studyReviewers.length - 5} more
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div style={{ 
          background: 'var(--panel-bg)', 
          borderRadius: 12, 
          padding: 24, 
          border: '1px solid var(--border)'
        }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700 }}>⚡ Quick Actions</h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
             <button
                onClick={() => setActiveSection('participants')}
                style={{
                  padding: '12px 20px',
                  background: 'var(--accent)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                👥 View Participants
              </button>
              <button
                onClick={() => setActiveSection('reviews')}
                style={{
                  padding: '12px 20px',
                  background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)'
                }}
              >
                👁️ Manage Reviewers
              </button>
              {completedCount > 0 && studyReviewers.filter(r => r.status === 'accepted' || r.status === 'active').length > 0 && (
                <button
                  onClick={() => {
                    showToast(`${completedCount} completed evaluations are available for reviewer assessment`, 'success');
                    setActiveSection('reviews');
                  }}
                  style={{
                    padding: '12px 20px',
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    cursor: 'pointer',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
                  }}
                >
                  📤 Notify Reviewers ({completedCount} ready)
                </button>
              )}
          </div>
        </div>
      </div>
    );
  };

  // ================================
  // MONITOR PROGRESS SECTION
  // ================================

  /**
   * Render participant progress monitoring view
   * Focused on showing each participant's progress through tasks
   */
  const renderMonitor = () => {
    const overallCompletion = monitorData?.completionPercentage || 0;
    const monitorParticipants = monitorData?.participants || [];

    return (
      <div>
        {/* Header with refresh */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>📈 Participant Progress</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
              Track how participants are progressing through evaluation tasks
            </p>
          </div>
          <button
            onClick={fetchMonitorProgress}
            disabled={loadingMonitor}
            aria-label="Refresh progress data"
            style={{
              padding: '8px 16px',
              background: loadingMonitor ? 'var(--border)' : 'var(--bg)',
              color: loadingMonitor ? 'var(--muted)' : 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              cursor: loadingMonitor ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            {loadingMonitor ? (
              <>
                <span style={{ 
                  display: 'inline-block', 
                  width: 14, 
                  height: 14, 
                  border: '2px solid var(--muted)', 
                  borderTopColor: 'transparent', 
                  borderRadius: '50%', 
                  animation: 'spin 1s linear infinite' 
                }} />
                Refreshing...
              </>
            ) : (
              <>🔄 Refresh</>
            )}
          </button>
        </div>

        {/* Overall Progress Card */}
        <div style={{ 
          background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
          borderRadius: 16, 
          padding: 24, 
          marginBottom: 24,
          color: 'white'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 14, opacity: 0.9, marginBottom: 4 }}>Overall Completion</div>
              <div style={{ fontSize: 36, fontWeight: 700 }}>{Math.round(overallCompletion)}%</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 14, opacity: 0.9, marginBottom: 4 }}>Participants</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{monitorParticipants.length}</div>
            </div>
          </div>
          {/* Progress bar */}
          <div style={{ marginTop: 16 }}>
            <div style={{ 
              height: 8, 
              background: 'rgba(255,255,255,0.3)', 
              borderRadius: 4, 
              overflow: 'hidden' 
            }}>
              <div style={{ 
                height: '100%', 
                background: 'var(--panel-bg)',
                width: `${overallCompletion}%`,
                borderRadius: 4,
                transition: 'width 0.3s ease'
              }} />
            </div>
          </div>
        </div>

        {/* Participant Progress Table */}
        {loadingMonitor && !monitorData ? (
          <div style={{ 
            textAlign: 'center', 
            padding: 60, 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)' 
          }}>
            <div style={{ 
              display: 'inline-block', 
              width: 32, 
              height: 32, 
              border: '3px solid var(--border)', 
              borderTopColor: 'var(--accent)', 
              borderRadius: '50%', 
              animation: 'spin 1s linear infinite',
              marginBottom: 16
            }} />
            <div style={{ color: 'var(--muted)' }}>Loading progress data...</div>
          </div>
        ) : monitorParticipants.length > 0 ? (
          <div style={{ 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            overflow: 'hidden'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg)' }}>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Participant</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Status</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', width: '30%' }}>Progress</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Tasks</th>
                </tr>
              </thead>
              <tbody>
                {monitorParticipants.map((p, idx) => {
                  const statusColor = p.status === 'active' ? { bg: 'var(--info-bg)', color: 'var(--primary-text)' }
                    : p.status === 'completed' ? { bg: 'var(--info-bg)', color: 'var(--primary-text)' }
                    : p.status === 'approved' ? { bg: 'var(--info-bg)', color: 'var(--primary-text)' }
                    : { bg: 'var(--hover-bg)', color: 'var(--muted)' };
                  
                  const completionPct = p.completion_pct || 0;
                  const progressColor = completionPct >= 100 ? 'var(--primary)' 
                    : completionPct >= 50 ? 'var(--primary)' 
                    : 'var(--warning)';

                  return (
                    <tr 
                      key={p.user_id} 
                      style={{ borderTop: idx > 0 ? '1px solid var(--border)' : 'none' }}
                    >
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 500 }}>{p.name || 'Unknown'}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.email}</div>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 600,
                          background: statusColor.bg,
                          color: statusColor.color,
                          textTransform: 'capitalize'
                        }}>
                          {p.status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {/* Inline progress bar */}
                          <div style={{ 
                            flex: 1,
                            height: 8, 
                            background: 'var(--border)', 
                            borderRadius: 4, 
                            overflow: 'hidden' 
                          }}>
                            <div style={{ 
                              height: '100%', 
                              width: `${completionPct}%`,
                              background: progressColor,
                              borderRadius: 4,
                              transition: 'width 0.3s ease'
                            }} />
                          </div>
                          <span style={{ 
                            fontSize: 12, 
                            fontWeight: 600, 
                            color: progressColor,
                            minWidth: 40,
                            textAlign: 'right'
                          }}>
                            {Math.round(completionPct)}%
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ fontWeight: 600 }}>{p.tasks_completed || 0}</span>
                        <span style={{ color: 'var(--muted)' }}> / {p.tasks_total || 0}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ 
            textAlign: 'center', 
            padding: 60, 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '2px dashed var(--border)' 
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>📊</div>
            <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 8 }}>No Progress Data Yet</div>
            <div style={{ color: 'var(--muted)', fontSize: 14 }}>
              {isActive ? 'Start the study to begin tracking participant progress' 
                : 'Participants will appear here once they begin evaluation tasks'}
            </div>
          </div>
        )}

        {/* Reviewer Status Section */}
        <div style={{ marginTop: 24 }}>
          <div style={{ 
            background: 'linear-gradient(135deg, var(--warning) 0%, var(--warning-border) 100%)', 
            borderRadius: 16, 
            padding: 24, 
            color: 'white'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
                  👁️ Reviewers
                </h3>
                <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: 14 }}>
                  Assigned reviewers will validate completed evaluations
                </p>
              </div>
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ 
                  background: 'rgba(255,255,255,0.2)', 
                  borderRadius: 10, 
                  padding: '10px 16px',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: 22, fontWeight: 700 }}>
                    {studyReviewers.filter(r => r.status === 'accepted' || r.status === 'active').length}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.9 }}>Active</div>
                </div>
                <div style={{ 
                  background: 'rgba(255,255,255,0.2)', 
                  borderRadius: 10, 
                  padding: '10px 16px',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: 22, fontWeight: 700 }}>
                    {studyReviewers.filter(r => r.status === 'invited' || r.status === 'pending').length}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.9 }}>Pending</div>
                </div>
              </div>
            </div>

            {/* Reviewer List */}
            {studyReviewers.length > 0 ? (
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {studyReviewers.map((reviewer, idx) => (
                    <div 
                      key={idx}
                      style={{ 
                        background: 'rgba(255,255,255,0.2)', 
                        padding: '8px 14px', 
                        borderRadius: 20,
                        fontSize: 13,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                      }}
                    >
                      <span style={{ 
                        width: 8, 
                        height: 8, 
                        borderRadius: '50%', 
                        background: reviewer.status === 'accepted' || reviewer.status === 'active' 
                          ? 'var(--primary)' 
                          : reviewer.status === 'invited' || reviewer.status === 'pending'
                          ? 'var(--star-active)'
                          : 'var(--danger)'
                      }} />
                      <span>{reviewer.email}</span>
                      <span style={{ 
                        fontSize: 10, 
                        background: 'rgba(255,255,255,0.3)',
                        padding: '2px 6px',
                        borderRadius: 8,
                        textTransform: 'capitalize'
                      }}>
                        {reviewer.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.2)', textAlign: 'center' }}>
                <p style={{ margin: 0, opacity: 0.9, fontSize: 14 }}>
                  No reviewers assigned yet. 
                  <button 
                    onClick={() => setActiveSection('reviews')}
                    style={{
                      background: 'rgba(255,255,255,0.2)',
                      border: 'none',
                      color: 'white',
                      padding: '4px 12px',
                      borderRadius: 6,
                      marginLeft: 8,
                      cursor: 'pointer',
                      fontWeight: 600
                    }}
                  >
                    Invite Reviewers →
                  </button>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ================================
  // UNIFIED PARTICIPANTS VIEW (Active Status)
  // ================================

  /**
   * Fetch quiz attempt details for viewing participant's quiz responses
   */
  const fetchQuizAttemptDetails = async (quizId: number, attemptId: number) => {
    setLoadingQuizDetails(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/quizzes/${quizId}/attempts/${attemptId}/details/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setQuizAttemptDetails(data);
      } else {
        showToast('Failed to load quiz details', 'error');
      }
    } catch (e) {
      console.error('Failed to fetch quiz attempt details:', e);
      showToast('Failed to load quiz details', 'error');
    } finally {
      setLoadingQuizDetails(false);
    }
  };

  /**
   * Render unified participants management view for Active studies
   * Replaces the fragmented Invitations/Quiz Results/Approvals tabs
   */
  const renderUnifiedParticipants = () => {
    const passingThreshold = study.activeQuiz?.passing_threshold || 70;
    
    // Filter participants based on search and status filter
    const filteredParticipants = localParticipants.filter(p => {
      // Search filter
      const searchLower = participantSearchQuery.toLowerCase();
      const matchesSearch = !participantSearchQuery || 
        (p.email?.toLowerCase().includes(searchLower)) ||
        (p.name?.toLowerCase().includes(searchLower)) ||
        (p.full_name?.toLowerCase().includes(searchLower)) ||
        (p.first_name?.toLowerCase().includes(searchLower)) ||
        (p.last_name?.toLowerCase().includes(searchLower));
      
      // Status filter
      const matchesStatus = participantStatusFilter === 'all' || p.enrollment_status === participantStatusFilter;
      
      return matchesSearch && matchesStatus;
    });

    // Count participants by status
    const statusCounts = {
      total: localParticipants.length,
      invited: invitedParticipants.length,
      quiz_pending: invitedParticipants.length,
      quiz_completed: quizCompletedParticipants.length,
      approved: approvedParticipants.length,
      rejected: rejectedParticipants.length,
    };

    // Count passing participants for batch approval
    const passingParticipants = quizCompletedParticipants.filter(
      p => (p.quiz_score || 0) >= passingThreshold
    );

    const getStatusBadge = (status?: string) => {
      switch (status) {
        case 'invited': return { bg: 'var(--warning-bg)', color: 'var(--warning-text)', text: 'Invited', icon: '✉️' };
        case 'quiz_completed': return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Quiz Done', icon: '📝' };
        case 'approved': return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Approved', icon: '✓' };
        case 'rejected': return { bg: 'var(--danger-bg)', color: 'var(--danger-text)', text: 'Rejected', icon: '✗' };
        case 'active': return { bg: 'var(--info-bg)', color: 'var(--primary-text)', text: 'Active', icon: '⚡' };
        case 'completed': return { bg: 'var(--hover-bg)', color: 'var(--text-secondary)', text: 'Completed', icon: '✓' };
        default: return { bg: 'var(--hover-bg)', color: 'var(--muted)', text: status || 'Unknown', icon: '?' };
      }
    };

    const getQuizStatusDisplay = (p: Participant) => {
      if (p.enrollment_status === 'invited') {
        return { text: 'Pending', color: 'var(--muted)', bg: 'var(--hover-bg)' };
      }
      if (p.quiz_score !== undefined && p.quiz_score !== null) {
        const passed = p.quiz_score >= passingThreshold;
        return { 
          text: `${p.quiz_score.toFixed(0)}%`, 
          color: passed ? 'var(--primary-text)' : 'var(--danger-text)',
          bg: passed ? 'var(--info-bg)' : 'var(--danger-bg)'
        };
      }
      return { text: '-', color: 'var(--muted)', bg: 'var(--hover-bg)' };
    };

    const getDecisionDisplay = (p: Participant) => {
      switch (p.enrollment_status) {
        case 'approved':
        case 'active':
          return { text: 'Approved', color: 'var(--primary-text)', bg: 'var(--info-bg)' };
        case 'rejected':
          return { text: 'Rejected', color: 'var(--danger-text)', bg: 'var(--danger-bg)' };
        case 'quiz_completed':
          return { text: 'Pending', color: 'var(--warning-text)', bg: 'var(--warning-bg)' };
        default:
          return { text: '-', color: 'var(--muted)', bg: 'transparent' };
      }
    };

    return (
      <div>
        {/* Header */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          marginBottom: 20 
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>👥 Participants</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
              Manage invitations, review quiz results, and approve participants
            </p>
          </div>
          <button
            onClick={() => setShowInvitePanel(true)}
            style={{
              padding: '10px 20px',
              background: 'var(--accent)',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            ✉️ Invite Participants
          </button>
        </div>

        {/* Status Summary Bar - Clickable chips for filtering */}
        <div style={{ 
          display: 'flex', 
          gap: 8, 
          marginBottom: 16, 
          flexWrap: 'wrap' 
        }}>
          {[
            { key: 'all', label: 'Total', count: statusCounts.total, color: 'var(--muted)', bg: 'var(--hover-bg)' },
            { key: 'invited', label: 'Invited', count: statusCounts.invited, color: 'var(--warning-text)', bg: 'var(--warning-bg)' },
            { key: 'quiz_completed', label: 'Quiz Completed', count: statusCounts.quiz_completed, color: 'var(--primary-text)', bg: 'var(--info-bg)' },
            { key: 'approved', label: 'Approved', count: statusCounts.approved, color: 'var(--primary-text)', bg: 'var(--info-bg)' },
            { key: 'rejected', label: 'Rejected', count: statusCounts.rejected, color: 'var(--danger-text)', bg: 'var(--danger-bg)' },
          ].map(chip => (
            <button
              key={chip.key}
              onClick={() => setParticipantStatusFilter(chip.key)}
              style={{
                padding: '8px 16px',
                borderRadius: 20,
                border: participantStatusFilter === chip.key ? `2px solid ${chip.color}` : '1px solid var(--border)',
                background: participantStatusFilter === chip.key ? chip.bg : 'var(--panel-bg)',
                color: participantStatusFilter === chip.key ? chip.color : 'var(--text)',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                transition: 'all 0.2s'
              }}
            >
              {chip.label}
              <span style={{ 
                background: participantStatusFilter === chip.key ? 'rgba(0,0,0,0.1)' : chip.bg,
                color: chip.color,
                padding: '2px 8px',
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 700
              }}>
                {chip.count}
              </span>
            </button>
          ))}
        </div>

        {/* Filter Row */}
        <div style={{ 
          display: 'flex', 
          gap: 12, 
          marginBottom: 16, 
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          {/* Search Input */}
          <div style={{ flex: 1, minWidth: 200 }}>
            <input
              type="text"
              placeholder="Search by name or email..."
              value={participantSearchQuery}
              onChange={(e) => setParticipantSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 14px',
                border: '1px solid var(--border)',
                borderRadius: 8,
                fontSize: 14,
                background: 'var(--panel-bg)'
              }}
            />
          </div>
          
          {/* Clear Filters */}
          {(participantSearchQuery || participantStatusFilter !== 'all') && (
            <button
              onClick={() => {
                setParticipantSearchQuery('');
                setParticipantStatusFilter('all');
              }}
              style={{
                padding: '10px 16px',
                background: 'var(--bg)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 500,
                fontSize: 13
              }}
            >
              Clear Filters
            </button>
          )}

          {/* Approve All Passing Button */}
          {passingParticipants.length > 0 && !batchApprovalProgress && (
            <button
              onClick={handleApproveAllPassing}
              style={{
                padding: '10px 16px',
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              ✓ Approve All Passing ({passingParticipants.length})
            </button>
          )}
          
          {batchApprovalProgress && (
            <span style={{ 
              padding: '10px 16px', 
              background: 'var(--info-bg)', 
              color: 'var(--primary-text)', 
              borderRadius: 8, 
              fontWeight: 600,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}>
              <span style={{ 
                display: 'inline-block', 
                width: 14, 
                height: 14, 
                border: '2px solid var(--primary-text)', 
                borderTopColor: 'transparent', 
                borderRadius: '50%', 
                animation: 'spin 1s linear infinite' 
              }} />
              Approving {batchApprovalProgress.current}/{batchApprovalProgress.total}...
            </span>
          )}
        </div>

        {/* Main Table */}
        {filteredParticipants.length > 0 ? (
          <div style={{ 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            overflow: 'hidden'
          }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 800 }}>
                <thead>
                  <tr style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Name & Email</th>
                    <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Invitation</th>
                    <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Quiz Status</th>
                    <th style={{ padding: '14px 16px', textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Score</th>
                    <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Decision</th>
                    <th style={{ padding: '14px 16px', textAlign: 'right', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredParticipants.map((p, idx) => {
                    const statusBadge = getStatusBadge(p.enrollment_status);
                    const quizStatus = getQuizStatusDisplay(p);
                    const decision = getDecisionDisplay(p);
                    const canApproveReject = p.enrollment_status === 'quiz_completed';
                    const hasQuizAttempt = p.quiz_attempt_id && p.quiz_id;
                    
                    return (
                      <tr 
                        key={p.id || idx} 
                        style={{ 
                          borderBottom: idx < filteredParticipants.length - 1 ? '1px solid var(--border)' : 'none',
                          background: actionLoading === p.id ? 'var(--bg)' : 'transparent'
                        }}
                      >
                        {/* Name & Email */}
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ 
                              width: 36, 
                              height: 36, 
                              borderRadius: '50%', 
                              background: statusBadge.bg, 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center',
                              fontSize: 14, 
                              color: statusBadge.color, 
                              fontWeight: 600,
                              flexShrink: 0
                            }}>
                              {(p.name || p.full_name || p.email || '?')[0].toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 14 }}>
                                {p.full_name || p.name || `${p.first_name || ''} ${p.last_name || ''}`.trim() || 'Unnamed'}
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.email}</div>
                            </div>
                          </div>
                        </td>
                        
                        {/* Invitation Status */}
                        <td style={{ padding: '14px 16px' }}>
                          <span style={{ 
                            padding: '4px 10px', 
                            borderRadius: 6, 
                            background: statusBadge.bg, 
                            color: statusBadge.color,
                            fontSize: 12,
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}>
                            {statusBadge.icon} {statusBadge.text}
                          </span>
                        </td>
                        
                        {/* Quiz Status */}
                        <td style={{ padding: '14px 16px' }}>
                          {p.enrollment_status === 'invited' ? (
                            <span style={{ color: 'var(--muted)', fontSize: 13 }}>Awaiting</span>
                          ) : (
                            <span style={{ 
                              padding: '4px 10px', 
                              borderRadius: 6, 
                              background: quizStatus.bg, 
                              color: quizStatus.color,
                              fontSize: 12,
                              fontWeight: 600
                            }}>
                              Completed
                            </span>
                          )}
                        </td>
                        
                        {/* Score */}
                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          {p.quiz_score !== undefined && p.quiz_score !== null ? (
                            <span style={{ 
                              fontWeight: 700, 
                              fontSize: 14,
                              color: p.quiz_score >= passingThreshold ? 'var(--primary-text)' : 'var(--danger-text)'
                            }}>
                              {p.quiz_score.toFixed(0)}%
                            </span>
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>-</span>
                          )}
                        </td>
                        
                        {/* Decision */}
                        <td style={{ padding: '14px 16px' }}>
                          {decision.text !== '-' ? (
                            <span style={{ 
                              padding: '4px 10px', 
                              borderRadius: 6, 
                              background: decision.bg, 
                              color: decision.color,
                              fontSize: 12,
                              fontWeight: 600
                            }}>
                              {decision.text}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>-</span>
                          )}
                        </td>
                        
                        {/* Actions */}
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            {/* View Quiz Button */}
                            {hasQuizAttempt && (
                              <button
                                onClick={() => {
                                  setViewingQuizParticipant(p);
                                  fetchQuizAttemptDetails(p.quiz_id!, p.quiz_attempt_id!);
                                }}
                                style={{
                                  padding: '6px 12px',
                                  background: 'var(--bg)',
                                  color: 'var(--text)',
                                  border: '1px solid var(--border)',
                                  borderRadius: 6,
                                  cursor: 'pointer',
                                  fontSize: 12,
                                  fontWeight: 500,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4
                                }}
                                title="View quiz responses"
                              >
                                👁️ View Quiz
                              </button>
                            )}
                            
                            {/* Approve/Reject Buttons */}
                            {canApproveReject && (
                              <>
                                <button
                                  onClick={() => handleApproveParticipant(p.id)}
                                  disabled={actionLoading === p.id}
                                  style={{
                                    padding: '6px 12px',
                                    background: actionLoading === p.id ? 'var(--hover-bg)' : 'var(--info-bg)',
                                    color: actionLoading === p.id ? 'var(--muted)' : 'var(--primary-text)',
                                    border: 'none',
                                    borderRadius: 6,
                                    cursor: actionLoading === p.id ? 'not-allowed' : 'pointer',
                                    fontSize: 12,
                                    fontWeight: 600
                                  }}
                                >
                                  {actionLoading === p.id ? '...' : '✓ Approve'}
                                </button>
                                <button
                                  onClick={() => handleRejectParticipant(p.id, p.full_name || p.name || p.email || 'Participant')}
                                  disabled={actionLoading === p.id}
                                  style={{
                                    padding: '6px 12px',
                                    background: actionLoading === p.id ? 'var(--hover-bg)' : 'var(--danger-bg)',
                                    color: actionLoading === p.id ? 'var(--muted)' : 'var(--danger-text)',
                                    border: 'none',
                                    borderRadius: 6,
                                    cursor: actionLoading === p.id ? 'not-allowed' : 'pointer',
                                    fontSize: 12,
                                    fontWeight: 600
                                  }}
                                >
                                  {actionLoading === p.id ? '...' : '✗ Reject'}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div style={{ 
            textAlign: 'center', 
            padding: 60, 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '2px dashed var(--border)' 
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>👥</div>
            <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 8 }}>
              {participantSearchQuery || participantStatusFilter !== 'all' 
                ? 'No participants match your filters' 
                : 'No participants yet'}
            </div>
            <div style={{ color: 'var(--muted)', marginBottom: 20 }}>
              {participantSearchQuery || participantStatusFilter !== 'all' 
                ? 'Try adjusting your search or filter criteria'
                : 'Invite people to join your study'}
            </div>
            {(participantSearchQuery || participantStatusFilter !== 'all') && (
              <button
                onClick={() => {
                  setParticipantSearchQuery('');
                  setParticipantStatusFilter('all');
                }}
                style={{
                  padding: '10px 20px',
                  background: 'var(--accent)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        )}

        {/* Footer with Start Study button */}
        {canTakeAction && onStartStudy && (
          <div style={{ 
            marginTop: 24, 
            padding: 20, 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>Ready to Start?</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                {canStartStudy 
                  ? `You have ${approvedParticipants.length} approved participants (minimum: ${minParticipants})`
                  : `Need ${minParticipants - approvedParticipants.length} more approved participant(s) (minimum: ${minParticipants})`}
              </div>
            </div>
            <button
              onClick={() => canStartStudy && setShowStartConfirmModal(true)}
              disabled={!canStartStudy}
              style={{
                padding: '12px 24px',
                background: canStartStudy 
                  ? 'linear-gradient(135deg, var(--primary-dark) 0%, var(--primary-text) 100%)' 
                  : 'var(--border)',
                color: canStartStudy ? 'white' : 'var(--muted)',
                border: 'none',
                borderRadius: 8,
                cursor: canStartStudy ? 'pointer' : 'not-allowed',
                fontWeight: 600,
                fontSize: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              🚀 Start Study
            </button>
          </div>
        )}
      </div>
    );
  };

  // Render Settings section
  const renderSettings = () => (
    <div>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 20 }}>Study Settings</div>
      <div style={{ 
        background: 'var(--panel-bg)', 
        borderRadius: 12, 
        padding: 24, 
        border: '1px solid var(--border)' 
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 24 }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase', fontWeight: 600 }}>
              Status
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ 
                padding: '4px 10px', 
                borderRadius: 6, 
                background: statusBadge.bg, 
                color: statusBadge.color,
                fontSize: 13,
                fontWeight: 600
              }}>
                {statusBadge.icon} {statusBadge.text}
              </span>
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase', fontWeight: 600 }}>
              Created
            </div>
            <div style={{ fontWeight: 500 }}>
              {study.created_at ? new Date(study.created_at).toLocaleDateString() : 'Unknown'}
            </div>
          </div>
        </div>
        
        {study.description && (
          <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase', fontWeight: 600 }}>
              Description
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--text)' }}>
              {study.description}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {(isArchived || isCompleted) && (
          <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12, textTransform: 'uppercase', fontWeight: 600 }}>
              Study Actions
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {isArchived && onReopenStudy && (
                <button
                  onClick={onReopenStudy}
                  style={{
                    padding: '10px 20px',
                    background: 'linear-gradient(135deg, var(--success) 0%, var(--success) 100%)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: 14,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
                  }}
                >
                  🔓 Unarchive Study
                </button>
              )}
              {isCompleted && !isArchived && onArchiveStudy && (
                <button
                  onClick={onArchiveStudy}
                  style={{
                    padding: '10px 20px',
                    background: 'var(--muted)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: 14,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  📦 Archive Study
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // Render Study Info section (Read-only view of Tasks, Artifacts, Quiz)
  const renderStudyInfo = () => {
    const evaluationTasks: EvaluationTask[] = (study.tasks || []).map(t => ({
      id: Number(t.id),
      study_id: Number(study.id),
      study_title: study.title,
      study_status: study.status || 'draft',
      title: t.title,
      description: t.description || '',
      task_type: (t.task_type as any) || 'single_artifact',
      evaluation_method: t.evaluation_method,
      artifacts: [],
      artifacts_count: t.artifacts_count
    }));

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 16 }}>Study Information</h2>
          <p style={{ color: 'var(--muted)' }}>
            Reference information for this study. These settings cannot be changed while the study is {study.status?.replace('_', ' ')}.
          </p>
        </div>

        <section>
          <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Evaluation Tasks</h3>
          <TaskStudyGroups 
            tasks={evaluationTasks}
            onPreviewTask={(t) => onPreviewTask && onPreviewTask(t.id)}
            onEditTask={() => {}}
            searchTerm=""
            taskTypeFilter=""
            readOnly={true}
          />
        </section>

        <section>
           {renderArtifacts()}
        </section>

        <section>
           {renderQuiz()}
        </section>
      </div>
    );
  };

  // Render Results Summary for completed studies with export functionality
  const renderResultsSummary = () => {
    const overallCompletion = monitorData?.completionPercentage || 0;
    const monitorParticipants = monitorData?.participants || [];
    const taskCount = study.tasks?.length || study.task_count || 0;
    
    // Export to CSV
    const handleExportCSV = () => {
      const csvContent = [
        // Study Information Section
        'STUDY RESULTS REPORT',
        '',
        'Study Information',
        `Study Title,"${study.title}"`,
        `Description,"${study.description || 'N/A'}"`,
        `Status,${study.status}`,
        `Created,${study.created_at ? new Date(study.created_at).toLocaleDateString() : 'N/A'}`,
        `Total Tasks,${taskCount}`,
        `Total Artifacts,${studyArtifacts.length}`,
        `Overall Completion,${Math.round(overallCompletion)}%`,
        '',
        // Participants Section
        'PARTICIPANTS',
        'Name,Email,Status,Tasks Completed,Total Tasks,Completion %,Enrolled At',
        ...monitorParticipants.map(p => [
          `"${p.name || 'Unknown'}"`,
          `"${p.email}"`,
          p.status,
          p.tasks_completed,
          p.tasks_total,
          `${Math.round(p.completion_pct || 0)}%`,
          p.enrolled_at ? new Date(p.enrolled_at).toLocaleDateString() : 'N/A'
        ].join(',')),
        '',
        // Reviewers Section (if any)
        'REVIEWERS',
        'Name,Email,Status,Assigned At',
        ...studyReviewers.map(r => [
          `"${getReviewerDisplayName(r)}"`,
          `"${r.email || ''}"`,
          r.status || 'active',
          getReviewerAssignedDate(r) ? new Date(getReviewerAssignedDate(r)).toLocaleDateString() : 'N/A'
        ].join(','))
      ].join('\n');
      
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
      saveAs(blob, `study_results_${study.title.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
    };
    
    // Export to PDF
    const handleExportPDF = async () => {
      const jsPDF = (await import('jspdf')).default;
      const { default: autoTable } = await import('jspdf-autotable');
      
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      let yPos = 20;
      
      // Title
      doc.setFontSize(20);
      doc.setTextColor(59, 130, 246);
      doc.text('Study Results Report', pageWidth / 2, yPos, { align: 'center' });
      yPos += 10;
      
      // Study title
      doc.setFontSize(14);
      doc.setTextColor(0);
      doc.text(study.title, pageWidth / 2, yPos, { align: 'center' });
      yPos += 8;
      
      // Export date
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`Exported: ${new Date().toLocaleString()}`, pageWidth / 2, yPos, { align: 'center' });
      yPos += 15;
      
      // Study Information Box
      doc.setFontSize(12);
      doc.setTextColor(59, 130, 246);
      doc.text('Study Information', 14, yPos);
      yPos += 8;
      
      doc.setFontSize(10);
      doc.setTextColor(0);
      doc.text(`Status: ${study.status?.toUpperCase()}`, 14, yPos);
      yPos += 6;
      doc.text(`Description: ${study.description || 'N/A'}`, 14, yPos);
      yPos += 6;
      doc.text(`Total Tasks: ${taskCount}`, 14, yPos);
      yPos += 6;
      doc.text(`Total Artifacts: ${studyArtifacts.length}`, 14, yPos);
      yPos += 6;
      doc.text(`Total Participants: ${monitorParticipants.length}`, 14, yPos);
      yPos += 6;
      doc.text(`Total Reviewers: ${studyReviewers.length}`, 14, yPos);
      yPos += 6;
      doc.text(`Overall Completion: ${Math.round(overallCompletion)}%`, 14, yPos);
      yPos += 15;
      
      // Participants Table
      if (monitorParticipants.length > 0) {
        doc.setFontSize(12);
        doc.setTextColor(59, 130, 246);
        doc.text('Participants', 14, yPos);
        yPos += 5;
        
        autoTable(doc, {
          startY: yPos,
          head: [['Name', 'Email', 'Status', 'Progress', 'Tasks']],
          body: monitorParticipants.map(p => [
            p.name || 'Unknown',
            p.email,
            p.status,
            `${Math.round(p.completion_pct || 0)}%`,
            `${p.tasks_completed}/${p.tasks_total}`
          ]),
          styles: { fontSize: 8 },
          headStyles: { fillColor: [59, 130, 246] }
        });
        
        yPos = (doc as any).lastAutoTable.finalY + 15;
      }
      
      // Reviewers Table
      if (studyReviewers.length > 0) {
        // Check if we need a new page
        if (yPos > 250) {
          doc.addPage();
          yPos = 20;
        }
        
        doc.setFontSize(12);
        doc.setTextColor(59, 130, 246);
        doc.text('Reviewers', 14, yPos);
        yPos += 5;
        
        autoTable(doc, {
          startY: yPos,
          head: [['Name', 'Email', 'Status', 'Assigned At']],
          body: studyReviewers.map(r => [
            getReviewerDisplayName(r),
            r.email || '',
            r.status || 'active',
            getReviewerAssignedDate(r) ? new Date(getReviewerAssignedDate(r)).toLocaleDateString() : 'N/A'
          ]),
          styles: { fontSize: 8 },
          headStyles: { fillColor: [99, 102, 241] }
        });
      }
      
      doc.save(`study_results_${study.title.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
    };
    
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Header with Export Buttons */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>📊 Results Summary</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
              Study completed - View and export final results
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleExportCSV}
              style={{
                padding: '10px 16px',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                color: 'var(--text)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--primary)';
                e.currentTarget.style.color = 'var(--primary)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border)';
                e.currentTarget.style.color = 'var(--text)';
              }}
            >
              📄 Export CSV
            </button>
            <button
              onClick={handleExportPDF}
              style={{
                padding: '10px 16px',
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                border: 'none',
                borderRadius: 8,
                color: 'white',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 2px 4px rgba(59, 130, 246, 0.3)',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 4px 8px rgba(59, 130, 246, 0.4)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 2px 4px rgba(59, 130, 246, 0.3)';
              }}
            >
              📕 Export PDF
            </button>
          </div>
        </div>
        
        {/* Completion Status Banner */}
        <div style={{ 
          background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)', 
          borderRadius: 16, 
          padding: 24, 
          color: 'white'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div style={{ fontSize: 14, opacity: 0.9, marginBottom: 4 }}>Study Status</div>
              <div style={{ fontSize: 28, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                ✅ Completed
              </div>
            </div>
            <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 24, fontWeight: 700 }}>{Math.round(overallCompletion)}%</div>
                <div style={{ fontSize: 12, opacity: 0.9 }}>Completion</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 24, fontWeight: 700 }}>{monitorParticipants.length}</div>
                <div style={{ fontSize: 12, opacity: 0.9 }}>Participants</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 24, fontWeight: 700 }}>{studyReviewers.length}</div>
                <div style={{ fontSize: 12, opacity: 0.9 }}>Reviewers</div>
              </div>
            </div>
          </div>
        </div>
        
        {/* Quick Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
          <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
              {taskCount}
            </div>
            <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Evaluation Tasks</div>
          </div>
          <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
              {studyArtifacts.length}
            </div>
            <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Artifacts</div>
          </div>
          <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
              {completedParticipants.length}
            </div>
            <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Completed Participants</div>
          </div>
          <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--indigo)', marginBottom: 4 }}>
              {studyReviewers.length}
            </div>
            <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Reviewers</div>
          </div>
        </div>
        
        {/* Participants Summary Table */}
        {monitorParticipants.length > 0 && (
          <div style={{ 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>👥 Participants ({monitorParticipants.length})</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--bg)' }}>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Participant</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Status</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Progress</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Tasks</th>
                  </tr>
                </thead>
                <tbody>
                  {monitorParticipants.slice(0, 10).map((p, idx) => {
                    const completionPct = p.completion_pct || 0;
                    return (
                      <tr key={p.user_id} style={{ borderTop: idx > 0 ? '1px solid var(--border)' : 'none' }}>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 500 }}>{p.name || 'Unknown'}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.email}</div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{
                            padding: '4px 10px',
                            borderRadius: 12,
                            fontSize: 11,
                            fontWeight: 600,
                            background: p.status === 'completed' ? 'var(--info-bg)' : 'var(--hover-bg)',
                            color: p.status === 'completed' ? 'var(--primary-text)' : 'var(--muted)',
                            textTransform: 'capitalize'
                          }}>
                            {p.status}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ flex: 1, maxWidth: 120, height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${completionPct}%`, background: 'var(--primary)', borderRadius: 3 }} />
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{Math.round(completionPct)}%</span>
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 13 }}>
                          {p.tasks_completed}/{p.tasks_total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {monitorParticipants.length > 10 && (
              <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>+ {monitorParticipants.length - 10} more participants (see full list in export)</span>
              </div>
            )}
          </div>
        )}
        
        {/* Reviewers Summary Table */}
        {studyReviewers.length > 0 && (
          <div style={{ 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>🔍 Reviewers ({studyReviewers.length})</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--bg)' }}>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Reviewer</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Status</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Assigned</th>
                  </tr>
                </thead>
                <tbody>
                  {studyReviewers.slice(0, 5).map((r, idx) => (
                    <tr key={r.user_id || idx} style={{ borderTop: idx > 0 ? '1px solid var(--border)' : 'none' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 500 }}>{getReviewerDisplayName(r)}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{r.email || ''}</div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 600,
                          background: 'var(--purple-bg)',
                          color: 'var(--indigo)',
                          textTransform: 'capitalize'
                        }}>
                          {r.status || 'active'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--muted)' }}>
                        {getReviewerAssignedDate(r) ? new Date(getReviewerAssignedDate(r)).toLocaleDateString() : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {studyReviewers.length > 5 && (
              <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>+ {studyReviewers.length - 5} more reviewers (see full list in export)</span>
              </div>
            )}
          </div>
        )}
        
        {/* Actions */}
        <div style={{ 
          background: 'var(--panel-bg)', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid var(--border)',
          display: 'flex',
          gap: 12,
          flexWrap: 'wrap'
        }}>
          <button
            onClick={() => setActiveSection('monitor')}
            style={{
              padding: '10px 20px',
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              color: 'var(--text)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            📈 View Detailed Progress
          </button>
          <button
            onClick={() => setActiveSection('participants')}
            style={{
              padding: '10px 20px',
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              color: 'var(--text)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            👥 View All Participants
          </button>
          {canTakeAction && onArchiveStudy && (
            <button
              onClick={onArchiveStudy}
              style={{
                padding: '10px 20px',
                background: 'var(--muted)',
                border: 'none',
                borderRadius: 8,
                color: 'white',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              📦 Archive Study
            </button>
          )}
        </div>
      </div>
    );
  };

  // Render content based on active section
  const renderContent = () => {
    switch (activeSection) {
      case 'overview':
        // For Active status, show unified participants view
        if (isActive) return renderUnifiedParticipants();
        // For Completed status, show results summary with export
        if (isCompleted) return renderResultsSummary();
        return renderOverview();
      case 'tasks':
        return renderTasks();
      case 'artifacts':
        return renderArtifacts();
      case 'quiz':
        return renderQuiz();
      case 'participants':
        // For Active status, use unified participants view
        if (isActive) return renderUnifiedParticipants();
        return renderParticipants();
      case 'reviews':
        return (
          <div>
            {/* Tabs for Reviewers and Evaluation Results */}
            <div style={{
              display: 'flex',
              gap: 8,
              marginBottom: 24,
              borderBottom: '2px solid var(--border)',
              paddingBottom: 0
            }}>
              <button
                onClick={() => setReviewsTab('reviewers')}
                style={{
                  padding: '12px 24px',
                  background: reviewsTab === 'reviewers' ? 'var(--card-bg)' : 'transparent',
                  color: reviewsTab === 'reviewers' ? 'var(--primary)' : 'var(--muted)',
                  border: 'none',
                  borderBottom: reviewsTab === 'reviewers' ? '2px solid var(--primary)' : '2px solid transparent',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 15,
                  transition: 'all 0.2s',
                  marginBottom: -2
                }}
              >
                👥 Reviewers ({studyReviewers.length})
              </button>
              <button
                onClick={() => setReviewsTab('evaluation-results')}
                style={{
                  padding: '12px 24px',
                  background: reviewsTab === 'evaluation-results' ? 'var(--card-bg)' : 'transparent',
                  color: reviewsTab === 'evaluation-results' ? 'var(--primary)' : 'var(--muted)',
                  border: 'none',
                  borderBottom: reviewsTab === 'evaluation-results' ? '2px solid var(--primary)' : '2px solid transparent',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 15,
                  transition: 'all 0.2s',
                  marginBottom: -2
                }}
              >
                📋 Evaluation Results ({evaluationReviews.length})
              </button>
            </div>

            {/* Render based on active tab */}
            {reviewsTab === 'reviewers' ? renderReviewers() : renderEvaluationReviews()}
          </div>
        );
      case 'settings':
        return renderSettings();
      case 'progress':
        return renderProgressDashboard();
      case 'monitor':
        return renderMonitor();
      case 'info':
        return renderStudyInfo();
      default:
        // Default to unified participants for Active status
        if (isActive) return renderUnifiedParticipants();
        return renderOverview();
    }
  };

  return (
    <div style={{ 
      display: 'flex', 
      height: 'calc(100vh - 80px)', 
      background: 'var(--bg)', 
      borderRadius: 12, 
      overflow: 'hidden', 
      boxShadow: 'var(--card-shadow)',
      position: 'relative'
    }}>
      {/* Toast Notifications Container */}
      {toasts.length > 0 && (
        <div 
          role="alert" 
          aria-live="polite"
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          {toasts.map(toast => (
            <div
              key={toast.id}
              style={{
                padding: '12px 20px',
                borderRadius: 8,
                background: toast.type === 'success' ? 'var(--info-bg)' 
                  : toast.type === 'error' ? 'var(--danger-bg)' 
                  : 'var(--info-bg)',
                color: toast.type === 'success' ? 'var(--primary-text)' 
                  : toast.type === 'error' ? 'var(--danger-text)' 
                  : 'var(--primary-text)',
                border: `1px solid ${toast.type === 'success' ? 'var(--success-border)' 
                  : toast.type === 'error' ? 'var(--danger-light)' 
                  : 'var(--primary-border)'}`,
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                fontWeight: 500,
                fontSize: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                animation: 'slideIn 0.2s ease-out'
              }}
            >
              <span>{toast.type === 'success' ? '✓' : toast.type === 'error' ? '✗' : 'ℹ'}</span>
              {toast.message}
            </div>
          ))}
        </div>
      )}

      {/* Left Navigation */}
      <StudyHierarchyNav
        studyTitle={study.title}
        items={navItems}
        activeItemId={activeSection}
        onItemSelect={handleNavSelect}
        collapsed={navCollapsed}
        onToggleCollapse={() => setNavCollapsed(!navCollapsed)}
      />

      {/* Main Content Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ 
          padding: '16px 24px', 
          borderBottom: '1px solid var(--border)', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          background: 'var(--panel-bg)'
        }}>
          <div>
            <div style={{ 
              fontSize: 11, 
              color: 'var(--muted)', 
              textTransform: 'uppercase', 
              fontWeight: 600, 
              marginBottom: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}>
              {viewMode ? '👁️ View Mode' : isDesignMode ? '🛠️ Study Design' : '📊 Study Overview'}
              <span style={{ 
                padding: '2px 8px', 
                borderRadius: 4, 
                background: viewMode ? 'var(--muted)' : statusBadge.bg, 
                color: viewMode ? 'white' : statusBadge.color,
                fontSize: 10
              }}>
                {viewMode ? 'Read Only' : statusBadge.text}
              </span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{study.title}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={onClose}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: 'var(--text)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              ✕ Close
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div style={{ flex: 1, padding: 24, overflowY: 'auto', background: 'var(--bg)' }}>
          {renderContent()}
        </div>
      </div>

      {/* Invite Participants Modal */}
      {showInvitePanel && (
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
            maxWidth: 900,
            width: '90%',
            maxHeight: '90vh',
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{
              padding: '16px 24px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Invite Participants to {study.title}</h2>
              <button
                onClick={() => setShowInvitePanel(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: 'var(--text)',
                  padding: '0 8px'
                }}
              >
                ×
              </button>
            </div>
            <div style={{ padding: 20 }}>
              <ParticipantInvitePanel
                studyId={Number(study.id)}
                onCancel={() => setShowInvitePanel(false)}
                onInvited={(count) => {
                  setShowInvitePanel(false);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Reviewer Invite Panel Modal */}
      {showReviewerInvitePanel && (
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
            background: 'var(--card-bg)',
            borderRadius: 12,
            width: '90%',
            maxWidth: 700,
            maxHeight: '85vh',
            overflow: 'auto',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(59, 130, 246, 0.1))'
            }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--text)' }}>
                Invite Reviewers
              </h3>
              <button
                onClick={() => setShowReviewerInvitePanel(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: 'var(--muted)',
                  lineHeight: 1
                }}
              >
                ×
              </button>
            </div>
            <div style={{ padding: 20, background: 'var(--panel-bg)' }}>
              <ReviewerInvitePanel
                studyId={Number(study.id)}
                onCancel={() => setShowReviewerInvitePanel(false)}
                onInvited={(count) => {
                  setShowReviewerInvitePanel(false);
                  fetchStudyReviewers();
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Start Study Confirmation Modal */}
      <StartStudyConfirmModal
        isOpen={showStartConfirmModal}
        onClose={() => setShowStartConfirmModal(false)}
        onConfirm={async () => {
          if (onStartStudy) {
            setStartingStudy(true);
            try {
              await onStartStudy();
              setShowStartConfirmModal(false);
            } catch (err) {
              console.error('Failed to start study:', err);
            } finally {
              setStartingStudy(false);
            }
          }
        }}
        studyTitle={study.title}
        approvedParticipantCount={approvedParticipants.length}
        taskCount={study.tasks?.length || study.task_count || 0}
        isLoading={startingStudy}
      />

      {/* View Quiz Modal */}
      {viewingQuizParticipant && (
        <div 
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-quiz-modal-title"
          style={{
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
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setViewingQuizParticipant(null);
              setQuizAttemptDetails(null);
            }
          }}
        >
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: 16,
            maxWidth: 700,
            width: '90%',
            maxHeight: '85vh',
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '20px 24px',
              borderBottom: '1px solid var(--border)',
              background: 'var(--info-bg)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h2 id="view-quiz-modal-title" style={{ margin: 0, fontSize: 18, color: 'var(--primary-text)', display: 'flex', alignItems: 'center', gap: 10 }}>
                  📝 Quiz Responses
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--primary-text)', opacity: 0.8 }}>
                  {viewingQuizParticipant.full_name || viewingQuizParticipant.name || viewingQuizParticipant.email}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                {viewingQuizParticipant.quiz_score !== undefined && viewingQuizParticipant.quiz_score !== null && (
                  <div style={{ 
                    padding: '8px 16px', 
                    background: viewingQuizParticipant.quiz_score >= (study.activeQuiz?.passing_threshold || 70) ? 'var(--info-bg)' : 'var(--danger-bg)',
                    borderRadius: 8,
                    fontWeight: 700,
                    fontSize: 16,
                    color: viewingQuizParticipant.quiz_score >= (study.activeQuiz?.passing_threshold || 70) ? 'var(--primary-text)' : 'var(--danger-text)'
                  }}>
                    Score: {viewingQuizParticipant.quiz_score.toFixed(0)}%
                  </div>
                )}
                <button
                  onClick={() => {
                    setViewingQuizParticipant(null);
                    setQuizAttemptDetails(null);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    fontSize: 24,
                    cursor: 'pointer',
                    color: 'var(--primary-text)',
                    padding: '0 8px',
                    lineHeight: 1
                  }}
                >
                  ×
                </button>
              </div>
            </div>
            
            {/* Modal Body */}
            <div style={{ padding: 24, overflowY: 'auto', flex: 1 }}>
              {loadingQuizDetails ? (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{ 
                    display: 'inline-block', 
                    width: 40, 
                    height: 40, 
                    border: '3px solid var(--border)', 
                    borderTopColor: 'var(--accent)', 
                    borderRadius: '50%', 
                    animation: 'spin 1s linear infinite',
                    marginBottom: 16
                  }} />
                  <div style={{ color: 'var(--muted)' }}>Loading quiz details...</div>
                </div>
              ) : quizAttemptDetails ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* Quiz Info */}
                  <div style={{ 
                    padding: 16, 
                    background: 'var(--bg)', 
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 15 }}>{quizAttemptDetails.quiz_title || 'Screening Quiz'}</div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                        {quizAttemptDetails.questions?.length || 0} question(s) answered
                      </div>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                      Participant: {quizAttemptDetails.participant_name || quizAttemptDetails.participant_email || 'Unknown'}
                    </div>
                  </div>

                  {/* Questions and Responses */}
                  {quizAttemptDetails.questions && quizAttemptDetails.questions.length > 0 ? (
                    quizAttemptDetails.questions.map((question: any, idx: number) => (
                      <div 
                        key={idx}
                        style={{ 
                          padding: 20, 
                          background: 'var(--panel-bg)', 
                          borderRadius: 12,
                          border: `2px solid ${question.is_correct ? 'var(--success-border)' : question.is_correct === false ? 'var(--danger-light)' : 'var(--border)'}`
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                          <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--muted)' }}>
                            Question {idx + 1}
                          </div>
                          {question.is_correct !== undefined && (
                            <span style={{ 
                              padding: '4px 10px', 
                              borderRadius: 6, 
                              background: question.is_correct ? 'var(--info-bg)' : 'var(--danger-bg)',
                              color: question.is_correct ? 'var(--primary-text)' : 'var(--danger-text)',
                              fontSize: 12,
                              fontWeight: 600
                            }}>
                              {question.is_correct ? '✓ Correct' : '✗ Incorrect'}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 12 }}>
                          {question.text || 'Question text not available'}
                        </div>
                        <div style={{ 
                          padding: 12, 
                          background: 'var(--bg)', 
                          borderRadius: 8,
                          borderLeft: `4px solid ${question.is_correct ? 'var(--primary)' : question.is_correct === false ? 'var(--danger)' : 'var(--muted)'}`
                        }}>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Response:</div>
                          <div style={{ fontSize: 14 }}>
                            {(() => {
                              const resp = question.participant_response;
                              const options = question.answer_options;
                              
                              // Handle null/undefined
                              if (resp === null || resp === undefined) return 'No response';
                              
                              // Handle boolean (true/false questions)
                              if (typeof resp === 'boolean') return resp ? 'True' : 'False';
                              
                              // Handle numeric index - look up in answer_options
                              if (typeof resp === 'number' && Array.isArray(options) && options[resp] !== undefined) {
                                const option = options[resp];
                                // Handle option objects with text property
                                if (typeof option === 'object' && option !== null) {
                                  return option.text || option.label || option.value || JSON.stringify(option);
                                }
                                return String(option);
                              }
                              
                              // Handle string that looks like a number (index)
                              if (typeof resp === 'string' && /^\d+$/.test(resp) && Array.isArray(options)) {
                                const idx = parseInt(resp, 10);
                                if (options[idx] !== undefined) {
                                  const option = options[idx];
                                  if (typeof option === 'object' && option !== null) {
                                    return option.text || option.label || option.value || JSON.stringify(option);
                                  }
                                  return String(option);
                                }
                              }
                              
                              // Handle string "true"/"false"
                              if (typeof resp === 'string') {
                                if (resp.toLowerCase() === 'true') return 'True';
                                if (resp.toLowerCase() === 'false') return 'False';
                                return resp || 'No response';
                              }
                              
                              // Handle object/array
                              if (typeof resp === 'object') return JSON.stringify(resp);
                              
                              // Handle other types
                              return String(resp);
                            })()}
                          </div>
                        </div>
                        {question.correct_answer !== null && question.correct_answer !== undefined && question.is_correct === false && (
                          <div style={{ 
                            marginTop: 12,
                            padding: 12, 
                            background: 'var(--primary-bg)', 
                            borderRadius: 8,
                            borderLeft: '4px solid var(--primary)'
                          }}>
                            <div style={{ fontSize: 12, color: 'var(--primary-text)', marginBottom: 4 }}>Correct Answer:</div>
                            <div style={{ fontSize: 14, color: 'var(--primary-text)' }}>
                              {(() => {
                                const ans = question.correct_answer;
                                const options = question.answer_options;
                                
                                // Handle numeric index - look up in answer_options
                                if (typeof ans === 'number' && Array.isArray(options) && options[ans] !== undefined) {
                                  const option = options[ans];
                                  if (typeof option === 'object' && option !== null) {
                                    return option.text || option.label || option.value || JSON.stringify(option);
                                  }
                                  return String(option);
                                }
                                
                                // Handle string that looks like a number (index)
                                if (typeof ans === 'string' && /^\d+$/.test(ans) && Array.isArray(options)) {
                                  const idx = parseInt(ans, 10);
                                  if (options[idx] !== undefined) {
                                    const option = options[idx];
                                    if (typeof option === 'object' && option !== null) {
                                      return option.text || option.label || option.value || JSON.stringify(option);
                                    }
                                    return String(option);
                                  }
                                }
                                
                                if (typeof ans === 'boolean') return ans ? 'True' : 'False';
                                if (typeof ans === 'string') {
                                  if (ans.toLowerCase() === 'true') return 'True';
                                  if (ans.toLowerCase() === 'false') return 'False';
                                  return ans;
                                }
                                return String(ans);
                              })()}
                            </div>
                          </div>
                        )}
                        {question.ai_explanation && (
                          <div style={{ 
                            marginTop: 12,
                            padding: 12, 
                            background: 'var(--primary-bg)', 
                            borderRadius: 8,
                            borderLeft: '4px solid var(--primary)'
                          }}>
                            <div style={{ fontSize: 12, color: 'var(--primary-text)', marginBottom: 4 }}>AI Explanation:</div>
                            <div style={{ fontSize: 14, color: 'var(--primary-text)' }}>
                              {question.ai_explanation}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                      No response details available
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                  Failed to load quiz details. Please try again.
                </div>
              )}
            </div>
            
            {/* Modal Footer */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12
            }}>
              <button
                onClick={() => {
                  setViewingQuizParticipant(null);
                  setQuizAttemptDetails(null);
                }}
                style={{
                  padding: '10px 20px',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 14
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Confirmation Modal */}
      {rejectModalOpen && (
        <div 
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
          style={{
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
          }}
        >
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: 16,
            maxWidth: 480,
            width: '90%',
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '20px 24px',
              borderBottom: '1px solid var(--border)',
              background: 'var(--danger-bg)'
            }}>
              <h2 id="reject-modal-title" style={{ margin: 0, fontSize: 20, color: 'var(--danger-text)', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span aria-hidden="true" style={{ fontSize: 24 }}>⚠️</span>
                Reject Participant
              </h2>
            </div>
            
            {/* Modal Body */}
            <div style={{ padding: 24 }}>
              <p style={{ margin: '0 0 16px', color: 'var(--text)' }}>
                Are you sure you want to reject <strong>{rejectingParticipantName}</strong> from this study?
              </p>
              
              <div style={{ marginBottom: 20 }}>
                <label style={{ 
                  display: 'block', 
                  marginBottom: 8, 
                  fontWeight: 600, 
                  fontSize: 14,
                  color: 'var(--text)'
                }}>
                  Rejection Reason (optional)
                </label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Provide a reason for rejection (will be sent to participant via email)..."
                  style={{
                    width: '100%',
                    minHeight: 100,
                    padding: 12,
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    fontSize: 14,
                    resize: 'vertical',
                    fontFamily: 'inherit'
                  }}
                />
              </div>
              
              <div style={{ 
                background: 'var(--warning-bg)', 
                borderRadius: 8, 
                padding: 12, 
                fontSize: 13,
                color: 'var(--warning-text)'
              }}>
                <strong>Note:</strong> The participant will receive an email notification about this decision.
              </div>
            </div>
            
            {/* Modal Footer */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12
            }}>
              <button
                onClick={() => {
                  setRejectModalOpen(false);
                  setRejectingParticipantId(null);
                  setRejectionReason('');
                }}
                style={{
                  padding: '10px 20px',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 14
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmRejectParticipant}
                disabled={actionLoading === rejectingParticipantId}
                style={{
                  padding: '10px 20px',
                  background: actionLoading === rejectingParticipantId ? 'var(--hover-bg)' : 'var(--danger)',
                  color: actionLoading === rejectingParticipantId ? 'var(--muted)' : 'white',
                  border: 'none',
                  borderRadius: 8,
                  cursor: actionLoading === rejectingParticipantId ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                  fontSize: 14
                }}
              >
                {actionLoading === rejectingParticipantId ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Evaluation Details Modal */}
      {selectedEvaluationId && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 20
        }}>
          <div style={{
            background: 'var(--card-bg)',
            borderRadius: 16,
            maxWidth: '95vw',
            maxHeight: '95vh',
            width: 1200,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '20px 24px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>
                📋 Evaluation Details
              </h2>
              <button
                onClick={() => {
                  setSelectedEvaluationId(null);
                  setEvaluationDetails(null);
                  setEvaluationArtifactContents({});
                  setSelectedEvaluationArtifactId(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: 'var(--muted)',
                  padding: 4
                }}
              >
                ×
              </button>
            </div>

            {/* Modal Body */}
            <div style={{
              padding: 24,
              overflowY: 'auto',
              flex: 1
            }}>
              {loadingEvaluationDetails ? (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
                  <p style={{ color: 'var(--muted)' }}>Loading evaluation details...</p>
                </div>
              ) : evaluationDetails ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                  {/* Task Info */}
                  <div style={{
                    background: 'rgba(59, 130, 246, 0.05)',
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid rgba(59, 130, 246, 0.2)'
                  }}>
                    <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                      {evaluationDetails.task?.title || 'Task'}
                    </h3>
                    <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>
                      {evaluationDetails.task?.description || 'No description'}
                    </p>
                  </div>

                  {/* Template Lab Responses - Same style as ReviewerEvaluationViewer */}
                  {evaluationDetails.task?.rating_criteria && evaluationDetails.task.rating_criteria.length > 0 && (
                    <div>
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: 12, 
                        marginBottom: 16,
                        padding: 16,
                        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.08) 0%, rgba(59, 130, 246, 0.08) 100%)',
                        borderRadius: 12,
                        border: '1px solid rgba(139, 92, 246, 0.2)'
                      }}>
                        <span style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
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
                        {(evaluationDetails.task.rating_criteria || []).map((question: any, index: number) => {
                          const questionId = String(question.id || `q${index}`);
                          const response = evaluationDetails.participant_work?.question_responses?.[questionId];
                          const questionType = question.type || 'unknown';

                          return (
                            <div 
                              key={questionId}
                              style={{
                                background: 'var(--bg)',
                                padding: 20,
                                borderRadius: 12,
                                border: '1px solid var(--border)',
                                boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                              }}
                            >
                              {/* Question Header */}
                              <div style={{ 
                                display: 'flex', 
                                justifyContent: 'space-between', 
                                alignItems: 'flex-start', 
                                marginBottom: 12 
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
                                    {question.prompt || question.criterion || question.question || `Question ${index + 1}`}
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
                                  artifacts={evaluationDetails?.artifacts || []}
                                  artifactContents={evaluationArtifactContents}
                                  annotations={Array.isArray(response.value) ? response.value as AnnotationEntry[] : []}
                                  onAnnotationsChange={() => {}}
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
                                <CodeEditResponseDisplay 
                                  response={response}
                                  artifacts={evaluationDetails?.artifacts || []}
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

                  {/* Artifacts with Participant Annotations */}
                  {evaluationDetails.artifacts && evaluationDetails.artifacts.length > 0 && (
                    <div>
                      <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                        📁 Artifacts with Participant Annotations
                      </h3>
                      
                      {/* Artifact tabs */}
                      <div style={{ 
                        display: 'flex', 
                        gap: 8, 
                        marginBottom: 16,
                        flexWrap: 'wrap'
                      }}>
                        {evaluationDetails.artifacts.map((artifact: any) => {
                          const annotationCount = getEvaluationArtifactAnnotations(artifact.id).length;
                          return (
                            <button
                              key={artifact.id}
                              onClick={() => setSelectedEvaluationArtifactId(artifact.id)}
                              style={{
                                padding: '8px 16px',
                                background: selectedEvaluationArtifactId === artifact.id 
                                  ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)' 
                                  : 'var(--panel-bg)',
                                color: selectedEvaluationArtifactId === artifact.id ? 'white' : 'var(--text)',
                                border: '1px solid var(--border)',
                                borderRadius: 8,
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 500,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8
                              }}
                            >
                              📄 {artifact.title || artifact.filename}
                              {annotationCount > 0 && (
                                <span style={{
                                  background: selectedEvaluationArtifactId === artifact.id 
                                    ? 'rgba(255,255,255,0.3)' 
                                    : 'var(--warning)',
                                  color: 'white',
                                  padding: '2px 6px',
                                  borderRadius: 10,
                                  fontSize: 11,
                                  fontWeight: 600
                                }}>
                                  {annotationCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected artifact viewer */}
                      {selectedEvaluationArtifactId && (() => {
                        const artifact = evaluationDetails.artifacts.find((a: any) => a.id === selectedEvaluationArtifactId);
                        if (!artifact) return null;
                        
                        const content = evaluationArtifactContents[artifact.id];
                        const filename = artifact.filename || artifact.title || '';
                        const fileExt = filename.split('.').pop()?.toLowerCase() || '';
                        const artifactAnnotations = getEvaluationArtifactAnnotations(artifact.id);
                        const isPdf = fileExt === 'pdf' || artifact.mime_type?.includes('pdf');
                        
                        return (
                          <div style={{
                            background: 'var(--panel-bg)',
                            borderRadius: 12,
                            border: '1px solid var(--border)',
                            overflow: 'hidden'
                          }}>
                            {/* Artifact header */}
                            <div style={{
                              padding: '12px 16px',
                              borderBottom: '1px solid var(--border)',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            }}>
                              <div>
                                <div style={{ fontWeight: 600, color: 'var(--text)' }}>
                                  {artifact.title || artifact.filename}
                                </div>
                                {artifact.description && (
                                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                                    {artifact.description}
                                  </div>
                                )}
                              </div>
                              <div style={{ display: 'flex', gap: 8 }}>
                                {artifactAnnotations.length > 0 && (
                                  <span style={{
                                    background: 'rgba(245, 158, 11, 0.1)',
                                    color: 'var(--warning)',
                                    padding: '4px 10px',
                                    borderRadius: 6,
                                    fontSize: 12,
                                    fontWeight: 500
                                  }}>
                                    💬 {artifactAnnotations.length} annotation{artifactAnnotations.length !== 1 ? 's' : ''}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Artifact content */}
                            <div style={{ padding: 16 }}>
                              {content === undefined ? (
                                <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                                  <div style={{ fontSize: 32, marginBottom: 8 }}>⏳</div>
                                  Loading artifact...
                                </div>
                              ) : content === 'ERROR_LOADING_CONTENT' ? (
                                <div style={{ textAlign: 'center', padding: 40, color: 'var(--danger)' }}>
                                  <div style={{ fontSize: 32, marginBottom: 8 }}>❌</div>
                                  Failed to load content
                                </div>
                              ) : content === 'UNSUPPORTED_FILE_TYPE' ? (
                                <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                                  <div style={{ fontSize: 32, marginBottom: 8 }}>📄</div>
                                  Preview not available for this file type
                                </div>
                              ) : content === 'IMAGE_FILE' ? (
                                <div style={{ textAlign: 'center' }}>
                                  <img
                                    src={`${API}/api/artifacts/${artifact.id}/preview`}
                                    alt={artifact.title}
                                    style={{ maxWidth: '100%', maxHeight: 400, objectFit: 'contain', borderRadius: 8 }}
                                  />
                                </div>
                              ) : isPdf ? (
                                <div style={{ width: '100%', minHeight: 500 }}>
                                  <PdfAnnotationViewer
                                    artifactId={artifact.id}
                                    fileUrl={content}
                                    initialPage={1}
                                    readOnly={true}
                                    externalAnnotations={artifactAnnotations}
                                  />
                                </div>
                              ) : (
                                <div style={{
                                  fontFamily: 'Monaco, Menlo, "Courier New", monospace',
                                  fontSize: 12,
                                  background: 'var(--code-bg)',
                                  color: 'var(--code-text)',
                                  padding: 16,
                                  borderRadius: 8,
                                  maxHeight: 400,
                                  overflow: 'auto',
                                  whiteSpace: 'pre-wrap'
                                }}>
                                  {content}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Text Annotations Summary */}
                  {evaluationDetails.participant_work?.annotations && 
                   evaluationDetails.participant_work.annotations.length > 0 && (
                    <div>
                      <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                        ✏️ Text Annotations ({evaluationDetails.participant_work.annotations.length})
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {evaluationDetails.participant_work.annotations.slice(0, 5).map((ann: any, idx: number) => (
                          <div
                            key={ann.id || idx}
                            style={{
                              background: 'var(--panel-bg)',
                              padding: 12,
                              borderRadius: 8,
                              border: '1px solid var(--border)',
                              fontSize: 13
                            }}
                          >
                            {ann.highlighted_text && (
                              <div style={{
                                background: 'rgba(245, 158, 11, 0.1)',
                                borderLeft: '3px solid var(--warning)',
                                padding: 8,
                                marginBottom: 8,
                                borderRadius: '0 4px 4px 0',
                                fontFamily: 'monospace',
                                fontSize: 12
                              }}>
                                {ann.highlighted_text}
                              </div>
                            )}
                            <div style={{ color: 'var(--text)' }}>
                              {ann.annotation_text}
                            </div>
                            {ann.line_number && (
                              <div style={{ color: 'var(--muted)', fontSize: 11, marginTop: 4 }}>
                                Line {ann.line_number}
                              </div>
                            )}
                          </div>
                        ))}
                        {evaluationDetails.participant_work.annotations.length > 5 && (
                          <div style={{ 
                            textAlign: 'center', 
                            padding: 8, 
                            color: 'var(--muted)', 
                            fontSize: 12 
                          }}>
                            ... and {evaluationDetails.participant_work.annotations.length - 5} more annotations
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Reviewer's Evaluation */}
                  {evaluationDetails.my_review && (
                    <div>
                      <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                        ⭐ Reviewer's Assessment
                      </h3>
                      <div style={{
                        background: 'var(--panel-bg)',
                        padding: 16,
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12
                      }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Quality</div>
                            <div style={{
                              fontSize: 24,
                              fontWeight: 700,
                              color: evaluationDetails.my_review.quality_score >= 8 ? 'var(--success)' : 
                                     evaluationDetails.my_review.quality_score >= 6 ? 'var(--warning)' : 'var(--danger)'
                            }}>
                              {evaluationDetails.my_review.quality_score || '-'}/10
                            </div>
                          </div>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Consistency</div>
                            <div style={{
                              fontSize: 24,
                              fontWeight: 700,
                              color: evaluationDetails.my_review.consistency_score >= 8 ? 'var(--success)' : 
                                     evaluationDetails.my_review.consistency_score >= 6 ? 'var(--warning)' : 'var(--danger)'
                            }}>
                              {evaluationDetails.my_review.consistency_score || '-'}/10
                            </div>
                          </div>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Completeness</div>
                            <div style={{
                              fontSize: 24,
                              fontWeight: 700,
                              color: evaluationDetails.my_review.completeness_score >= 8 ? 'var(--success)' : 
                                     evaluationDetails.my_review.completeness_score >= 6 ? 'var(--warning)' : 'var(--danger)'
                            }}>
                              {evaluationDetails.my_review.completeness_score || '-'}/10
                            </div>
                          </div>
                        </div>
                        {evaluationDetails.my_review.review_notes && (
                          <div>
                            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Notes:</div>
                            <div style={{
                              padding: 12,
                              background: 'var(--bg)',
                              borderRadius: 6,
                              fontSize: 14,
                              color: 'var(--text)'
                            }}>
                              {evaluationDetails.my_review.review_notes}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{ fontSize: 48, marginBottom: 16 }}>❌</div>
                  <p style={{ color: 'var(--muted)' }}>Failed to load evaluation details</p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'flex-end'
            }}>
              <button
                onClick={() => {
                  setSelectedEvaluationId(null);
                  setEvaluationDetails(null);
                  setEvaluationArtifactContents({});
                  setSelectedEvaluationArtifactId(null);
                }}
                style={{
                  padding: '10px 20px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 14
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudyDesignWorkspace;
