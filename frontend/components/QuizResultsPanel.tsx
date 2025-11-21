import React, { useEffect, useState } from 'react'

class ErrorBoundary extends React.Component<any, { hasError: boolean; error?: any }> {
  constructor(props: any) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error }
  }
  componentDidCatch(error: any, info: any) {
    console.error('ErrorBoundary caught error in QuizResultsPanel:', error, info)
  }
  render() {
    if ((this.state as any).hasError) {
      return (
        <div style={{ padding: 20 }}>
          <h3>Something went wrong rendering results</h3>
          <div style={{ color: 'var(--muted)' }}>Please check the browser console for details.</div>
        </div>
      )
    }
    return this.props.children
  }
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const QuizResultsPanel: React.FC<{ quizId: number | string; onClose?: () => void; isResearcher?: boolean }> = ({ quizId, onClose, isResearcher }) => {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempts, setAttempts] = useState<any[]>([])
  const [stats, setStats] = useState<any>(null)
  const [gradingModal, setGradingModal] = useState<any>(null)
  const [gradingInProgress, setGradingInProgress] = useState(false)

  useEffect(() => {
    if (!quizId) return
    const fetchResults = async () => {
      setLoading(true)
      setError(null)
      try {
        const token = localStorage.getItem('authToken')
        const res = await fetch(`${API}/api/quizzes/${quizId}/attempts/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) {
          const d = await res.json().catch(() => ({}))
          throw new Error(d.detail || `Failed to load results (${res.status})`)
        }
        const data = await res.json()
        if (!data.ok) throw new Error(data.detail || 'No results')
        setAttempts(data.attempts || [])
        setStats(data.stats || null)
      } catch (e: any) {
        setError(e.message || 'Failed to load results')
      } finally {
        setLoading(false)
      }
    }
    fetchResults()
  }, [quizId])

  const formatPct = (v: any) => {
    if (v === null || typeof v === 'undefined') return 'N/A'
    const n = (typeof v === 'number') ? v : (Number(v))
    if (!isFinite(n)) return 'N/A'
    return `${n.toFixed(2)}%`
  }

  const gradeOpenEndedResponse = async (attemptId: number, responseId: number) => {
    try {
      setGradingInProgress(true)
      const token = localStorage.getItem('authToken')
      const res = await fetch(`${API}/api/question-responses/${responseId}/approve-grade/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'grade_request',
          attempt_id: attemptId,
          question_response_id: responseId
        })
      })

      if (res.ok) {
        // Refresh results
        location.reload()
      } else {
        const err = await res.json().catch(() => ({}))
        alert(`Grading failed: ${err.detail || 'Unknown error'}`)
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`)
    } finally {
      setGradingInProgress(false)
    }
  }

  const approveGrade = async (responseId: number, action: 'approve' | 'reject' | 'override', overrideScore?: number) => {
    try {
      const token = localStorage.getItem('authToken')
      const res = await fetch(`${API}/api/question-responses/${responseId}/approve-grade/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action,
          researcher_score: overrideScore,
          researcher_feedback: gradingModal?.feedback || ''
        })
      })

      if (res.ok) {
        alert(`Grade ${action}ed successfully`)
        setGradingModal(null)
        location.reload()
      } else {
        const err = await res.json().catch(() => ({}))
        alert(`Failed: ${err.detail}`)
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`)
    }
  }

  return (
    <ErrorBoundary>
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200 }}>
        <div style={{ width: '90%', maxWidth: 1000, maxHeight: '90vh', overflow: 'auto', background: 'var(--panel-bg)', borderRadius: 12, padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Quiz Results (anonymous)</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={onClose} style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'transparent' }}>Close</button>
          </div>
        </div>

        {loading && <div>Loading results...</div>}
        {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}

        {!loading && !error && (
          <div>
            {stats && (
              <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                <div style={{ padding: 12, background: 'var(--bg)', borderRadius: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>{stats.count ?? attempts.length}</div>
                  <div style={{ color: 'var(--muted)' }}>Attempts</div>
                </div>
                <div style={{ padding: 12, background: 'var(--bg)', borderRadius: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>{formatPct(stats.avg_percentage)}</div>
                  <div style={{ color: 'var(--muted)' }}>Average %</div>
                </div>
                <div style={{ padding: 12, background: 'var(--bg)', borderRadius: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>{formatPct(stats.pass_rate_percent)}</div>
                  <div style={{ color: 'var(--muted)' }}>Pass Rate</div>
                </div>
              </div>
            )}

            {attempts.length === 0 ? (
              <div style={{ color: 'var(--muted)' }}>No attempts yet.</div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {attempts.map((a: any, idx: number) => (
                  <div key={a.attempt_id} style={{ padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--panel-bg)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontWeight: 700 }}>{a.anon_label || `Participant #${idx+1}`}</div>
                      <div style={{ fontSize: 13, color: 'var(--muted)' }}>{formatPct(a.percentage)}</div>
                    </div>
                    <div style={{ marginTop: 8, color: 'var(--muted)' }}>Attempt id: {a.attempt_id} • {a.started_at ? new Date(a.started_at).toLocaleString() : ''}</div>

                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontWeight: 600, marginBottom: 6 }}>Responses</div>
                      {Array.isArray(a.responses) && a.responses.length > 0 ? (
                        <div style={{ display: 'grid', gap: 8 }}>
                          {a.responses.map((r: any, qidx: number) => (
                            <div key={qidx} style={{ padding: 10, borderRadius: 6, background: '#fff', border: '1px solid #eee' }}>
                              <div style={{ fontWeight: 700 }}>Question ID: {r.question_id}</div>
                              <div style={{ marginTop: 6 }}>
                                {r.selected_option !== null && typeof r.selected_option !== 'undefined' ? (
                                  <div><strong>Selected:</strong> {typeof r.selected_option === 'object' ? JSON.stringify(r.selected_option) : String(r.selected_option)}</div>
                                ) : null}
                                {r.response_text ? <div style={{ marginTop: 4 }}><strong>Text:</strong> {r.response_text}</div> : null}
                                
                                {/* AI Grading Info */}
                                {r.ai_feedback && (
                                  <div style={{ marginTop: 8, padding: 8, background: '#f0f9ff', borderRadius: 4, border: '1px solid #bfdbfe' }}>
                                    <div style={{ fontWeight: 600, fontSize: 12, color: '#1e40af' }}>🤖 AI Grade:</div>
                                    <div style={{ fontSize: 12, color: '#1e40af', marginTop: 4 }}>
                                      Score: <strong>{r.ai_score}/{r.max_points}</strong> | 
                                      Confidence: <strong>{r.ai_confidence}%</strong>
                                    </div>
                                    <div style={{ fontSize: 12, color: '#374151', marginTop: 4 }}>{r.ai_feedback}</div>
                                    
                                    {/* Researcher Actions */}
                                    {isResearcher && r.grading_status === 'ai_graded' && (
                                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                                        <button
                                          onClick={() => approveGrade(r.id, 'approve')}
                                          style={{
                                            flex: 1,
                                            padding: '4px 8px',
                                            background: '#10b981',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: 4,
                                            cursor: 'pointer',
                                            fontSize: 12,
                                            fontWeight: 500
                                          }}
                                        >
                                          ✔ Approve
                                        </button>
                                        <button
                                          onClick={() => {
                                            setGradingModal({ responseId: r.id, attemptId: a.attempt_id, response: r })
                                          }}
                                          style={{
                                            flex: 1,
                                            padding: '4px 8px',
                                            background: '#f59e0b',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: 4,
                                            cursor: 'pointer',
                                            fontSize: 12,
                                            fontWeight: 500
                                          }}
                                        >
                                          ✏️ Override
                                        </button>
                                        <button
                                          onClick={() => approveGrade(r.id, 'reject')}
                                          style={{
                                            flex: 1,
                                            padding: '4px 8px',
                                            background: '#ef4444',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: 4,
                                            cursor: 'pointer',
                                            fontSize: 12,
                                            fontWeight: 500
                                          }}
                                        >
                                          ✖ Reject
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Researcher Applied Grade */}
                                {r.grading_status === 'researcher_approved' && (
                                  <div style={{ marginTop: 8, padding: 8, background: '#dcfce7', borderRadius: 4, border: '1px solid #86efac' }}>
                                    <div style={{ fontWeight: 600, fontSize: 12, color: '#166534' }}>✓ Approved by Researcher</div>
                                    {r.researcher_feedback && (
                                      <div style={{ fontSize: 12, color: '#374151', marginTop: 4 }}>{r.researcher_feedback}</div>
                                    )}
                                  </div>
                                )}

                                {r.grading_status === 'researcher_rejected' && (
                                  <div style={{ marginTop: 8, padding: 8, background: '#fee2e2', borderRadius: 4, border: '1px solid #fca5a5' }}>
                                    <div style={{ fontWeight: 600, fontSize: 12, color: '#991b1b' }}>✖ Rejected by Researcher</div>
                                    {r.researcher_feedback && (
                                      <div style={{ fontSize: 12, color: '#374151', marginTop: 4 }}>{r.researcher_feedback}</div>
                                    )}
                                  </div>
                                )}

                                <div style={{ marginTop: 6, color: 'var(--muted)' }}>
                                  {r.is_correct === true ? '✔ Correct' : r.is_correct === false ? '✖ Incorrect' : '• Pending/manual'}
                                  {typeof r.points_earned !== 'undefined' && r.points_earned !== null ? ` • ${r.points_earned}/${r.max_points}` : ''}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ color: 'var(--muted)' }}>No per-question responses recorded.</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Grading Override Modal */}
        {gradingModal && isResearcher && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1300 }}>
            <div style={{ background: 'var(--panel-bg)', borderRadius: 8, padding: 20, width: '90%', maxWidth: 400 }}>
              <h4 style={{ marginTop: 0 }}>Override Grade</h4>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: 14 }}>
                  Score ({gradingModal.response.max_points} max):
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max={gradingModal.response.max_points}
                  defaultValue={gradingModal.response.ai_score || 0}
                  onChange={(e) => {
                    setGradingModal(prev => ({ ...prev, overrideScore: parseFloat(e.target.value) }))
                  }}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    fontSize: 14
                  }}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: 14 }}>
                  Feedback:
                </label>
                <textarea
                  value={gradingModal.feedback || ''}
                  onChange={(e) => {
                    setGradingModal(prev => ({ ...prev, feedback: e.target.value }))
                  }}
                  placeholder="Your feedback..."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    fontSize: 14,
                    fontFamily: 'inherit'
                  }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => approveGrade(gradingModal.responseId, 'override', gradingModal.overrideScore)}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    background: '#3b82f6',
                    color: 'white',
                    border: 'none',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontWeight: 600
                  }}
                >
                  Save Override
                </button>
                <button
                  onClick={() => setGradingModal(null)}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    background: 'transparent',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </ErrorBoundary>
  )
}

export default QuizResultsPanel
