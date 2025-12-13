import React, { useState } from 'react';
import ParticipantInvitePanel from './ParticipantInvitePanel';

export type Artifact = {
  id: number | string;
  name?: string;
  title?: string;
  filename?: string;
  url?: string;
};

export type Task = {
  id: number | string;
  title: string;
  description?: string;
};

export type Quiz = {
  id: number;
  title: string;
  description: string;
  type: string;
  study_id: number;
  study_title: string;
  study_description: string;
  question_count: number;
  total_participants?: number;
  completed_count?: number;
  passing_threshold?: number;
  time_limit_minutes?: number;
  instructions?: string;
  enrollment_status: string;
  quiz_score?: number;
  completed_at?: string;
  is_active: boolean;
  created_at: string;
};

export type Participant = {
  id: number | string;
  participant_id: number;
  name?: string;
  full_name?: string;
  email?: string;
  enrollment_status?: string;
  quiz_score?: number;
  enrolled_at?: string;
  approved_at?: string;
  approver_name?: string;
  invitation_sent_at?: string;
};

export type StudyPanelProps = {
  study: {
    id: number | string;
    title: string;
    description?: string;
    tasks?: Task[];
    participants?: Participant[];
    hasQuiz?: boolean;
    activeQuiz?: Quiz;
  };
  onClose: () => void;
  onInviteParticipant?: () => void;
  onCreateQuiz?: () => void;
  onAddQuiz?: () => void;
  onAddTask?: () => void;
  onDeleteArtifact?: (artifactId: number | string) => void;
  onPreviewArtifact?: (artifact: Artifact) => void;
  onDownloadArtifact?: (artifact: Artifact) => void;
  onViewQuiz?: () => void;
};

const StudyPanel: React.FC<StudyPanelProps> = ({
  study,
  onClose,
  onInviteParticipant,
  onCreateQuiz,
  onAddQuiz,
  onAddTask,
  onDeleteArtifact,
  onPreviewArtifact,
  onDownloadArtifact,
  onViewQuiz
}) => {
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'participants' | 'tasks' | 'quizzes'>('overview');

  const renderOverview = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
        <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>
            {study.participants?.length || 0}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Participants</div>
        </div>
        <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
            {study.tasks?.length || 0}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Evaluation Tasks</div>
        </div>
        <div style={{ padding: 20, background: 'var(--bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>
            {study.hasQuiz ? '1' : '0'}
          </div>
          <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Active Quiz</div>
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>About this Study</h3>
        <div style={{ lineHeight: 1.6, color: 'var(--text)' }}>
          {study.description || 'No description provided.'}
        </div>
      </div>
    </div>
  );

  const renderParticipants = () => {
    const handleApprove = async (participantId: number) => {
      try {
        const token = localStorage.getItem('userId');
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/studies/${study.id}/participants/${participantId}/approve`, {
          method: 'POST',
          headers: token ? { 'X-User-Id': token } : {},
        });

        if (res.ok) {
          alert('Participant approved successfully!');
          window.location.reload(); // Refresh to update participant list
        } else {
          const error = await res.json();
          alert(error.detail || 'Failed to approve participant');
        }
      } catch (e) {
        console.error('Error approving participant:', e);
        alert('Failed to approve participant');
      }
    };

    const handleReject = async (participantId: number) => {
      const reason = prompt('Enter rejection reason (optional):');
      if (reason === null) return; // User cancelled

      try {
        const token = localStorage.getItem('userId');
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/studies/${study.id}/participants/${participantId}/reject`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'X-User-Id': token } : {}),
          },
          body: JSON.stringify({ reason: reason || undefined }),
        });

        if (res.ok) {
          alert('Participant rejected');
          window.location.reload(); // Refresh to update participant list
        } else {
          const error = await res.json();
          alert(error.detail || 'Failed to reject participant');
        }
      } catch (e) {
        console.error('Error rejecting participant:', e);
        alert('Failed to reject participant');
      }
    };

    const getStatusBadge = (status?: string) => {
      switch (status) {
        case 'active':
          return { bg: 'var(--status-active-bg)', color: 'var(--status-active-text)', text: 'Active' };
        case 'approved':
          return { bg: 'var(--status-active-bg)', color: 'var(--status-active-text)', text: 'Approved' };
        case 'quiz_completed':
          return { bg: 'var(--status-pending-bg)', color: 'var(--status-pending-text)', text: 'Pending Review' };
        case 'invited':
          return { bg: 'var(--status-completed-bg)', color: 'var(--status-completed-text)', text: 'Invited' };
        case 'completed':
          return { bg: 'var(--status-completed-bg)', color: 'var(--status-completed-text)', text: 'Completed' };
        case 'rejected':
          return { bg: 'var(--status-rejected-bg)', color: 'var(--status-rejected-text)', text: 'Rejected' };
        case 'dropped':
          return { bg: 'var(--warning-bg)', color: 'var(--warning-text)', text: 'Dropped' };
        default:
          return { bg: 'var(--status-completed-bg)', color: 'var(--status-completed-text)', text: status || 'Unknown' };
      }
    };

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Participants ({study.participants?.length || 0})</h3>
          <button
            onClick={() => setShowInvitePanel(true)}
            style={{
              padding: '8px 16px',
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
            <span>✉️</span> Invite Participants
          </button>
        </div>

        {study.participants && study.participants.length > 0 ? (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ background: 'var(--bg)' }}>
                <tr>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Name</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Email</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Quiz Score</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {study.participants.map((p, i) => {
                  const badge = getStatusBadge(p.enrollment_status);
                  return (
                    <tr key={p.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 500 }}>{p.full_name || p.name || '-'}</td>
                      <td style={{ padding: '12px 16px', color: 'var(--muted)' }}>{p.email || p.id}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{
                          padding: '4px 8px',
                          borderRadius: 4,
                          background: badge.bg,
                          color: badge.color,
                          fontSize: 12,
                          fontWeight: 600
                        }}>
                          {badge.text}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        {p.quiz_score !== null && p.quiz_score !== undefined ? (
                          <span style={{ fontWeight: 600, color: p.quiz_score >= 50 ? 'var(--primary-text)' : 'var(--danger-text)' }}>
                            {p.quiz_score.toFixed(1)}%
                          </span>
                        ) : (
                          <span style={{ color: 'var(--muted)' }}>-</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        {p.enrollment_status === 'quiz_completed' && (
                          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button
                              onClick={() => handleApprove(p.participant_id)}
                              style={{
                                padding: '6px 12px',
                                background: 'var(--primary)',
                                color: 'white',
                                border: 'none',
                                borderRadius: 6,
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 600
                              }}
                            >
                              ✓ Approve
                            </button>
                            <button
                              onClick={() => handleReject(p.participant_id)}
                              style={{
                                padding: '6px 12px',
                                background: 'var(--danger)',
                                color: 'white',
                                border: 'none',
                                borderRadius: 6,
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 600
                              }}
                            >
                              ✗ Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', background: 'var(--bg)', borderRadius: 8, border: '1px dashed var(--border)' }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>👥</div>
            <div style={{ fontWeight: 600 }}>No participants yet</div>
            <div style={{ fontSize: 14, marginTop: 4 }}>Invite people to join your study</div>
          </div>
        )}
      </div>
    );
  };

  const renderTasks = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Evaluation Tasks ({study.tasks?.length || 0})</h3>
        <button
          onClick={onAddTask}
          style={{
            padding: '8px 16px',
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
      </div>

      {study.tasks && study.tasks.length > 0 ? (
        <div style={{ display: 'grid', gap: 12 }}>
          {study.tasks.map(t => (
            <div key={t.id} style={{ padding: 16, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 4 }}>{t.title}</div>
                {t.description && <div style={{ fontSize: 14, color: 'var(--muted)' }}>{t.description}</div>}
              </div>
              <button style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--panel-bg)', cursor: 'pointer', fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>
                Edit
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', background: 'var(--bg)', borderRadius: 8, border: '1px dashed var(--border)' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>📋</div>
          <div style={{ fontWeight: 600 }}>No tasks created</div>
          <div style={{ fontSize: 14, marginTop: 4 }}>Create tasks for participants to complete</div>
        </div>
      )}
    </div>
  );

  const renderQuizzes = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Active Quiz</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={onCreateQuiz}
            style={{
              padding: '8px 16px',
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
            <span>{study.hasQuiz ? '✏️' : '+'}</span> {study.hasQuiz ? 'Change Quiz' : 'Set Quiz'}
          </button>
        </div>
      </div>

      {study.hasQuiz && study.activeQuiz ? (
        <div style={{ padding: 20, border: '1px solid var(--primary)', borderRadius: 8, background: 'var(--primary-bg)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div style={{ fontSize: 32 }}>📝</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18, color: 'var(--primary-text)', marginBottom: 4 }}>{study.activeQuiz.title}</div>
                <div style={{ fontSize: 14, color: 'var(--primary-text)' }}>
                  {study.activeQuiz.description || 'No description provided.'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
               <button
                onClick={() => onViewQuiz && onViewQuiz()}
                style={{
                  padding: '6px 12px',
                  background: 'var(--panel-bg)',
                  color: 'var(--primary-text)',
                  border: '1px solid var(--primary-border)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13
                }}
              >
                View Details
              </button>
            </div>
          </div>
          
          <div style={{ display: 'flex', gap: 24, marginTop: 8, paddingTop: 16, borderTop: '1px solid var(--primary-border)' }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--primary-light)', fontWeight: 600, textTransform: 'uppercase' }}>Questions</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary-text)' }}>{study.activeQuiz.question_count || 0}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--primary-light)', fontWeight: 600, textTransform: 'uppercase' }}>Time Limit</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary-text)' }}>{study.activeQuiz.time_limit_minutes ? `${study.activeQuiz.time_limit_minutes} min` : 'None'}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--primary-light)', fontWeight: 600, textTransform: 'uppercase' }}>Passing Score</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary-text)' }}>{study.activeQuiz.passing_threshold ? `${study.activeQuiz.passing_threshold}%` : 'None'}</div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', background: 'var(--bg)', borderRadius: 8, border: '1px dashed var(--border)' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>❓</div>
          <div style={{ fontWeight: 600 }}>No active quiz assigned</div>
          <div style={{ fontSize: 14, marginTop: 4 }}>Select a quiz to be the active assessment for this study</div>
        </div>
      )}
    </div>
  );

  return (
    <div style={{ background: 'var(--panel-bg)', borderRadius: 12, boxShadow: 'var(--card-shadow)', maxWidth: 1000, margin: '0 auto', overflow: 'hidden', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 140px)' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'start', background: 'var(--panel-bg)' }}>
        <div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: 24 }}>{study.title}</h2>
          <div style={{ display: 'flex', gap: 12, fontSize: 13, color: 'var(--muted)' }}>
            <span>📅 Created: {new Date().toLocaleDateString()}</span>
          </div>
        </div>
        <button 
          onClick={onClose}
          style={{ 
            padding: '8px 16px', 
            background: 'transparent', 
            color: 'var(--text)', 
            border: '1px solid var(--border)', 
            borderRadius: 8, 
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          Close
        </button>
      </div>

      {/* Tabs */}
      <div style={{ padding: '0 24px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 24 }}>
        {['overview', 'participants', 'tasks', 'quizzes'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab as any)}
            style={{
              padding: '16px 0',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid var(--accent)' : '2px solid transparent',
              color: activeTab === tab ? 'var(--accent)' : 'var(--muted)',
              fontWeight: activeTab === tab ? 700 : 500,
              cursor: 'pointer',
              textTransform: 'capitalize',
              fontSize: 14,
              transition: 'all 0.2s'
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: 24, overflowY: 'auto', flex: 1, background: 'var(--bg)' }}>
        {activeTab === 'overview' && renderOverview()}
        {activeTab === 'participants' && renderParticipants()}
        {activeTab === 'tasks' && renderTasks()}
        {activeTab === 'quizzes' && renderQuizzes()}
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
              padding: '16px 20px',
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
                  setShowInvitePanel(false)
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudyPanel;
