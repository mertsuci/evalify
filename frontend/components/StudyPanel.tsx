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
  onDownloadArtifact
  ,
  onViewQuiz
}) => {
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  return (
    <div style={{ background: 'var(--panel-bg)', padding: 24, borderRadius: 12, boxShadow: 'var(--card-shadow)', maxWidth: 800, margin: '0 auto' }}>
      <button style={{ float: 'right', background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }} onClick={onClose}>Close</button>
      <h2>{study.title}</h2>
      <p>{study.description || 'No description.'}</p>

      <h3>Participants</h3>
      {study.participants && study.participants.length > 0 ? (
        <ul>
          {study.participants.map(p => (
            <li key={p.id}>{p.name || p.email || p.id}</li>
          ))}
        </ul>
      ) : (
        <div style={{ color: 'var(--muted)' }}>No participants.</div>
      )}

      <h3>Quizzes</h3>
      <div style={{ color: 'var(--muted)', marginBottom: 16 }}>Quizzes will be displayed here once added to the study.</div>

      <div style={{ marginTop: 24, marginBottom: 16, display: 'flex', gap: 12 }}>
        <button
          style={{ background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, padding: '8px 16px', cursor: 'pointer' }}
          onClick={() => setShowInvitePanel(true)}
        >
          Invite Participants
        </button>
        <button
          style={{ background: '#3b82f6', color: 'white', border: 'none', borderRadius: 6, padding: '8px 16px', cursor: 'pointer' }}
          onClick={onCreateQuiz}
        >
          {study.hasQuiz ? 'Change Quiz' : 'Add Quiz'}
        </button>
        <button
          style={{ background: '#6b7280', color: 'white', border: 'none', borderRadius: 6, padding: '8px 16px', cursor: 'pointer' }}
          onClick={() => onViewQuiz && onViewQuiz()}
        >
          View Quiz
        </button>
        <button
          style={{ background: '#10b981', color: 'white', border: 'none', borderRadius: 6, padding: '8px 16px', cursor: 'pointer' }}
          onClick={onAddTask}
        >
          Add Task
        </button>
      </div>

      <h3>Evaluation Tasks</h3>
      {study.tasks && study.tasks.length > 0 ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {study.tasks.map(t => (
            <div key={t.id} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 6 }}>
              <div style={{ fontWeight: 600 }}>{t.title}</div>
              {t.description && <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>{t.description}</div>}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ color: 'var(--muted)' }}>No evaluation tasks.</div>
      )}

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
                  // Could refresh participants list here if needed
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
