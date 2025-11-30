import React, { useState, useEffect, useCallback } from 'react';
import StudyHierarchyNav, { NavItem } from './StudyHierarchyNav';
import ParticipantInvitePanel from './ParticipantInvitePanel';
import StudyStatusBanner from './StudyStatusBanner';
import StartStudyConfirmModal from './StartStudyConfirmModal';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || ''; } catch { return ''; }
};

// Study status type
export type StudyStatus = 'draft' | 'active' | 'in_progress' | 'paused' | 'completed' | 'archived';

// Types
export interface Artifact {
  id: number | string;
  name?: string;
  title?: string;
  filename?: string;
  type?: string;
  url?: string;
}

export interface Task {
  id: number | string;
  title: string;
  description?: string;
  task_type?: string;
  evaluation_method?: string;
  artifacts_count?: number;
}

export interface Quiz {
  id: number;
  title: string;
  description: string;
  type: string;
  question_count: number;
  passing_threshold?: number;
  time_limit_minutes?: number;
  instructions?: string;
  is_active: boolean;
  created_at: string;
}

export interface Participant {
  id: number | string;
  participant_id: number;
  name?: string;
  full_name?: string;
  email?: string;
  enrollment_status?: string;
  quiz_score?: number;
}

export interface StudyData {
  id: number | string;
  title: string;
  description?: string;
  status?: StudyStatus;
  tasks?: Task[];
  participants?: Participant[];
  hasQuiz?: boolean;
  activeQuiz?: Quiz;
  task_count?: number;
  created_at?: string;
  end_date?: string;
  paused_from_status?: string;
}

export interface StudyDesignWorkspaceProps {
  study: StudyData;
  onClose: () => void;
  onInviteParticipant?: () => void;
  onCreateQuiz?: () => void;
  onAddQuiz?: () => void;
  onAddTask?: () => void;
  onEditTask?: (taskId: number | string) => void;
  onPreviewTask?: (taskId: number | string) => void;
  onDeleteArtifact?: (artifactId: number | string) => void;
  onPreviewArtifact?: (artifact: Artifact) => void;
  onDownloadArtifact?: (artifact: Artifact) => void;
  onViewQuiz?: () => void;
  onActivateStudy?: () => void;
  onStartStudy?: () => void;
  onPauseStudy?: () => void;
  onResumeStudy?: () => void;
  onCompleteStudy?: () => void;
  onArchiveStudy?: () => void;
  onReopenStudy?: () => void;
  onSwitchToMonitor?: () => void;
  onStudyStatusChanged?: (newStatus: StudyStatus) => void;
}

/**
 * Study Design Workspace - For configuring studies before activation.
 * Uses sidebar navigation matching the monitoring dashboard layout.
 * Allows full editing of tasks, quizzes, artifacts, and invitations.
 */
const StudyDesignWorkspace: React.FC<StudyDesignWorkspaceProps> = ({
  study,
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
  onSwitchToMonitor,
  onStudyStatusChanged,
}) => {
  const [activeSection, setActiveSection] = useState('overview');
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [studyArtifacts, setStudyArtifacts] = useState<Artifact[]>([]);
  const [loadingArtifacts, setLoadingArtifacts] = useState(false);
  const [showStartConfirmModal, setShowStartConfirmModal] = useState(false);
  const [startingStudy, setStartingStudy] = useState(false);

  // Determine study status booleans
  const isDraft = !study.status || study.status === 'draft';
  const isActive = study.status === 'active';
  const isInProgress = study.status === 'in_progress';
  const isPaused = study.status === 'paused';
  const isCompleted = study.status === 'completed';
  const isArchived = study.status === 'archived';
  
  // Can edit = draft only (used for hiding edit buttons)
  const canEdit = isDraft;
  // Is running = active or in_progress
  const isRunning = isActive || isInProgress;
  // Legacy alias for compatibility
  const isDesignMode = isDraft;

  // Count approved participants for "Start Study" button
  const approvedParticipants = study.participants?.filter(p => p.enrollment_status === 'approved') || [];
  const quizCompletedParticipants = study.participants?.filter(p => p.enrollment_status === 'quiz_completed') || [];
  const activeParticipants = study.participants?.filter(p => p.enrollment_status === 'active') || [];
  const completedParticipants = study.participants?.filter(p => p.enrollment_status === 'completed') || [];
  const hasApprovedParticipants = approvedParticipants.length > 0;
  const totalParticipants = study.participants?.length || 0;

  // Fetch artifacts for the study
  const fetchStudyArtifacts = useCallback(async () => {
    setLoadingArtifacts(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${study.id}/artifacts/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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

  useEffect(() => {
    fetchStudyArtifacts();
  }, [fetchStudyArtifacts]);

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

    // Overview is always first
    items.push({
      id: 'overview',
      label: 'Overview',
      icon: '📋',
      type: 'item',
      badge: isDraft && !isReadyToActivate 
        ? { text: 'Setup', color: '#f59e0b' } 
        : isActive 
          ? { text: 'Recruiting', color: '#22c55e' }
          : isInProgress
            ? { text: `${completionPercentage}%`, color: '#3b82f6' }
            : undefined,
    });

    // Draft: Show all editable sections
    if (isDraft) {
      items.push(
        {
          id: 'tasks',
          label: 'Evaluation Tasks',
          icon: '📝',
          type: 'item',
          count: study.tasks?.length || study.task_count || 0,
          badge: !readinessChecks.hasTasks ? { text: 'Required', color: '#ef4444' } : undefined,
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
          badge: study.hasQuiz ? { text: 'Set', color: '#10b981' } : { text: 'Required', color: '#ef4444' },
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: study.participants?.length || 0,
        },
        {
          id: 'settings',
          label: 'Study Settings',
          icon: '⚙️',
          type: 'item',
        }
      );
    }

    // Active: Recruitment-focused navigation
    if (isActive) {
      items.push(
        {
          id: 'invitations',
          label: 'Invitations',
          icon: '✉️',
          type: 'item',
          count: study.participants?.filter(p => p.enrollment_status === 'invited').length || 0,
        },
        {
          id: 'quiz-results',
          label: 'Quiz Results',
          icon: '📊',
          type: 'item',
          count: quizCompletedParticipants.length,
        },
        {
          id: 'approvals',
          label: 'Approvals',
          icon: '✅',
          type: 'item',
          count: approvedParticipants.length,
          badge: quizCompletedParticipants.length > 0 ? { text: 'Pending', color: '#f59e0b' } : undefined,
        },
        {
          id: 'participants',
          label: 'All Participants',
          icon: '👥',
          type: 'item',
          count: study.participants?.length || 0,
        }
      );
    }

    // In Progress: Progress monitoring navigation
    if (isInProgress) {
      items.push(
        {
          id: 'progress',
          label: 'Progress',
          icon: '📈',
          type: 'item',
          badge: { text: `${completionPercentage}%`, color: completionPercentage >= 75 ? '#10b981' : completionPercentage >= 50 ? '#f59e0b' : '#ef4444' },
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: activeParticipants.length,
        },
        {
          id: 'tasks',
          label: 'Task Progress',
          icon: '📝',
          type: 'item',
          count: study.tasks?.length || study.task_count || 0,
        },
        {
          id: 'activity',
          label: 'Activity',
          icon: '🔔',
          type: 'item',
        }
      );
    }

    // Paused: Show status and resume options
    if (isPaused) {
      items.push(
        {
          id: 'status',
          label: 'Pause Status',
          icon: '⏸️',
          type: 'item',
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: study.participants?.length || 0,
        }
      );
    }

    // Completed: Results navigation
    if (isCompleted) {
      items.push(
        {
          id: 'results',
          label: 'Results',
          icon: '📊',
          type: 'item',
        },
        {
          id: 'participants',
          label: 'Participants',
          icon: '👥',
          type: 'item',
          count: completedParticipants.length,
        },
        {
          id: 'tasks',
          label: 'Task Results',
          icon: '📝',
          type: 'item',
          count: study.tasks?.length || study.task_count || 0,
        },
        {
          id: 'export',
          label: 'Export Data',
          icon: '📥',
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
        }
      );
    }

    // Add read-only info section for non-draft statuses
    if (!isDraft) {
      items.push({
        id: 'info',
        label: 'Study Info',
        icon: 'ℹ️',
        type: 'item',
      });
    }

    return items;
  };

  const navItems = buildNavItems();

  // Get status badge styling
  const getStatusBadge = (status?: StudyStatus) => {
    switch (status) {
      case 'active':
        return { bg: '#dcfce7', color: '#166534', text: 'Active', icon: '🟢' };
      case 'in_progress':
        return { bg: '#dbeafe', color: '#1e40af', text: 'In Progress', icon: '🔄' };
      case 'draft':
        return { bg: '#fef3c7', color: '#92400e', text: 'Draft', icon: '📝' };
      case 'paused':
        return { bg: '#fef3c7', color: '#92400e', text: 'Paused', icon: '⏸️' };
      case 'completed':
        return { bg: '#d1fae5', color: '#065f46', text: 'Completed', icon: '✅' };
      case 'archived':
        return { bg: '#f3f4f6', color: '#6b7280', text: 'Archived', icon: '📦' };
      default:
        return { bg: '#fef3c7', color: '#92400e', text: 'Draft', icon: '📝' };
    }
  };

  const statusBadge = getStatusBadge(study.status);

  // Handle navigation
  const handleNavSelect = (itemId: string) => {
    if (itemId === 'refresh') {
      fetchStudyArtifacts();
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
        {isActive && onSwitchToMonitor && (
          <button
            onClick={onSwitchToMonitor}
            style={{
              padding: '10px 20px',
              background: '#8b5cf6',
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
          <div style={{ fontSize: 32, fontWeight: 700, color: '#3b82f6', marginBottom: 4 }}>
            {study.tasks?.length || study.task_count || 0}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Evaluation Tasks</div>
        </div>
        <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: '#10b981', marginBottom: 4 }}>
            {study.hasQuiz ? '1' : '0'}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Main Quiz</div>
        </div>
        <div style={{ padding: 20, background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: '#8b5cf6', marginBottom: 4 }}>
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
                background: readinessChecks.hasTasks ? '#dcfce7' : '#fee2e2',
                color: readinessChecks.hasTasks ? '#166534' : '#991b1b',
                fontSize: 14
              }}>
                {readinessChecks.hasTasks ? '✓' : '!'}
              </span>
              <span style={{ 
                color: readinessChecks.hasTasks ? 'var(--text)' : '#991b1b',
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
                background: readinessChecks.hasQuiz ? '#dcfce7' : '#fee2e2',
                color: readinessChecks.hasQuiz ? '#166534' : '#991b1b',
                fontSize: 14
              }}>
                {readinessChecks.hasQuiz ? '✓' : '!'}
              </span>
              <span style={{ 
                color: readinessChecks.hasQuiz ? 'var(--text)' : '#991b1b',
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
                    background: '#3b82f6',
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
                background: readinessChecks.hasDescription ? '#dcfce7' : '#fef3c7',
                color: readinessChecks.hasDescription ? '#166534' : '#92400e',
                fontSize: 14
              }}>
                {readinessChecks.hasDescription ? '✓' : '~'}
              </span>
              <span style={{ color: 'var(--text)' }}>
                Study description provided {!readinessChecks.hasDescription && '(optional)'}
              </span>
            </div>
          </div>

          {/* Activate Button */}
          <div style={{ marginTop: 20, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
            <button
              onClick={onActivateStudy}
              disabled={!isReadyToActivate}
              style={{
                padding: '12px 24px',
                background: isReadyToActivate ? '#10b981' : '#d1d5db',
                color: isReadyToActivate ? 'white' : '#6b7280',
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
              🚀 Activate Study
            </button>
            {!isReadyToActivate && (
              <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                Complete all required items above to activate your study
              </p>
            )}
          </div>
        </div>
      )}

      {/* Active Study Notice with Actions */}
      {isActive && (
        <div style={{ 
          background: '#dcfce7', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid #86efac' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>🟢</span>
            <div>
              <div style={{ fontWeight: 700, color: '#166534' }}>Study is Active - Recruiting</div>
              <div style={{ fontSize: 13, color: '#15803d' }}>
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
              <div style={{ fontSize: 20, fontWeight: 700, color: '#166534' }}>{quizCompletedParticipants.length}</div>
              <div style={{ fontSize: 12, color: '#15803d' }}>Awaiting Approval</div>
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: '#166534' }}>{approvedParticipants.length}</div>
              <div style={{ fontSize: 12, color: '#15803d' }}>Approved</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {/* Start Study Button - Only show when there are approved participants */}
            {onStartStudy && (
              <button
                onClick={() => setShowStartConfirmModal(true)}
                disabled={!hasApprovedParticipants}
                style={{
                  padding: '10px 20px',
                  background: hasApprovedParticipants ? '#059669' : '#9ca3af',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: hasApprovedParticipants ? 'pointer' : 'not-allowed',
                  fontWeight: 700,
                  fontSize: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
                title={!hasApprovedParticipants ? 'Approve at least one participant to start the study' : 'Begin the evaluation phase'}
              >
                🚀 Start Study
              </button>
            )}
            {onSwitchToMonitor && (
              <button
                onClick={onSwitchToMonitor}
                style={{
                  padding: '8px 16px',
                  background: '#8b5cf6',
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
                📊 View Monitoring Dashboard
              </button>
            )}
            {onPauseStudy && (
              <button
                onClick={onPauseStudy}
                style={{
                  padding: '8px 16px',
                  background: '#f59e0b',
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
          background: '#dbeafe', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid #93c5fd' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>🔄</span>
            <div>
              <div style={{ fontWeight: 700, color: '#1e40af' }}>Study In Progress</div>
              <div style={{ fontSize: 13, color: '#1d4ed8' }}>
                Participants are actively completing evaluation tasks. Monitor progress from the dashboard.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {onSwitchToMonitor && (
              <button
                onClick={onSwitchToMonitor}
                style={{
                  padding: '8px 16px',
                  background: '#8b5cf6',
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
                📊 View Monitoring Dashboard
              </button>
            )}
            {onPauseStudy && (
              <button
                onClick={onPauseStudy}
                style={{
                  padding: '8px 16px',
                  background: '#f59e0b',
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
            {onCompleteStudy && (
              <button
                onClick={onCompleteStudy}
                style={{
                  padding: '8px 16px',
                  background: '#3b82f6',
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
          background: '#fef3c7', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid #fcd34d' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>⏸️</span>
            <div>
              <div style={{ fontWeight: 700, color: '#92400e' }}>Study is Paused</div>
              <div style={{ fontSize: 13, color: '#a16207' }}>
                Participant access is temporarily suspended. You can make edits or resume when ready.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {onResumeStudy && (
              <button
                onClick={onResumeStudy}
                style={{
                  padding: '8px 16px',
                  background: '#10b981',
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
            {onCompleteStudy && (
              <button
                onClick={onCompleteStudy}
                style={{
                  padding: '8px 16px',
                  background: '#3b82f6',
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
          background: '#dbeafe', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid #93c5fd' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>✅</span>
            <div>
              <div style={{ fontWeight: 700, color: '#1e40af' }}>Study Completed</div>
              <div style={{ fontSize: 13, color: '#1d4ed8' }}>
                This study has been marked as complete. Results can be viewed and exported.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {onSwitchToMonitor && (
              <button
                onClick={onSwitchToMonitor}
                style={{
                  padding: '8px 16px',
                  background: '#8b5cf6',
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
            )}
            {onArchiveStudy && (
              <button
                onClick={onArchiveStudy}
                style={{
                  padding: '8px 16px',
                  background: '#6b7280',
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
        </div>
      )}

      {/* Archived Study Notice */}
      {study.status === 'archived' && (
        <div style={{ 
          background: '#f3f4f6', 
          borderRadius: 12, 
          padding: 20, 
          border: '1px solid #d1d5db' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <span style={{ fontSize: 24 }}>📦</span>
            <div>
              <div style={{ fontWeight: 700, color: '#374151' }}>Study Archived</div>
              <div style={{ fontSize: 13, color: '#6b7280' }}>
                This study has been archived. You can reopen it if needed.
              </div>
            </div>
          </div>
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
              background: '#10b981',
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
                background: '#3b82f6',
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
          border: '2px solid #3b82f6', 
          borderRadius: 12, 
          background: '#eff6ff' 
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div style={{ 
                width: 56, 
                height: 56, 
                borderRadius: 12, 
                background: '#3b82f6', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                fontSize: 28
              }}>
                📝
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 20, color: '#1e40af', marginBottom: 4 }}>
                  {study.activeQuiz.title}
                </div>
                <div style={{ fontSize: 14, color: '#1e3a8a' }}>
                  {study.activeQuiz.description || 'No description provided.'}
                </div>
              </div>
            </div>
            <button
              onClick={onViewQuiz}
              style={{
                padding: '8px 16px',
                background: 'white',
                color: '#1e40af',
                border: '1px solid #bfdbfe',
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
            borderTop: '1px solid #bfdbfe' 
          }}>
            <div>
              <div style={{ fontSize: 12, color: '#60a5fa', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>
                Questions
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#1e3a8a' }}>
                {study.activeQuiz.question_count || 0}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#60a5fa', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>
                Time Limit
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#1e3a8a' }}>
                {study.activeQuiz.time_limit_minutes ? `${study.activeQuiz.time_limit_minutes}m` : 'None'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#60a5fa', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>
                Passing Score
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#1e3a8a' }}>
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
          border: '2px dashed #3b82f6' 
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>❓</div>
          <div style={{ fontWeight: 600, fontSize: 18, marginBottom: 8, color: '#1e40af' }}>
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
                background: '#3b82f6',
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

  // Render Participants section
  const renderParticipants = () => {
    const getParticipantStatusBadge = (status?: string) => {
      switch (status) {
        case 'active':
          return { bg: '#dcfce7', color: '#166534', text: 'Active' };
        case 'approved':
          return { bg: '#dbeafe', color: '#1e40af', text: 'Approved' };
        case 'quiz_completed':
          return { bg: '#fef3c7', color: '#92400e', text: 'Pending Review' };
        case 'invited':
          return { bg: '#f3f4f6', color: '#4b5563', text: 'Invited' };
        case 'completed':
          return { bg: '#f3f4f6', color: '#374151', text: 'Completed' };
        case 'rejected':
          return { bg: '#fee2e2', color: '#991b1b', text: 'Rejected' };
        default:
          return { bg: '#f3f4f6', color: '#4b5563', text: status || 'Unknown' };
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
                background: isActive ? 'var(--accent)' : '#d1d5db',
                color: isActive ? 'white' : '#6b7280',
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
                          <span style={{ fontWeight: 600, color: p.quiz_score >= 50 ? '#166534' : '#991b1b' }}>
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
      </div>
    </div>
  );

  // Render content based on active section
  const renderContent = () => {
    switch (activeSection) {
      case 'overview':
        return renderOverview();
      case 'tasks':
        return renderTasks();
      case 'artifacts':
        return renderArtifacts();
      case 'quiz':
        return renderQuiz();
      case 'participants':
        return renderParticipants();
      case 'settings':
        return renderSettings();
      default:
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
      boxShadow: 'var(--card-shadow)' 
    }}>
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
              {isDesignMode ? '🛠️ Study Design' : '📊 Study Overview'}
              <span style={{ 
                padding: '2px 8px', 
                borderRadius: 4, 
                background: statusBadge.bg, 
                color: statusBadge.color,
                fontSize: 10
              }}>
                {statusBadge.text}
              </span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{study.title}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {isActive && onSwitchToMonitor && (
              <button
                onClick={onSwitchToMonitor}
                style={{
                  padding: '8px 16px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#8b5cf6',
                  color: 'white',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                📊 Monitor Progress
              </button>
            )}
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

        {/* Status Banner - shows prominent status info */}
        <StudyStatusBanner
          status={study.status}
          endDate={study.end_date}
          pausedFromStatus={study.paused_from_status}
        />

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
    </div>
  );
};

export default StudyDesignWorkspace;
