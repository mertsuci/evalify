'use client'

import React, { useEffect, useState } from 'react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface ParticipantData {
  user_id: number
  email: string
  name?: string
  enrollment_status: string
  quiz_score?: number
  quiz_attempt_id?: number
  quiz_responses?: any[]
}

interface ViewParticipantsPanelProps {
  studyId: number
  studyTitle: string
  onClose: () => void
}

const ViewParticipantsPanel: React.FC<ViewParticipantsPanelProps> = ({ studyId, studyTitle, onClose }) => {
  const [participants, setParticipants] = useState<ParticipantData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [processing, setProcessing] = useState(false)
  const [approval, setApproval] = useState<{ [key: number]: { notes?: string } }>({})

  useEffect(() => {
    fetchParticipants()
  }, [studyId])

  const fetchParticipants = async () => {
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem('authToken')
      const res = await fetch(`${API}/api/projects/${studyId}/participants/`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `HTTP ${res.status}`)
      }

      const data = await res.json()
      setParticipants(data.participants || [])
    } catch (e: any) {
      console.error('Error fetching participants:', e)
      setError(e.message || 'Failed to load participants')
    } finally {
      setLoading(false)
    }
  }

  const handleApprovalAction = async (userId: number, action: 'approve' | 'reject') => {
    try {
      setProcessing(true)
      const token = localStorage.getItem('authToken')
      const res = await fetch(
        `${API}/api/projects/${studyId}/participants/${userId}/approve/`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ action, notes: approval[userId]?.notes || '' }),
        }
      )

      if (res.ok) {
        alert(`Participant ${action}ed successfully`)
        await fetchParticipants()
      } else {
        const err = await res.json().catch(() => ({}))
        alert(`Error: ${err.detail || 'Unknown error'}`)
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`)
    } finally {
      setProcessing(false)
    }
  }

  const getStatusColor = (status: string) => {
    const s = status?.toLowerCase() || ''
    if (s.includes('invited') || s.includes('pending')) return '#fbbf24'
    if (s.includes('enrolled') || s.includes('approved')) return '#60a5fa'
    if (s.includes('completed')) return '#10b981'
    if (s.includes('rejected')) return '#ef4444'
    return '#6b7280'
  }

  return (
    <div
      style={{
        padding: '20px',
        maxWidth: '1200px',
        margin: '0 auto',
        backgroundColor: '#ffffff',
        borderRadius: '8px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '24px',
          borderBottom: '1px solid #e5e7eb',
          paddingBottom: '16px',
        }}
      >
        <div>
          <h2 style={{ margin: '0 0 4px 0', fontSize: '24px', fontWeight: '600' }}>
            👥 Study Participants
          </h2>
          <p style={{ margin: 0, fontSize: '14px', color: '#6b7280' }}>
            {studyTitle}
          </p>
        </div>
        <button
          onClick={onClose}
          style={{
            padding: '8px 16px',
            backgroundColor: '#f3f4f6',
            border: '1px solid #d1d5db',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '500',
            transition: 'all 0.2s',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.backgroundColor = '#e5e7eb'
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.backgroundColor = '#f3f4f6'
          }}
        >
          ✕ Close
        </button>
      </div>

      {loading && (
        <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
          ⏳ Loading participants...
        </div>
      )}

      {error && (
        <div
          style={{
            padding: '16px',
            backgroundColor: '#fee2e2',
            border: '1px solid #fca5a5',
            borderRadius: '6px',
            color: '#991b1b',
            marginBottom: '20px',
          }}
        >
          ⚠️ {error}
        </div>
      )}

      {!loading && participants.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px 20px', color: '#6b7280' }}>
          No participants yet
        </div>
      )}

      {!loading && participants.length > 0 && (
        <div style={{ display: 'grid', gap: '12px' }}>
          {participants.map((p) => (
            <div
              key={p.user_id}
              style={{
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                overflow: 'hidden',
                backgroundColor: expandedId === p.user_id ? '#f9fafb' : '#ffffff',
                transition: 'all 0.2s',
              }}
            >
              {/* Header Row */}
              <div
                onClick={() => setExpandedId(expandedId === p.user_id ? null : p.user_id)}
                style={{
                  padding: '12px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  background: 'var(--panel-bg)',
                  userSelect: 'none'
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 16 }}>{p.name || p.email}</div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>{p.email}</div>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <span style={{
                    padding: '4px 12px',
                    background: getStatusColor(p.enrollment_status),
                    color: 'white',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: '600',
                    textTransform: 'capitalize'
                  }}>
                    {p.enrollment_status}
                  </span>

                  {p.quiz_score !== null && typeof p.quiz_score !== 'undefined' && (
                    <div style={{ fontSize: '14px', fontWeight: '600', color: '#3b82f6' }}>
                      📊 {p.quiz_score}%
                    </div>
                  )}

                  <div style={{ fontSize: '18px', color: '#6b7280' }}>
                    {expandedId === p.user_id ? '▼' : '▶'}
                  </div>
                </div>
              </div>

              {/* Expanded Content */}
              {expandedId === p.user_id && (
                <div style={{ padding: 16, borderTop: '1px solid var(--border)', background: 'var(--bg)' }}>
                  {/* Quiz Responses */}
                  {p.quiz_responses && p.quiz_responses.length > 0 && (
                    <div style={{ marginBottom: 20 }}>
                      <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 600 }}>Quiz Responses</h4>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {p.quiz_responses.map((resp: any, idx: number) => (
                          <div key={idx} style={{
                            padding: 12,
                            background: 'var(--panel-bg)',
                            borderRadius: 6,
                            border: '1px solid var(--border)'
                          }}>
                            {/* Multiple Choice / True-False */}
                            {resp.selected_option !== null && (
                              <div>
                                <strong>Q{idx + 1}:</strong> {resp.selected_option}
                                {resp.is_correct === true && <span style={{ color: '#10b981', marginLeft: 8 }}>✔ Correct</span>}
                                {resp.is_correct === false && <span style={{ color: '#ef4444', marginLeft: 8 }}>✖ Incorrect</span>}
                              </div>
                            )}

                            {/* Open-ended Response */}
                            {resp.response_text && (
                              <div style={{ marginTop: 8 }}>
                                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Participant's Answer:</div>
                                <div style={{
                                  padding: 8,
                                  background: '#f5f5f5',
                                  borderLeft: '3px solid var(--accent)',
                                  fontSize: 13,
                                  fontFamily: 'monospace',
                                  maxHeight: 120,
                                  overflow: 'auto'
                                }}>
                                  {resp.response_text}
                                </div>

                                {/* AI Grading */}
                                {resp.ai_feedback && (
                                  <div style={{ marginTop: 8 }}>
                                    <div style={{
                                      padding: 8,
                                      background: '#dbeafe',
                                      borderRadius: 4,
                                      border: '1px solid #93c5fd'
                                    }}>
                                      <div style={{ fontSize: 12, fontWeight: 600, color: '#1e40af', marginBottom: 4 }}>
                                        🤖 AI Grade: {resp.ai_score}/{resp.max_points} (Confidence: {resp.ai_confidence}%)
                                      </div>
                                      <div style={{ fontSize: 12, color: '#1e40af' }}>{resp.ai_feedback}</div>

                                      {/* Approval Buttons for AI Grades */}
                                      {resp.grading_status === 'ai_graded' && (
                                        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                                          <button
                                            onClick={() => {
                                              // Approve AI grade
                                              fetch(`${API}/api/question-responses/${resp.id}/approve-grade/`, {
                                                method: 'POST',
                                                headers: {
                                                  'Content-Type': 'application/json',
                                                  Authorization: `Bearer ${localStorage.getItem('authToken')}`
                                                },
                                                body: JSON.stringify({ action: 'approve' })
                                              }).then(() => {
                                                alert('Grade approved')
                                                fetchParticipants()
                                              }).catch(e => alert(`Error: ${e.message}`))
                                            }}
                                            style={{
                                              flex: 1,
                                              padding: '4px 8px',
                                              background: '#10b981',
                                              color: 'white',
                                              border: 'none',
                                              borderRadius: 4,
                                              cursor: 'pointer',
                                              fontSize: 11
                                            }}
                                          >
                                            Approve
                                          </button>
                                          <button
                                            onClick={() => {
                                              const override = prompt('Enter override score:')
                                              if (override !== null) {
                                                fetch(`${API}/api/question-responses/${resp.id}/approve-grade/`, {
                                                  method: 'POST',
                                                  headers: {
                                                    'Content-Type': 'application/json',
                                                    Authorization: `Bearer ${localStorage.getItem('authToken')}`
                                                  },
                                                  body: JSON.stringify({
                                                    action: 'override',
                                                    researcher_score: parseFloat(override)
                                                  })
                                                }).then(() => {
                                                  alert('Grade overridden')
                                                  fetchParticipants()
                                                }).catch(e => alert(`Error: ${e.message}`))
                                              }
                                            }}
                                            style={{
                                              flex: 1,
                                              padding: '4px 8px',
                                              background: '#f59e0b',
                                              color: 'white',
                                              border: 'none',
                                              borderRadius: 4,
                                              cursor: 'pointer',
                                              fontSize: 11
                                            }}
                                          >
                                            Override
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Approval Section - show for pending and quiz_completed */}
                  {(p.enrollment_status === 'pending' || p.enrollment_status === 'quiz_completed') && (
                    <div style={{
                      padding: 12,
                      background: '#fffbeb',
                      border: '1px solid #fcd34d',
                      borderRadius: 6,
                      marginTop: 12
                    }}>
                      <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 600 }}>Approve Participant</h4>

                      <div style={{ marginBottom: 12 }}>
                        <label style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600 }}>Notes:</label>
                        <textarea
                          value={approval[p.user_id]?.notes || ''}
                          onChange={(e) => setApproval(prev => ({
                            ...prev,
                            [p.user_id]: { ...prev[p.user_id], notes: e.target.value }
                          }))}
                          placeholder="Add any notes for this participant..."
                          rows={3}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            border: '1px solid var(--border)',
                            borderRadius: 6,
                            fontFamily: 'inherit',
                            fontSize: 13
                          }}
                        />
                      </div>

                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          onClick={() => handleApprovalAction(p.user_id, 'approve')}
                          disabled={processing}
                          style={{
                            flex: 1,
                            padding: '8px 16px',
                            background: '#10b981',
                            color: 'white',
                            border: 'none',
                            borderRadius: 6,
                            cursor: processing ? 'not-allowed' : 'pointer',
                            fontWeight: 600,
                            opacity: processing ? 0.6 : 1
                          }}
                        >
                          {processing ? 'Processing...' : '✔ Approve'}
                        </button>
                        <button
                          onClick={() => handleApprovalAction(p.user_id, 'reject')}
                          disabled={processing}
                          style={{
                            flex: 1,
                            padding: '8px 16px',
                            background: '#ef4444',
                            color: 'white',
                            border: 'none',
                            borderRadius: 6,
                            cursor: processing ? 'not-allowed' : 'pointer',
                            fontWeight: 600,
                            opacity: processing ? 0.6 : 1
                          }}
                        >
                          {processing ? 'Processing...' : '✖ Reject'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Approved/Rejected Status */}
                  {p.enrollment_status === 'enrolled' && (
                    <div style={{
                      padding: 12,
                      background: '#dcfce7',
                      border: '1px solid #86efac',
                      borderRadius: 6
                    }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#166534' }}>✔ Approved</div>
                    </div>
                  )}

                  {p.enrollment_status === 'rejected' && (
                    <div style={{
                      padding: 12,
                      background: '#fee2e2',
                      border: '1px solid #fca5a5',
                      borderRadius: 6
                    }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#991b1b' }}>✖ Rejected</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default ViewParticipantsPanel
