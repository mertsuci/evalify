import React, { useState } from 'react';
import StudyProgressBar, { CircularProgress } from './StudyProgressBar';

export interface TaskArtifact {
  id: number;
  title: string;
  type: string;
  filename?: string;
}

export interface TaskCriterion {
  id: number;
  name: string;
  description?: string;
  weight?: number;
}

export interface TaskProgressData {
  id: number;
  title: string;
  task_type: 'side_by_side' | 'three_way' | 'single_artifact' | 'sequential' | 'comparative';
  evaluation_method: 'rating' | 'ranking' | 'multiple_choice' | 'annotation' | 'questionnaire' | 'mixed';
  created_at?: string;
  participant_count: number;
  total_evaluations: number;
  completed: number;
  in_progress: number;
  not_started: number;
  completion_pct: number;
  artifacts?: TaskArtifact[];
  criteria?: TaskCriterion[];
}

export interface TaskProgressCardProps {
  task: TaskProgressData;
  /** Role determines what actions are available */
  role?: 'researcher' | 'participant' | 'reviewer';
  /** Callback when task is clicked for preview */
  onPreview?: (taskId: number) => void;
  /** Callback when edit is requested */
  onEdit?: (taskId: number) => void;
  /** Show expanded details by default */
  defaultExpanded?: boolean;
}

const TASK_TYPE_CONFIG: Record<string, { icon: string; label: string; color: string }> = {
  side_by_side: { icon: '⚖️', label: 'Side by Side', color: '#8b5cf6' },
  three_way: { icon: '🔀', label: 'Three Way', color: '#06b6d4' },
  single_artifact: { icon: '📄', label: 'Single Artifact', color: '#10b981' },
  sequential: { icon: '📋', label: 'Sequential', color: '#f59e0b' },
  comparative: { icon: '🔍', label: 'Comparative', color: '#ec4899' },
};

const EVAL_METHOD_CONFIG: Record<string, { icon: string; label: string }> = {
  rating: { icon: '⭐', label: 'Rating' },
  ranking: { icon: '🏆', label: 'Ranking' },
  multiple_choice: { icon: '☑️', label: 'Multiple Choice' },
  annotation: { icon: '✏️', label: 'Annotation' },
  questionnaire: { icon: '📝', label: 'Questionnaire' },
  mixed: { icon: '🔄', label: 'Mixed' },
};

/**
 * Expandable card showing task progress with artifact/criteria details.
 * Supports researcher and participant views based on role prop.
 */
const TaskProgressCard: React.FC<TaskProgressCardProps> = ({
  task,
  role = 'researcher',
  onPreview,
  onEdit,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const taskTypeConfig = TASK_TYPE_CONFIG[task.task_type] || TASK_TYPE_CONFIG.single_artifact;
  const evalMethodConfig = EVAL_METHOD_CONFIG[task.evaluation_method] || EVAL_METHOD_CONFIG.rating;

  // Build progress segments
  const segments = [
    { label: 'Completed', value: task.participant_count > 0 ? (task.completed / task.participant_count) * 100 : 0, color: '#10b981' },
    { label: 'In Progress', value: task.participant_count > 0 ? (task.in_progress / task.participant_count) * 100 : 0, color: '#f59e0b' },
    { label: 'Not Started', value: task.participant_count > 0 ? (task.not_started / task.participant_count) * 100 : 0, color: '#e5e7eb' },
  ];

  return (
    <div
      style={{
        background: 'var(--panel-bg)',
        borderRadius: 12,
        border: '1px solid var(--border)',
        overflow: 'hidden',
        transition: 'all 0.2s',
      }}
    >
      {/* Header - always visible */}
      <div
        onClick={() => setExpanded(!expanded)}
        style={{
          padding: '16px 20px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          borderBottom: expanded ? '1px solid var(--border)' : 'none',
        }}
      >
        {/* Circular progress */}
        <CircularProgress percentage={task.completion_pct} size={56} strokeWidth={5} />

        {/* Task info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
              {task.title}
            </span>
            <span
              style={{
                fontSize: 11,
                padding: '2px 8px',
                borderRadius: 4,
                background: taskTypeConfig.color + '20',
                color: taskTypeConfig.color,
                fontWeight: 600,
              }}
            >
              {taskTypeConfig.icon} {taskTypeConfig.label}
            </span>
          </div>
          
          <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--muted)' }}>
            <span>{evalMethodConfig.icon} {evalMethodConfig.label}</span>
            <span>👥 {task.participant_count} participants</span>
            <span>✅ {task.completed} / {task.participant_count} completed</span>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {role === 'researcher' && onPreview && (
            <button
              onClick={(e) => { e.stopPropagation(); onPreview(task.id); }}
              style={{
                padding: '8px 14px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: 'var(--text)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              👁️ Preview
            </button>
          )}
          {role === 'researcher' && onEdit && (
            <button
              onClick={(e) => { e.stopPropagation(); onEdit(task.id); }}
              style={{
                padding: '8px 14px',
                borderRadius: 6,
                border: 'none',
                background: 'var(--accent)',
                color: 'white',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              ✏️ Edit
            </button>
          )}
          <span
            style={{
              fontSize: 18,
              transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s',
              color: 'var(--muted)',
            }}
          >
            ▼
          </span>
        </div>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div style={{ padding: 20, background: 'var(--bg)' }}>
          {/* Progress breakdown */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>
              Progress Breakdown
            </div>
            <StudyProgressBar
              percentage={task.completion_pct}
              segments={segments}
              size="md"
              showLabel={false}
            />
            <div style={{ display: 'flex', gap: 20, marginTop: 12, fontSize: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: '#10b981' }} />
                <span>Completed ({task.completed})</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: '#f59e0b' }} />
                <span>In Progress ({task.in_progress})</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: '#e5e7eb' }} />
                <span>Not Started ({task.participant_count - task.completed - task.in_progress})</span>
              </div>
            </div>
          </div>

          {/* Two-column layout for artifacts and criteria */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            {/* Artifacts section */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                📎 Attached Artifacts ({task.artifacts?.length || 0})
              </div>
              {task.artifacts && task.artifacts.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {task.artifacts.map((artifact) => (
                    <div
                      key={artifact.id}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 6,
                        background: 'var(--panel-bg)',
                        border: '1px solid var(--border)',
                        fontSize: 13,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 16 }}>
                        {artifact.type === 'source_code' ? '💻' :
                         artifact.type === 'document' ? '📄' :
                         artifact.type === 'image' ? '🖼️' : '📁'}
                      </span>
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {artifact.title || artifact.filename}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--muted)', fontStyle: 'italic' }}>
                  No artifacts attached
                </div>
              )}
            </div>

            {/* Criteria section */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                📊 Rating Criteria ({task.criteria?.length || 0})
              </div>
              {task.criteria && task.criteria.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {task.criteria.map((criterion) => (
                    <div
                      key={criterion.id}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 6,
                        background: 'var(--panel-bg)',
                        border: '1px solid var(--border)',
                        fontSize: 13,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 500 }}>{criterion.name}</span>
                        {criterion.weight && (
                          <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                            Weight: {criterion.weight}
                          </span>
                        )}
                      </div>
                      {criterion.description && (
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                          {criterion.description}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--muted)', fontStyle: 'italic' }}>
                  No criteria defined
                </div>
              )}
            </div>
          </div>

          {/* Metadata footer */}
          {task.created_at && (
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--muted)' }}>
              Created: {new Date(task.created_at).toLocaleDateString('en-US', { 
                year: 'numeric', 
                month: 'short', 
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TaskProgressCard;
