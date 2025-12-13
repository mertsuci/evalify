
import React from 'react'

export default function ConfigureArtifactsPanel({ studies, onLoadArtifacts }) {
  return (
    <div>
      <h3>Configure Artifact Evaluation Tasks</h3>
      {studies && studies.length > 0 && studies.map((s) => (
        <div key={s.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, marginBottom: 10 }}>
          <div style={{ fontWeight: 700 }}>{s.title}</div>
          <div style={{ color: 'var(--muted)', fontSize: 13 }}>{s.description || 'No description'}</div>
          <button style={{ marginTop: 8 }} onClick={() => onLoadArtifacts(s.id)}>Load Artifacts</button>
          <div style={{ marginTop: 8 }}>
            {Array.isArray(s.artifacts) && s.artifacts.length > 0 ? (
              <ul style={{ marginLeft: 18 }}>
                {s.artifacts.map((a) => (
                  <li key={a.id}>{a.name || a.filename || a.title || a.url || a.id}</li>
                ))}
              </ul>
            ) : (
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>
                No artifacts loaded.
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
