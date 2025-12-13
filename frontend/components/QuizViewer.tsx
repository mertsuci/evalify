import React, { useEffect, useState } from 'react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Question {
  id: number
  text: string
  type: 'multiple_choice' | 'true_false' | 'open_ended'
  answer_options?: any[]
  correct_answer?: string
  participant_response?: string
  is_correct?: boolean
  points_earned?: number
  ai_explanation?: string
}

interface QuizViewerProps {
  quizId: number
  attemptId: number
  mode: 'preview' | 'review' // preview: for researcher to see correct answers, review: participant sees their answers with highlights
  onClose: () => void
}

const QuizViewer: React.FC<QuizViewerProps> = ({ quizId, attemptId, mode, onClose }) => {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [quiz, setQuiz] = useState<any>(null)
  const [attemptDetails, setAttemptDetails] = useState<any>(null)

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true)
        const token = localStorage.getItem('userId')
        const headers = token ? { 'X-User-Id': token } : {}

        // Fetch quiz data
        const quizRes = await fetch(`${API}/api/quizzes/${quizId}/`, { headers })
        if (!quizRes.ok) throw new Error('Failed to load quiz')
        const quizData = await quizRes.json()
        setQuiz(quizData.quiz || quizData)

        // Fetch attempt details for review mode
        if (mode === 'review' && attemptId) {
          const detailRes = await fetch(`${API}/api/quizzes/${quizId}/attempts/${attemptId}/details/`, { headers })
          if (!detailRes.ok) throw new Error('Failed to load attempt details')
          const detailData = await detailRes.json()
          setAttemptDetails(detailData)
        }
      } catch (e: any) {
        setError(e.message)
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [quizId, attemptId, mode])

  const renderQuestion = (question: Question, showParticipantResponse: boolean = false) => {
    const isCorrect = question.is_correct
    const bgColor = isCorrect ? 'var(--info-bg)' : 'var(--danger-bg)'
    const textColor = isCorrect ? 'var(--primary-text)' : 'var(--danger-text)'
    const borderColor = isCorrect ? 'var(--success)' : 'var(--danger)'

    return (
      <div
        style={{
          padding: 12,
          borderRadius: 8,
          border: `2px solid ${borderColor}`,
          background: bgColor,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{question.text}</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Type: {question.type.replace('_', ' ')}</div>
          </div>
          {showParticipantResponse && (
            <div
              style={{
                padding: '6px 10px',
                borderRadius: 4,
                background: isCorrect ? 'var(--primary-text)' : 'var(--danger-text)',
                color: 'white',
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              {question.points_earned?.toFixed(2) || '0'}/{1.0} pts
            </div>
          )}
        </div>

        {/* Show correct answer */}
        <div style={{ marginTop: 8, fontSize: 12 }}>
          <div style={{ color: 'var(--primary-text)', fontWeight: 600, marginBottom: 4 }}>✓ Expected Answer:</div>
          <div style={{ padding: 8, background: 'var(--primary-bg)', borderRadius: 4, color: 'var(--primary-text)' }}>
            {question.correct_answer || 'N/A'}
          </div>
        </div>

        {/* Show participant response if in review mode */}
        {showParticipantResponse && question.participant_response && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, color: textColor }}>
              Participant's Answer:
            </div>
            <div
              style={{
                padding: 8,
                background: bgColor,
                borderRadius: 4,
                color: textColor,
                border: `1px solid ${borderColor}`,
              }}
            >
              {question.participant_response}
            </div>
          </div>
        )}

        {/* Show AI explanation for open-ended */}
        {showParticipantResponse && question.type === 'open_ended' && question.ai_explanation && (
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
              🤖 AI Evaluation:
            </div>
            <div style={{ fontSize: 12, color: 'var(--primary-text)' }}>{question.ai_explanation}</div>
          </div>
        )}
      </div>
    )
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
        zIndex: 1400,
      }}
    >
      <div
        style={{
          width: '90%',
          maxWidth: 1000,
          maxHeight: '90vh',
          overflow: 'auto',
          background: 'var(--panel-bg)',
          borderRadius: 12,
          padding: 20,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h2 style={{ margin: '0 0 4px 0' }}>
              {mode === 'preview' ? 'Quiz Preview' : 'Review Your Answers'}
            </h2>
            {quiz && <div style={{ fontSize: 13, color: 'var(--muted)' }}>{quiz.title}</div>}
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

        {loading && <div style={{ textAlign: 'center', padding: 20 }}>Loading...</div>}
        {error && (
          <div style={{ padding: 12, background: 'var(--danger-bg)', borderRadius: 6, color: 'var(--danger-text)' }}>
            Error: {error}
          </div>
        )}

        {!loading && attemptDetails && mode === 'review' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div
              style={{
                padding: 12,
                background: 'var(--bg)',
                borderRadius: 8,
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ fontWeight: 600 }}>Attempt Summary</div>
              <div style={{ fontSize: 14, marginTop: 8, display: 'flex', gap: 16 }}>
                <div>
                  <div style={{ color: 'var(--muted)', fontSize: 12 }}>Participant</div>
                  <div style={{ fontWeight: 600 }}>
                    {attemptDetails.participant_name} ({attemptDetails.participant_email})
                  </div>
                </div>
              </div>
            </div>

            {attemptDetails.questions?.map((q: Question, idx: number) => (
              <div key={q.id}>{renderQuestion(q, true)}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default QuizViewer
