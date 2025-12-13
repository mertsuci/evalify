import React, { useEffect, useState } from 'react'
import QuizAttemptDetailsModal from './QuizAttemptDetailsModal'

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
  const [selectedAttempt, setSelectedAttempt] = useState<any>(null)
  const [gradingModal, setGradingModal] = useState<any>(null)
  const [gradingInProgress, setGradingInProgress] = useState(false)

  useEffect(() => {
    if (!quizId) return
    const fetchResults = async () => {
      setLoading(true)
      setError(null)
      try {
        const token = localStorage.getItem('userId')
        const res = await fetch(`${API}/api/quizzes/${quizId}/attempts/`, {
          headers: token ? { 'X-User-Id': token } : {},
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
      const token = localStorage.getItem('userId')
      const res = await fetch(`${API}/api/question-responses/${responseId}/approve-grade/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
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
      const token = localStorage.getItem('userId')
      const res = await fetch(`${API}/api/question-responses/${responseId}/approve-grade/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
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
      <>
        {selectedAttempt && (
          <QuizAttemptDetailsModal
            quizId={Number(quizId)}
            attemptId={selectedAttempt.id}
            participantName={selectedAttempt.name}
            participantEmail={selectedAttempt.email}
            onClose={() => setSelectedAttempt(null)}
          />
        )}

        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200 }}>
          <div style={{ width: '90%', maxWidth: 1000, maxHeight: '90vh', overflow: 'auto', background: 'var(--panel-bg)', borderRadius: 12, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Quiz Results</h3>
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
                  <div
                    key={a.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--panel-bg)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 700 }}>{a.name || `Participant #${idx + 1}`}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{a.email}</div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                        <div style={{ fontSize: 16, fontWeight: 700, color: a.passed ? 'var(--primary-text)' : 'var(--danger-text)' }}>
                          {formatPct(a.percentage_score)}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          {a.score?.toFixed(2) || '0'}/{a.total_possible_score?.toFixed(2) || '0'}
                        </div>
                      </div>
                    </div>
                    <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {a.started_at ? new Date(a.started_at).toLocaleString() : 'No date'}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          onClick={() => setSelectedAttempt(a)}
                          style={{
                            padding: '6px 14px',
                            borderRadius: 6,
                            border: 'none',
                            background: 'var(--primary)',
                            color: 'white',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'background 0.2s ease',
                          }}
                          onMouseEnter={(e) => {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary-dark)'
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary)'
                          }}
                        >
                          View Details
                        </button>
                        <button
                          onClick={() => setSelectedAttempt(a)}
                          style={{
                            padding: '6px 14px',
                            borderRadius: 6,
                            border: 'none',
                            background: 'var(--primary)',
                            color: 'white',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'background 0.2s ease',
                          }}
                          onMouseEnter={(e) => {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary-dark)'
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary)'
                          }}
                        >
                          View Answers
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
      </>
    </ErrorBoundary>
  )
}

export default QuizResultsPanel
