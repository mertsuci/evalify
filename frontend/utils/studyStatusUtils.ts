/**
 * Study Status Utilities for Evalify Platform
 * 
 * Centralized utility functions for study and enrollment status management.
 * Use these instead of inline status logic in components.
 */

import { 
  StudyStatus, 
  EnrollmentStatus, 
  StatusConfig, 
  StudyStatusFlags, 
  StudyActions 
} from '../types/study';

// ============================================================================
// Study Status Configuration
// ============================================================================

/**
 * Visual configuration for each study status
 */
const STUDY_STATUS_CONFIGS: Record<StudyStatus, StatusConfig> = {
  draft: {
    bg: '#fef3c7',
    color: '#92400e',
    icon: '📝',
    label: 'Draft',
    borderColor: '#fbbf24',
  },
  active: {
    bg: '#dcfce7',
    color: '#166534',
    icon: '🟢',
    label: 'Active',
    borderColor: '#22c55e',
  },
  in_progress: {
    bg: '#dbeafe',
    color: '#1e40af',
    icon: '🔄',
    label: 'In Progress',
    borderColor: '#3b82f6',
  },
  paused: {
    bg: '#fef3c7',
    color: '#92400e',
    icon: '⏸️',
    label: 'Paused',
    borderColor: '#f59e0b',
  },
  completed: {
    bg: '#d1fae5',
    color: '#065f46',
    icon: '✅',
    label: 'Completed',
    borderColor: '#10b981',
  },
  archived: {
    bg: '#f3f4f6',
    color: '#6b7280',
    icon: '📦',
    label: 'Archived',
    borderColor: '#9ca3af',
  },
};

/**
 * Get visual configuration for a study status
 */
export function getStudyStatusConfig(status?: StudyStatus): StatusConfig {
  return STUDY_STATUS_CONFIGS[status || 'draft'] || STUDY_STATUS_CONFIGS.draft;
}

/**
 * Get all status configurations (for filters, etc.)
 */
export function getAllStudyStatusConfigs(): Record<StudyStatus, StatusConfig> {
  return { ...STUDY_STATUS_CONFIGS };
}

// ============================================================================
// Enrollment Status Configuration
// ============================================================================

/**
 * Visual configuration for each enrollment status
 */
const ENROLLMENT_STATUS_CONFIGS: Record<EnrollmentStatus, StatusConfig> = {
  invited: {
    bg: '#e0e7ff',
    color: '#3730a3',
    icon: '✉️',
    label: 'Invited',
    borderColor: '#6366f1',
  },
  quiz_completed: {
    bg: '#fef3c7',
    color: '#92400e',
    icon: '📝',
    label: 'Quiz Completed',
    borderColor: '#f59e0b',
  },
  approved: {
    bg: '#dcfce7',
    color: '#166534',
    icon: '✓',
    label: 'Approved',
    borderColor: '#22c55e',
  },
  rejected: {
    bg: '#fee2e2',
    color: '#991b1b',
    icon: '✗',
    label: 'Rejected',
    borderColor: '#ef4444',
  },
  active: {
    bg: '#dbeafe',
    color: '#1e40af',
    icon: '🔵',
    label: 'Active',
    borderColor: '#3b82f6',
  },
  completed: {
    bg: '#d1fae5',
    color: '#065f46',
    icon: '✅',
    label: 'Completed',
    borderColor: '#10b981',
  },
  dropped: {
    bg: '#f3f4f6',
    color: '#6b7280',
    icon: '🚪',
    label: 'Dropped',
    borderColor: '#9ca3af',
  },
};

/**
 * Get visual configuration for an enrollment status
 */
export function getEnrollmentStatusConfig(status?: EnrollmentStatus): StatusConfig {
  return ENROLLMENT_STATUS_CONFIGS[status || 'invited'] || ENROLLMENT_STATUS_CONFIGS.invited;
}

/**
 * Get all enrollment status configurations
 */
export function getAllEnrollmentStatusConfigs(): Record<EnrollmentStatus, StatusConfig> {
  return { ...ENROLLMENT_STATUS_CONFIGS };
}

// ============================================================================
// Status Boolean Flags
// ============================================================================

/**
 * Get boolean flags for a study status
 * Useful for conditional rendering and logic
 */
export function getStudyStatusFlags(status?: StudyStatus): StudyStatusFlags {
  const s = status || 'draft';
  
  const isDraft = s === 'draft';
  const isActive = s === 'active';
  const isInProgress = s === 'in_progress';
  const isPaused = s === 'paused';
  const isCompleted = s === 'completed';
  const isArchived = s === 'archived';
  
  return {
    isDraft,
    isActive,
    isInProgress,
    isPaused,
    isCompleted,
    isArchived,
    isRunning: isActive || isInProgress,
    canEdit: isDraft,
    isTerminal: isCompleted || isArchived,
  };
}

// ============================================================================
// Status Actions
// ============================================================================

/**
 * Get available actions for a study based on its current status
 */
export function getStudyActions(status?: StudyStatus): StudyActions {
  const s = status || 'draft';
  
  return {
    canActivate: s === 'draft',
    canStart: s === 'active',
    canPause: s === 'active' || s === 'in_progress',
    canResume: s === 'paused',
    canComplete: s === 'in_progress',
    canArchive: s === 'completed',
    canReopen: s === 'completed' || s === 'archived',
  };
}

// ============================================================================
// Status Transitions
// ============================================================================

/**
 * Valid status transitions map
 * Key: current status, Value: array of valid target statuses
 */
const VALID_TRANSITIONS: Record<StudyStatus, StudyStatus[]> = {
  draft: ['active'],
  active: ['in_progress', 'paused'],
  in_progress: ['paused', 'completed'],
  paused: ['active', 'in_progress'],  // Resume to previous state
  completed: ['archived', 'draft'],   // Can reopen to draft
  archived: ['draft'],                 // Can reopen to draft
};

/**
 * Check if a status transition is valid
 */
export function canTransitionTo(from: StudyStatus, to: StudyStatus): boolean {
  const validTargets = VALID_TRANSITIONS[from] || [];
  return validTargets.includes(to);
}

/**
 * Get all valid target statuses from a given status
 */
export function getValidTransitions(from: StudyStatus): StudyStatus[] {
  return VALID_TRANSITIONS[from] || [];
}

/**
 * Get the action name for a status transition
 */
export function getTransitionActionName(from: StudyStatus, to: StudyStatus): string | null {
  if (!canTransitionTo(from, to)) return null;
  
  const transitionMap: Record<string, string> = {
    'draft->active': 'Activate',
    'active->in_progress': 'Start Study',
    'active->paused': 'Pause',
    'in_progress->paused': 'Pause',
    'in_progress->completed': 'Complete',
    'paused->active': 'Resume',
    'paused->in_progress': 'Resume',
    'completed->archived': 'Archive',
    'completed->draft': 'Reopen',
    'archived->draft': 'Reopen',
  };
  
  return transitionMap[`${from}->${to}`] || null;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get display text for a status (with icon)
 */
export function getStudyStatusDisplay(status?: StudyStatus): string {
  const config = getStudyStatusConfig(status);
  return `${config.icon} ${config.label}`;
}

/**
 * Get display text for enrollment status (with icon)
 */
export function getEnrollmentStatusDisplay(status?: EnrollmentStatus): string {
  const config = getEnrollmentStatusConfig(status);
  return `${config.icon} ${config.label}`;
}

/**
 * Check if a study is in an editable state
 */
export function isStudyEditable(status?: StudyStatus): boolean {
  return (status || 'draft') === 'draft';
}

/**
 * Check if a study is actively running (accepting evaluations)
 */
export function isStudyRunning(status?: StudyStatus): boolean {
  const s = status || 'draft';
  return s === 'active' || s === 'in_progress';
}

/**
 * Get contextual message for study status
 */
export function getStudyStatusMessage(
  status: StudyStatus,
  options?: {
    daysRemaining?: number | null;
    pausedFromStatus?: string;
    approvedCount?: number;
    minParticipants?: number;
    completionPercentage?: number;
  }
): string {
  const { daysRemaining, pausedFromStatus, approvedCount, minParticipants, completionPercentage } = options || {};
  
  switch (status) {
    case 'draft':
      return 'Configure your study tasks, artifacts, and screening quiz before activation.';
    
    case 'active':
      if (approvedCount !== undefined && minParticipants !== undefined) {
        const needed = minParticipants - approvedCount;
        if (needed > 0) {
          return `Recruiting participants. Need ${needed} more approved participants to start (minimum: ${minParticipants}).`;
        }
        return `Ready to start! ${approvedCount} participants approved.`;
      }
      return 'Study is active and recruiting participants.';
    
    case 'in_progress':
      if (completionPercentage !== undefined) {
        return `Study in progress. ${completionPercentage}% of participants have completed their evaluations.`;
      }
      if (daysRemaining !== null && daysRemaining !== undefined) {
        if (daysRemaining < 0) {
          return `Study is ${Math.abs(daysRemaining)} days past the end date.`;
        }
        if (daysRemaining <= 3) {
          return `Study ends in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} - consider wrapping up.`;
        }
        return `Study in progress. ${daysRemaining} days remaining.`;
      }
      return 'Participants are completing evaluation tasks.';
    
    case 'paused':
      if (pausedFromStatus) {
        return `Study is paused. Was previously "${pausedFromStatus}". Resume to continue.`;
      }
      return 'Study is paused. No participant activity is allowed.';
    
    case 'completed':
      return 'Study has been completed. Review results and export data.';
    
    case 'archived':
      return 'Study is archived. Reopen to make changes or view in detail.';
    
    default:
      return '';
  }
}

// ============================================================================
// Enrollment Status Helpers
// ============================================================================

/**
 * Check if a participant can be approved
 */
export function canApproveParticipant(enrollmentStatus?: EnrollmentStatus): boolean {
  return enrollmentStatus === 'quiz_completed';
}

/**
 * Check if a participant can be rejected
 */
export function canRejectParticipant(enrollmentStatus?: EnrollmentStatus): boolean {
  return enrollmentStatus === 'quiz_completed' || enrollmentStatus === 'invited';
}

/**
 * Get participants that need review (quiz_completed status)
 */
export function getParticipantsNeedingReview<T extends { enrollment_status?: EnrollmentStatus }>(
  participants: T[]
): T[] {
  return participants.filter(p => p.enrollment_status === 'quiz_completed');
}

/**
 * Get participants by enrollment status
 */
export function filterParticipantsByStatus<T extends { enrollment_status?: EnrollmentStatus }>(
  participants: T[],
  status: EnrollmentStatus
): T[] {
  return participants.filter(p => p.enrollment_status === status);
}

/**
 * Count participants by enrollment status
 */
export function countParticipantsByStatus<T extends { enrollment_status?: EnrollmentStatus }>(
  participants: T[]
): Record<EnrollmentStatus, number> {
  const counts: Record<EnrollmentStatus, number> = {
    invited: 0,
    quiz_completed: 0,
    approved: 0,
    rejected: 0,
    active: 0,
    completed: 0,
    dropped: 0,
  };
  
  participants.forEach(p => {
    const status = p.enrollment_status;
    if (status && status in counts) {
      counts[status]++;
    }
  });
  
  return counts;
}
