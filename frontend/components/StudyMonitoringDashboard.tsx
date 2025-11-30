import React, { useState, useEffect, useCallback } from 'react';
import StudyHierarchyNav, { buildStudyNavItems, NavItem } from './StudyHierarchyNav';
import StudyProgressBar, { StatCard, CircularProgress } from './StudyProgressBar';
import TaskProgressCard, { TaskProgressData } from './TaskProgressCard';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || ''; } catch { return ''; }
};

// Types matching the backend /api/studies/<id>/progress/ response
export interface StudyProgressResponse {
  study: {
    id: number;
    title: string;
    status: string;
    description?: string;
    start_date?: string;
    end_date?: string;
    created_at?: string;
  };
  summary: {
    total_participants: number;
    active_participants: number;
    total_tasks: number;
    total_evaluations: number;
    completed_evaluations: number;
    completion_percentage: number;
  };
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
  tasks: Array<{
    id: number;
    title: string;
    task_type: string;
    evaluation_method: string;
    created_at?: string;
    participant_count: number;
    total_evaluations: number;
    completed: number;
    in_progress: number;
    not_started: number;
    completion_pct: number;
  }>;
  recent_activity: Array<{
    type: string;
    description: string;
    timestamp?: string;
    user_name: string;
  }>;
}

export interface StudyMonitoringDashboardProps {
  /** Study ID to monitor */
  studyId: number;
  /** Base study data (for initial display before fetch completes) */
  study?: {
    id: number;
    title: string;
    description?: string;
  };
  /** Role determines available actions */
  role?: 'researcher' | 'participant' | 'reviewer';
  /** Callback when user wants to close the dashboard */
  onClose?: () => void;
  /** Callback when user clicks to preview a task */
  onPreviewTask?: (taskId: number) => void;
  /** Callback when user clicks to edit a task */
  onEditTask?: (taskId: number) => void;
  /** Callback to invite participants */
  onInviteParticipants?: () => void;
  /** Callback to manage quizzes */
  onManageQuizzes?: () => void;
}

/**
 * Main Study Monitoring Dashboard component.
 * Combines hierarchical navigation with detailed progress views.
 * Role-agnostic: adapts actions based on role prop.
 */
const StudyMonitoringDashboard: React.FC<StudyMonitoringDashboardProps> = ({
  studyId,
  study: initialStudy,
  role = 'researcher',
  onClose,
  onPreviewTask,
  onEditTask,
  onInviteParticipants,
  onManageQuizzes,
}) => {
  const [progressData, setProgressData] = useState<StudyProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState('overview');
  const [navCollapsed, setNavCollapsed] = useState(false);

  // Fetch progress data
  const fetchProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${studyId}/progress/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Failed to load progress (${res.status})`);
      }

      const data: StudyProgressResponse = await res.json();
      setProgressData(data);
    } catch (err: any) {
      console.error('Failed to fetch study progress:', err);
      setError(err.message || 'Failed to load study progress');
    } finally {
      setLoading(false);
    }
  }, [studyId]);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  // Handle navigation selection
  const handleNavSelect = (itemId: string) => {
    if (itemId === 'refresh') {
      fetchProgress();
      return;
    }
    setActiveSection(itemId);
  };

  // Build nav items from progress data
  const navItems: NavItem[] = progressData
    ? buildStudyNavItems(progressData)
    : [
        { id: 'overview', label: 'Overview', icon: '📈', type: 'item' },
        { id: 'participants', label: 'Participants', icon: '👥', type: 'item' },
        { id: 'tasks', label: 'Tasks', icon: '📋', type: 'item' },
        { id: 'quizzes', label: 'Quizzes', icon: '❓', type: 'item' },
      ];

  const studyTitle = progressData?.study.title || initialStudy?.title || 'Study';

  // Render overview section
  const renderOverview = () => {
    if (!progressData) return null;
    const { summary, recent_activity } = progressData;

    return (
      <div>
        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 16, marginBottom: 24 }}>
          <StatCard
            icon="👥"
            label="Participants"
            value={summary.active_participants}
            subValue={`${summary.total_participants} total`}
            color="#8b5cf6"
          />
          <StatCard
            icon="📋"
            label="Tasks"
            value={summary.total_tasks}
            color="#06b6d4"
          />
          <StatCard
            icon="✅"
            label="Completed"
            value={summary.completed_evaluations}
            subValue={`of ${summary.total_evaluations} evaluations`}
            color="#10b981"
          />
          <StatCard
            icon="📊"
            label="Progress"
            value={`${summary.completion_percentage.toFixed(1)}%`}
            color={summary.completion_percentage >= 80 ? '#10b981' : summary.completion_percentage >= 50 ? '#f59e0b' : '#ef4444'}
          />
        </div>

        {/* Overall progress bar */}
        <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, marginBottom: 24, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Overall Study Progress</div>
          <StudyProgressBar
            percentage={summary.completion_percentage}
            size="lg"
            label="Evaluation Completion"
          />
        </div>

        {/* Two-column layout: Tasks summary + Recent activity */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 24 }}>
          {/* Tasks summary */}
          <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 16, fontWeight: 600 }}>Evaluation Tasks</div>
              <button
                onClick={() => setActiveSection('tasks')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                View All
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {progressData.tasks.slice(0, 3).map(task => (
                <div
                  key={task.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 16px',
                    borderRadius: 8,
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <CircularProgress percentage={task.completion_pct} size={40} strokeWidth={4} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 500 }}>{task.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {task.completed} / {task.participant_count} completed
                    </div>
                  </div>
                </div>
              ))}
              {progressData.tasks.length === 0 && (
                <div style={{ textAlign: 'center', padding: 20, color: 'var(--muted)' }}>
                  No tasks created yet
                </div>
              )}
            </div>
          </div>

          {/* Recent activity */}
          <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Recent Activity</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recent_activity.slice(0, 5).map((activity, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    gap: 10,
                    paddingBottom: idx < recent_activity.length - 1 ? 12 : 0,
                    borderBottom: idx < recent_activity.length - 1 ? '1px solid var(--border)' : 'none',
                  }}
                >
                  <span style={{ fontSize: 16 }}>
                    {activity.type === 'evaluation_completed' ? '✅' : 
                     activity.type === 'participant_joined' ? '👋' : '📌'}
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13 }}>{activity.description}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {activity.user_name}
                      {activity.timestamp && ` • ${new Date(activity.timestamp).toLocaleDateString()}`}
                    </div>
                  </div>
                </div>
              ))}
              {recent_activity.length === 0 && (
                <div style={{ textAlign: 'center', padding: 20, color: 'var(--muted)', fontSize: 13 }}>
                  No recent activity
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render participants section
  const renderParticipants = () => {
    if (!progressData) return null;
    const { participants } = progressData;

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Participants ({participants.length})</div>
          {role === 'researcher' && onInviteParticipants && (
            <button
              onClick={onInviteParticipants}
              style={{
                padding: '10px 16px',
                borderRadius: 8,
                border: 'none',
                background: 'var(--accent)',
                color: 'white',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              ➕ Invite Participants
            </button>
          )}
        </div>

        {/* Participant table */}
        <div style={{ background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg)' }}>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Participant</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Status</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Progress</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Tasks</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>Enrolled</th>
              </tr>
            </thead>
            <tbody>
              {participants.map((p, idx) => (
                <tr
                  key={p.user_id}
                  style={{ borderTop: idx > 0 ? '1px solid var(--border)' : 'none' }}
                >
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 500 }}>{p.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.email}</div>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        background: p.status === 'active' || p.status === 'approved' ? '#dcfce7' : 
                                   p.status === 'invited' ? '#fef3c7' : '#fee2e2',
                        color: p.status === 'active' || p.status === 'approved' ? '#166534' : 
                               p.status === 'invited' ? '#92400e' : '#991b1b',
                      }}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', width: 150 }}>
                    <StudyProgressBar percentage={p.completion_pct} size="sm" showLabel={false} />
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13 }}>
                    {p.tasks_completed} / {p.tasks_total}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--muted)' }}>
                    {p.enrolled_at ? new Date(p.enrolled_at).toLocaleDateString() : '-'}
                  </td>
                </tr>
              ))}
              {participants.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
                    No participants enrolled yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Render tasks section
  const renderTasks = () => {
    if (!progressData) return null;

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Evaluation Tasks ({progressData.tasks.length})</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {progressData.tasks.map(task => (
            <TaskProgressCard
              key={task.id}
              task={task as TaskProgressData}
              role={role}
              onPreview={onPreviewTask}
              onEdit={onEditTask}
            />
          ))}
          {progressData.tasks.length === 0 && (
            <div style={{
              background: 'var(--panel-bg)',
              borderRadius: 12,
              padding: 40,
              textAlign: 'center',
              border: '1px dashed var(--border)',
            }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>📋</div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>No Tasks Created</div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                Create evaluation tasks to start collecting participant feedback
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Render quizzes section (placeholder for now)
  const renderQuizzes = () => {
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Quizzes</div>
          {role === 'researcher' && onManageQuizzes && (
            <button
              onClick={onManageQuizzes}
              style={{
                padding: '10px 16px',
                borderRadius: 8,
                border: 'none',
                background: 'var(--accent)',
                color: 'white',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Manage Quizzes
            </button>
          )}
        </div>
        <div style={{
          background: 'var(--panel-bg)',
          borderRadius: 12,
          padding: 40,
          textAlign: 'center',
          border: '1px dashed var(--border)',
        }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>❓</div>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>Quiz Management</div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
            View and manage quizzes for participant screening
          </div>
        </div>
      </div>
    );
  };

  // Render invitations section (placeholder)
  const renderInvitations = () => {
    return (
      <div>
        <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 20 }}>Invitations</div>
        <div style={{
          background: 'var(--panel-bg)',
          borderRadius: 12,
          padding: 40,
          textAlign: 'center',
          border: '1px dashed var(--border)',
        }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>📧</div>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>Invitation Management</div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
            Track sent invitations and pending responses
          </div>
        </div>
      </div>
    );
  };

  // Render settings section (placeholder)
  const renderSettings = () => {
    if (!progressData) return null;
    const { study } = progressData;

    return (
      <div>
        <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 20 }}>Study Settings</div>
        <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, border: '1px solid var(--border)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase' }}>Status</div>
              <div style={{ fontWeight: 600 }}>{study.status}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase' }}>Created</div>
              <div style={{ fontWeight: 600 }}>{study.created_at ? new Date(study.created_at).toLocaleDateString() : '-'}</div>
            </div>
            {study.start_date && (
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase' }}>Start Date</div>
                <div style={{ fontWeight: 600 }}>{new Date(study.start_date).toLocaleDateString()}</div>
              </div>
            )}
            {study.end_date && (
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase' }}>End Date</div>
                <div style={{ fontWeight: 600 }}>{new Date(study.end_date).toLocaleDateString()}</div>
              </div>
            )}
          </div>
          {study.description && (
            <div style={{ marginTop: 20, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase' }}>Description</div>
              <div style={{ fontSize: 14, lineHeight: 1.6 }}>{study.description}</div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Render content based on active section
  const renderContent = () => {
    if (loading) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
            <div>Loading study progress...</div>
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
          <div style={{ textAlign: 'center', maxWidth: 400 }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>Error Loading Progress</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>{error}</div>
            <button
              onClick={fetchProgress}
              style={{
                padding: '10px 20px',
                borderRadius: 8,
                border: 'none',
                background: 'var(--accent)',
                color: 'white',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }

    // Route to the appropriate section
    if (activeSection === 'overview') return renderOverview();
    if (activeSection === 'participants' || activeSection.startsWith('participants-')) return renderParticipants();
    if (activeSection === 'tasks' || activeSection.startsWith('task-')) return renderTasks();
    if (activeSection === 'quizzes') return renderQuizzes();
    if (activeSection === 'invitations') return renderInvitations();
    if (activeSection === 'settings') return renderSettings();

    return renderOverview();
  };

  return (
    <div
      style={{
        display: 'flex',
        height: 'calc(100vh - 80px)',
        background: 'var(--bg)',
        borderRadius: 12,
        overflow: 'hidden',
        boxShadow: 'var(--card-shadow)',
      }}
    >
      {/* Left navigation */}
      <StudyHierarchyNav
        studyTitle={studyTitle}
        items={navItems}
        activeItemId={activeSection}
        onItemSelect={handleNavSelect}
        collapsed={navCollapsed}
        onToggleCollapse={() => setNavCollapsed(!navCollapsed)}
      />

      {/* Main content area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--panel-bg)',
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 4 }}>
              Study Monitoring
            </div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{studyTitle}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={fetchProgress}
              style={{
                padding: '8px 14px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: 'var(--text)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              🔄 Refresh
            </button>
            {onClose && (
              <button
                onClick={onClose}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                ✕ Close
              </button>
            )}
          </div>
        </div>

        {/* Content area with scroll */}
        <div style={{ flex: 1, padding: 24, overflowY: 'auto', background: 'var(--bg)' }}>
          {renderContent()}
        </div>
      </div>
    </div>
  );
};

export default StudyMonitoringDashboard;
