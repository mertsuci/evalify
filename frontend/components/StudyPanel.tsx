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
};

const StudyPanel: React.FC<StudyPanelProps> = ({ study, onClose }) => {
  return (
    <div style={{ background: 'var(--panel-bg)', padding: 24, borderRadius: 12, boxShadow: 'var(--card-shadow)', maxWidth: 600, margin: '0 auto' }}>
      <button style={{ float: 'right', background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }} onClick={onClose}>Kapat</button>
      <h2>{study.title}</h2>
      <p>{study.description || 'No description.'}</p>
      <h3>Artifacts</h3>
      {study.artifacts && study.artifacts.length > 0 ? (
        <ul>
          {study.artifacts.map(a => (
            <li key={a.id}>{a.title || a.name || a.filename || a.url || a.id}</li>
          ))}
        </ul>
      ) : (
        <div style={{ color: 'var(--muted)' }}>No artifacts.</div>
      )}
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
      <button style={{ marginTop: 16, background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, padding: '8px 16px', cursor: 'pointer' }}>Katılımcı Davet Et</button>
    </div>
  );
};

export default StudyPanel;
