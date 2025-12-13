
import React from 'react'

export default function ManageStudyPanel({ projects, onDelete, onOpen, onCreate }) {
  return (
    <div style={{ padding: 16 }}>
      <h3 style={{ margin: '0 0 16px' }}>Manage Studies</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
        {/* Create New Study Card */}
        <div
          onClick={onCreate}
          style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 160, border: '2px dashed var(--border)' }}
        >
          <div style={{ fontSize: 48, marginBottom: 8 }}>+</div>
          <div style={{ fontWeight: 600 }}>Create Study</div>
        </div>
        {/* Existing Studies */}
        {projects.map((p) => (
          <div key={p.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, position: 'relative' }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>{p.title}</div>
            <div style={{ color: 'var(--muted)', fontSize: 13 }}>{p.description || 'No description available'}</div>
            <div style={{ marginTop: 'auto', paddingTop: 8, fontSize: 12, color: 'var(--muted)' }}>
              {(p.artifacts_count ?? (Array.isArray(p.artifacts) ? p.artifacts.length : 0))} artifacts • {p.enrolled_participants || 0} enrolled • {p.completed_participants || 0} completed
            </div>
            {(p.start_date || p.end_date) && (
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                {p.start_date && `Start: ${new Date(p.start_date).toLocaleDateString()}`}
                {p.start_date && p.end_date && ' • '}
                {p.end_date && `End: ${new Date(p.end_date).toLocaleDateString()}`}
              </div>
            )}
            {(p.min_participants || p.max_participants) && (
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                Participants: {p.min_participants || 0} min / {p.max_participants || '∞'} max
              </div>
            )}
            <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 4 }}>
              <button
                style={{ padding: '4px 10px', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}
                onClick={() => onOpen(p)}
              >Open</button>
              <button
                style={{ padding: '4px 10px', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}
                onClick={() => {
                  if (window.confirm('Delete this study?')) onDelete(p.id);
                }}
              >Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
