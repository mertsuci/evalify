import React, { useEffect, useState } from 'react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Question {
  id: number
  text: string
  type: 'multiple_choice' | 'true_false' | 'open_ended'
  answer_options?: string[]
  correct_answer: string
  participant_response: string | any
  is_correct: boolean
  points_earned: number
  ai_explanation?: string
}

interface AttemptDetails {
  ok: boolean
  attempt_id: number
  participant_name: string
  participant_email: string
  questions: Question[]
}

const QuizAttemptDetailsModal: React.FC<{
  quizId: number
  attemptId: number
  participantName: string
  participantEmail: string
  onClose: () => void
}> = ({ quizId, attemptId, participantName, participantEmail, onClose }) => {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [details, setDetails] = useState<AttemptDetails | null>(null)

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        setLoading(true)
        const token = localStorage.getItem('userId')
        const res = await fetch(`${API}/api/quizzes/${quizId}/attempts/${attemptId}/details/`, {
          headers: token ? { 'X-User-Id': token } : {},
        })
        if (!res.ok) {
          throw new Error(`Failed to load attempt details (${res.status})`)
        }
        const data = await res.json()
        setDetails(data)
      } catch (e: any) {
        setError(e.message)
      } finally {
        setLoading(false)
      }
    }
    fetchDetails()
  }, [quizId, attemptId])

  const renderAnswer = (question: Question) => {
    const isCorrect = question.is_correct
    const bgColor = isCorrect ? 'var(--info-bg)' : 'var(--danger-bg)' // light green or light red
    const textColor = isCorrect ? 'var(--primary-text)' : 'var(--danger-text)'
    const borderColor = isCorrect ? 'var(--success)' : 'var(--danger)'

    if (question.type === 'multiple_choice') {
      return (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            <strong style={{ color: 'var(--primary-text)' }}>✓ Correct Answer:</strong> {question.correct_answer}
          </div>
          <div
            style={{
              marginTop: 6,
              padding: 8,
              borderRadius: 4,
              background: bgColor,
              border: `1px solid ${borderColor}`,
              color: textColor,
            }}
          >
            <strong>Participant's Answer:</strong> {question.participant_response || 'No answer'}
          </div>
        </div>
      )
    } else if (question.type === 'true_false') {
      return (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            <strong style={{ color: 'var(--primary-text)' }}>✓ Correct Answer:</strong> {String(question.correct_answer).toUpperCase()}
          </div>
          <div
            style={{
              marginTop: 6,
              padding: 8,
              borderRadius: 4,
              background: bgColor,
              border: `1px solid ${borderColor}`,
              color: textColor,
            }}
          >
            <strong>Participant's Answer:</strong> {String(question.participant_response || 'No answer').toUpperCase()}
          </div>
        </div>
      )
    } else if (question.type === 'open_ended') {
      return (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>
            <strong style={{ color: 'var(--primary-text)' }}>✓ Expected Answer:</strong> {question.correct_answer}
          </div>
          <div
            style={{
              padding: 10,
              borderRadius: 4,
              background: bgColor,
              border: `1px solid ${borderColor}`,
              color: textColor,
            }}
          >
            <strong>Participant's Response:</strong>
            <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{question.participant_response || 'No response'}</div>
          </div>

          {/* AI Explanation */}
          {question.ai_explanation && (
            <div
              style={{
                marginTop: 8,
                padding: 10,
                borderRadius: 4,
                background: 'var(--primary-bg)',
                border: '1px solid var(--info-bg)',
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary-text)', marginBottom: 4 }}>
                🤖 AI Evaluation Explanation:
              </div>
              <div style={{ fontSize: 12, color: 'var(--primary-text)' }}>{question.ai_explanation}</div>
            </div>
          )}
        </div>
      )
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1300,
      }}
    >
      <div
        style={{
          width: '90%',
          maxWidth: 900,
          maxHeight: '90vh',
          overflow: 'auto',
          background: 'var(--panel-bg)',
          borderRadius: 12,
          padding: 20,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h2 style={{ margin: '0 0 4px 0' }}>Attempt Details</h2>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              {participantName} ({participantEmail})
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'transparent',
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>

        {loading && <div style={{ textAlign: 'center', padding: 20 }}>Loading attempt details...</div>}
        {error && (
          <div style={{ padding: 12, background: 'var(--danger-bg)', borderRadius: 6, color: 'var(--danger-text)' }}>
            Error: {error}
          </div>
        )}

        {!loading && details && (
          <div style={{ display: 'grid', gap: 16 }}>
            {details.questions.map((q, idx) => {
              const bgColor = q.is_correct ? 'var(--info-bg)' : 'var(--danger-bg)'
              const borderColor = q.is_correct ? 'var(--success)' : 'var(--danger)'

              return (
                <div
                  key={q.id}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: `2px solid ${borderColor}`,
                    background: bgColor,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>
                        Question {idx + 1} ({q.type.replace('_', ' ')})
                      </div>
                      <div style={{ marginTop: 4, color: 'var(--muted)' }}>{q.text}</div>
                    </div>
                    <div
                      style={{
                        padding: '6px 10px',
                        borderRadius: 4,
                        background: q.is_correct ? 'var(--primary-text)' : 'var(--danger-text)',
                        color: 'white',
                        fontSize: 12,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {q.points_earned}/{1.0} pts
                    </div>
                  </div>

                  {renderAnswer(q)}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default QuizAttemptDetailsModal
