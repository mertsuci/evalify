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

const QuizResultsPanel: React.FC<{ quizId: number | string; onClose?: () => void }> = ({ quizId, onClose }) => {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempts, setAttempts] = useState<any[]>([])
  const [stats, setStats] = useState<any>(null)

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
        </div>
      </div>
    </ErrorBoundary>
  )
}

export default QuizResultsPanel
