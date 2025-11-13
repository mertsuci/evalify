import React from 'react';

export type Artifact = {
  id: number | string;
  name?: string;
  title?: string;
  filename?: string;
  url?: string;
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
    artifacts?: Artifact[];
    participants?: Participant[];
  };
  onClose: () => void;
  onInviteParticipant?: () => void; //TODO: implement
  onCreateQuiz?: () => void;
  onDeleteArtifact?: (artifactId: number | string) => void;
  onPreviewArtifact?: (artifact: Artifact) => void;
  onDownloadArtifact?: (artifact: Artifact) => void;
};

const StudyPanel: React.FC<StudyPanelProps> = ({
  study,
  onClose,
  onInviteParticipant,
  onCreateQuiz,
  onDeleteArtifact,
  onPreviewArtifact,
  onDownloadArtifact
}) => {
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

      <div style={{ marginTop: 24, marginBottom: 16, display: 'flex', gap: 12 }}>
        <button
          style={{ background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, padding: '8px 16px', cursor: 'pointer' }}
          onClick={onInviteParticipant}
        >
          Invite Participant
        </button>
        <button
          style={{ background: '#3b82f6', color: 'white', border: 'none', borderRadius: 6, padding: '8px 16px', cursor: 'pointer' }}
          onClick={onCreateQuiz}
        >
          Create Quiz
        </button>
      </div>

      <h3>Artifacts</h3>
      {study.artifacts && study.artifacts.length > 0 ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {study.artifacts.map(a => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 12, border: '1px solid var(--border)', borderRadius: 6 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{a.title || a.name || a.filename || 'Unnamed Artifact'}</div>
                {a.filename && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{a.filename}</div>}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  style={{ padding: '4px 8px', background: '#10b981', color: 'white', border: 'none', borderRadius: 4, fontSize: 12, cursor: 'pointer' }}
                  onClick={() => onPreviewArtifact?.(a)}
                >
                  Preview
                </button>
                <button
                  style={{ padding: '4px 8px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: 4, fontSize: 12, cursor: 'pointer' }}
                  onClick={() => onDownloadArtifact?.(a)}
                >
                  Download
                </button>
                <button
                  style={{ padding: '4px 8px', background: '#ef4444', color: 'white', border: 'none', borderRadius: 4, fontSize: 12, cursor: 'pointer' }}
                  onClick={() => {
                    if (window.confirm('Delete this artifact?')) onDeleteArtifact?.(a.id);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ color: 'var(--muted)' }}>No artifacts.</div>
      )}
    </div>
  );
};

export default StudyPanel;
