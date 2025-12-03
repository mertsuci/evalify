/**
 * Centralized Study Types for Evalify Platform
 * 
 * This file contains all study-related type definitions used across the frontend.
 * Import from here instead of defining types locally in components.
 */

// ============================================================================
// Status Types (matching database enums)
// ============================================================================

/**
 * Study lifecycle status - matches evalify_schema.study_status enum
 */
export type StudyStatus = 'draft' | 'active' | 'in_progress' | 'paused' | 'completed' | 'archived';

/**
 * Participant enrollment status - matches evalify_schema.enrollment_status enum
 */
export type EnrollmentStatus = 
  | 'invited' 
  | 'quiz_completed' 
  | 'approved' 
  | 'rejected' 
  | 'active' 
  | 'completed' 
  | 'dropped';

/**
 * Task type - matches evalify_schema.task_type enum
 */
export type TaskType = 'side_by_side' | 'three_way' | 'single_artifact' | 'sequential' | 'comparative';

/**
 * Evaluation method - matches evalify_schema.evaluation_method enum
 */
export type EvaluationMethod = 'multiple_choice' | 'rating' | 'ranking' | 'annotation' | 'questionnaire' | 'mixed';

/**
 * Quiz type - matches evalify_schema.quiz_type enum
 */
export type QuizType = 'background' | 'competency' | 'screening' | 'custom';

// ============================================================================
// Configuration Interfaces
// ============================================================================

/**
 * Visual configuration for status display
 */
export interface StatusConfig {
  bg: string;
  color: string;
  icon: string;
  label: string;
  borderColor: string;
}

/**
 * Status boolean flags for conditional rendering
 */
export interface StudyStatusFlags {
  isDraft: boolean;
  isActive: boolean;
  isInProgress: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  isArchived: boolean;
  isRunning: boolean;     // active OR in_progress
  canEdit: boolean;       // only draft
  isTerminal: boolean;    // completed OR archived
}

/**
 * Available actions for a study based on its status
 */
export interface StudyActions {
  canActivate: boolean;
  canStart: boolean;
  canPause: boolean;
  canResume: boolean;
  canComplete: boolean;
  canArchive: boolean;
  canReopen: boolean;
}

/**
 * Enrollment counts by status
 */
export interface EnrollmentCounts {
  invited: number;
  quiz_completed: number;
  approved: number;
  rejected: number;
  active: number;
  completed: number;
  dropped: number;
  total: number;
}

// ============================================================================
// Entity Interfaces
// ============================================================================

/**
 * Artifact entity
 */
export interface Artifact {
  id: number | string;
  name?: string;
  title?: string;
  filename?: string;
  type?: string;
  url?: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

/**
 * Evaluation task entity
 */
export interface Task {
  id: number | string;
  title: string;
  description?: string;
  task_type?: TaskType;
  evaluation_method?: EvaluationMethod;
  artifacts_count?: number;
  study_id?: number;
  study_status?: StudyStatus;
  order_index?: number;
  instructions?: string;
  time_limit_minutes?: number;
  created_at?: string;
  updated_at?: string;
}

/**
 * Quiz entity
 */
export interface Quiz {
  id: number;
  title: string;
  description?: string;
  type?: QuizType;
  question_count?: number;
  passing_threshold?: number;
  time_limit_minutes?: number;
  instructions?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

/**
 * Participant entity with enrollment information
 */
export interface Participant {
  id: number | string;
  participant_id?: number;
  user_id?: number;
  name?: string;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  enrollment_status?: EnrollmentStatus;
  quiz_score?: number;
  quiz_attempt_id?: number;
  quiz_id?: number;
  invited_at?: string;
  approved_at?: string;
  enrolled_at?: string;
  completed_at?: string;
  notes?: string;
}

/**
 * Complete study data including related entities
 */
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
  updated_at?: string;
  start_date?: string;
  end_date?: string;
  paused_from_status?: StudyStatus;
  min_participants?: number;
  max_participants?: number;
  created_by?: number;
  enrollment_counts?: EnrollmentCounts;
  // Participant count breakdown from API
  total_participants?: number;
  approved_participants?: number;
  pending_participants?: number;
  invited_participants?: number;
  rejected_participants?: number;
  enrolled_participants?: number;
  completed_participants?: number;
}

/**
 * Full study details returned by /api/studies/<id>/details/
 */
export interface StudyDetails extends StudyData {
  artifacts?: Artifact[];
  quiz?: Quiz;
  enrollment_counts: EnrollmentCounts;
}

// ============================================================================
// Component Props Interfaces
// ============================================================================

/**
 * Props for study design workspace
 */
export interface StudyDesignWorkspaceProps {
  study: StudyData;
  viewMode?: boolean;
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
  onStudyStatusChanged?: (newStatus: StudyStatus) => void;
  onRefreshStudy?: () => void;
}

/**
 * Navigation item for study workspace sidebar
 */
export interface NavItem {
  id: string;
  label: string;
  icon: string;
  type: 'item' | 'group';
  count?: number;
  badge?: {
    text: string;
    color: string;
  };
  children?: NavItem[];
}
