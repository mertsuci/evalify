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
  name?: string;
  email?: string;
};

export type StudyPanelProps = {
  study: {
    id: number | string;
    title: string;
    description?: string;
    tasks?: Task[];
    participants?: Participant[];
    hasQuiz?: boolean;
  };
  onClose: () => void;
  onInviteParticipant?: () => void;
  onCreateQuiz?: () => void;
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
  onAddTask,
  onDeleteArtifact,
  onPreviewArtifact,
  onDownloadArtifact,
  onViewQuiz
}) => {
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [showActionPanel, setShowActionPanel] = useState(false);

  return (
    <div style={{ background: 'var(--panel-bg)', padding: 24, borderRadius: 12, boxShadow: 'var(--card-shadow)', maxWidth: 800, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: '0 0 8px 0' }}>{study.title}</h2>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>{study.description || 'No description'}</p>
        </div>
        <button
          style={{
            background: 'var(--danger)',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            padding: '8px 16px',
            cursor: 'pointer',
            fontWeight: 600
          }}
          onClick={onClose}
        >
          ✕ Close
        </button>
      </div>

      {/* Action Buttons */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: 12,
        marginBottom: 24
      }}>
        <button
          onClick={() => setShowActionPanel(!showActionPanel)}
          style={{
            background: showActionPanel ? 'var(--accent)' : '#f3f4f6',
            color: showActionPanel ? 'white' : '#111827',
            border: '1px solid #d1d5db',
            borderRadius: 8,
            padding: '10px 16px',
            cursor: 'pointer',
            fontWeight: '600',
            fontSize: 14,
            transition: 'all 0.2s'
          }}
        >
          {showActionPanel ? '▼ Close' : '▶ Open'}
        </button>
      </div>

      {/* Expandable Action Panel */}
      {showActionPanel && (
        <div style={{
          padding: 16,
          background: '#fafbfc',
          border: '1px solid #e5e7eb',
          borderRadius: 8,
          marginBottom: 24
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 12,
            marginBottom: 12
          }}>
            {/* Invite Participants Button */}
            <div style={{
              padding: 12,
              background: 'white',
              border: '1px solid #e5e7eb',
              borderRadius: 6,
              cursor: 'pointer',
              transition: 'all 0.2s',
              textAlign: 'center'
            }}
            onMouseOver={(e) => {
              (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
              (e.currentTarget as HTMLDivElement).style.background = '#f9fafb';
            }}
            onMouseOut={(e) => {
              (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
              (e.currentTarget as HTMLDivElement).style.background = 'white';
            }}
            onClick={() => setShowInvitePanel(true)}
            >
              <div style={{ fontSize: 24, marginBottom: 6 }}>👥</div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>Invite Participants</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>Add study members</div>
            </div>

            {/* Add Quiz Button */}
            <div style={{
              padding: 12,
              background: 'white',
              border: '1px solid #e5e7eb',
              borderRadius: 6,
              cursor: 'pointer',
              transition: 'all 0.2s',
              textAlign: 'center'
            }}
            onMouseOver={(e) => {
              (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
              (e.currentTarget as HTMLDivElement).style.background = '#f9fafb';
            }}
            onMouseOut={(e) => {
              (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
              (e.currentTarget as HTMLDivElement).style.background = 'white';
            }}
            onClick={onCreateQuiz}
            >
              <div style={{ fontSize: 24, marginBottom: 6 }}>❓</div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{study.hasQuiz ? 'Change Quiz' : 'Add Quiz'}</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>Manage questions</div>
            </div>

            {/* View Quiz Button */}
            {study.hasQuiz && (
              <div style={{
                padding: 12,
                background: 'white',
                border: '1px solid #e5e7eb',
                borderRadius: 6,
                cursor: 'pointer',
                transition: 'all 0.2s',
                textAlign: 'center'
              }}
              onMouseOver={(e) => {
                (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
                (e.currentTarget as HTMLDivElement).style.background = '#f9fafb';
              }}
              onMouseOut={(e) => {
                (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                (e.currentTarget as HTMLDivElement).style.background = 'white';
              }}
              onClick={() => onViewQuiz && onViewQuiz()}
              >
                <div style={{ fontSize: 24, marginBottom: 6 }}>👁️</div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>View Quiz</div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>Review questions</div>
              </div>
            )}

            {/* Add Task Button */}
            <div style={{
              padding: 12,
              background: 'white',
              border: '1px solid #e5e7eb',
              borderRadius: 6,
              cursor: 'pointer',
              transition: 'all 0.2s',
              textAlign: 'center'
            }}
            onMouseOver={(e) => {
              (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
              (e.currentTarget as HTMLDivElement).style.background = '#f9fafb';
            }}
            onMouseOut={(e) => {
              (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
              (e.currentTarget as HTMLDivElement).style.background = 'white';
            }}
            onClick={onAddTask}
            >
              <div style={{ fontSize: 24, marginBottom: 6 }}>➕</div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>Add Task</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>Create evaluation</div>
            </div>
          </div>
        </div>
      )}

      {/* Participants Section */}
      <div style={{ marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: 16, fontWeight: 600 }}>👥 Participants</h3>
        {study.participants && study.participants.length > 0 ? (
          <div style={{
            padding: 12,
            background: '#f9fafb',
            border: '1px solid #e5e7eb',
            borderRadius: 6
          }}>
            <div style={{ fontSize: 13, color: '#374151', fontWeight: 600, marginBottom: 8 }}>
              {study.participants.length} participant{study.participants.length !== 1 ? 's' : ''}
            </div>
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
              {study.participants.map(p => (
                <li key={p.id} style={{ color: '#4b5563', marginBottom: 4 }}>
                  {p.name || p.email || p.id}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div style={{
            padding: 12,
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: 6,
            color: '#15803d',
            fontSize: 13
          }}>
            No participants yet. Use "Invite Participants" to add them.
          </div>
        )}
      </div>

      {/* Tasks Section */}
      <div>
        <h3 style={{ margin: '0 0 12px 0', fontSize: 16, fontWeight: 600 }}>📋 Evaluation Tasks</h3>
        {study.tasks && study.tasks.length > 0 ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {study.tasks.map(t => (
              <div key={t.id} style={{
                padding: 12,
                border: '1px solid #e5e7eb',
                borderRadius: 6,
                background: '#f9fafb',
                transition: 'all 0.2s'
              }}
              onMouseOver={(e) => {
                (e.currentTarget as HTMLDivElement).style.background = '#f3f4f6';
                (e.currentTarget as HTMLDivElement).style.borderColor = '#d1d5db';
              }}
              onMouseOut={(e) => {
                (e.currentTarget as HTMLDivElement).style.background = '#f9fafb';
                (e.currentTarget as HTMLDivElement).style.borderColor = '#e5e7eb';
              }}
              >
                <div style={{ fontWeight: 600, fontSize: 14 }}>{t.title}</div>
                {t.description && (
                  <div style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>{t.description}</div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{
            padding: 12,
            background: '#fef3c7',
            border: '1px solid #fde68a',
            borderRadius: 6,
            color: '#92400e',
            fontSize: 13
          }}>
            No evaluation tasks yet. Use "Add Task" to create them.
          </div>
        )}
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
