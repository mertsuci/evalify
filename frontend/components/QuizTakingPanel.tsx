import React, { useState, useEffect } from 'react'

interface Question {
  id: number
  question_text: string
  question_type: string
  correct_answer?: string
  answer_options?: string[]
}

interface Quiz {
  id: number
  title: string
  description?: string
  time_limit_minutes?: number
  passing_threshold?: number
}

interface QuizAnswer {
  question_id: number
  answer: string
}

interface QuizTakingPanelProps {
  quiz: Quiz
  questions: Question[]
  onClose: () => void
  onSubmit?: (answers: QuizAnswer[]) => void
  isResearcher?: boolean
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

const formatTime = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

const QuizTakingPanel: React.FC<QuizTakingPanelProps> = ({ quiz, questions, onClose, onSubmit, isResearcher }) => {
  const [answers, setAnswers] = useState<{ [key: number]: string }>({})
  const timeLimitSeconds = Math.max((quiz.time_limit_minutes || 30) * 60, 60)
  const [timeRemaining, setTimeRemaining] = useState<number>(timeLimitSeconds)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // Timer countdown (only for participants, not researchers)
  useEffect(() => {
    if (submitted || isResearcher) return

    const timer = setInterval(() => {
      setTimeRemaining(prev => {
        if (prev <= 1) {
          // Auto-submit when time expires
          handleAutoSubmit()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [submitted, isResearcher])

  // Auto-save answers periodically
  useEffect(() => {
    if (submitted) return

    const saveInterval = setInterval(() => {
      if (Object.keys(answers).length > 0) {
        localStorage.setItem(`quiz_${quiz.id}_answers`, JSON.stringify(answers))
      }
    }, 5000)

    return () => clearInterval(saveInterval)
  }, [answers, quiz.id, submitted])

  // Load previously saved answers
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`quiz_${quiz.id}_answers`)
      if (saved) {
        setAnswers(JSON.parse(saved))
      }
    } catch (e) {
      console.error('Failed to load saved answers', e)
    }
  }, [quiz.id])

  const handleAutoSubmit = async () => {
    setSubmitted(true)
    await submitAnswers(answers)
  }

  const submitAnswers = async (answerData: { [key: number]: string }) => {
    try {
      setIsSubmitting(true)
      const token = getAuthToken()
      
      const payload = {
        quiz_id: quiz.id,
        answers: Object.entries(answerData).map(([qId, answer]) => ({
          question_id: parseInt(qId),
          answer
        }))
      }

      const res = await fetch(`${API}/api/quizzes/${quiz.id}/submit/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {})
        },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Failed to submit quiz')
      }

      localStorage.removeItem(`quiz_${quiz.id}_answers`)
      onSubmit?.(payload.answers)
    } catch (e: any) {
      alert('Error submitting quiz: ' + (e.message || 'Unknown error'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleAnswerChange = (questionId: number, value: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }))
  }

  const handleSubmit = async () => {
    if (!confirm('Are you sure you want to submit your quiz?')) return
    setSubmitted(true)
    await submitAnswers(answers)
  }

  const timeColor = timeRemaining < 300 ? 'var(--danger)' : timeRemaining < 900 ? 'var(--warning)' : 'var(--primary)'
  const isTimeExpired = timeRemaining === 0

  return (
    <div style={{ background: 'var(--panel-bg)', padding: 24, borderRadius: 12, maxWidth: 900, margin: '0 auto' }}>
      {/* Header with Timer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, paddingBottom: 16, borderBottom: '2px solid var(--border)' }}>
        <div>
          <h2 style={{ margin: '0 0 8px 0' }}>{quiz.title}</h2>
          {quiz.description && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>{quiz.description}</p>}
          {isResearcher && <p style={{ margin: '8px 0 0 0', color: 'var(--danger)', fontSize: 12, fontWeight: 600 }}>👨‍🔬 Researcher Preview Mode</p>}
        </div>
        {!isResearcher && (
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Time Remaining</div>
            <div style={{ fontSize: 32, fontWeight: 700, color: timeColor, fontFamily: 'monospace' }}>
              {formatTime(timeRemaining)}
            </div>
            {isTimeExpired && <div style={{ fontSize: 12, color: 'var(--danger)', marginTop: 8, fontWeight: 600 }}>Time Expired - Auto-submitting...</div>}
          </div>
        )}
      </div>

      {submitted ? (
        <div style={{ padding: 24, background: 'var(--accent-light)', borderRadius: 8, textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 8px 0' }}>Quiz Submitted</h3>
          <p style={{ margin: 0, color: 'var(--muted)' }}>Your answers have been saved and submitted.</p>
          <button
            onClick={onClose}
            style={{
              marginTop: 16,
              background: 'var(--accent)',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              padding: '10px 20px',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            Close
          </button>
        </div>
      ) : (
        <>
          {/* Questions */}
          <div style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0, marginBottom: 16 }}>Questions ({questions.length})</h3>
            {questions.map((question, idx) => (
              <div
                key={question.id}
                style={{
                  padding: 16,
                  marginBottom: 12,
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  background: answers[question.id] ? 'var(--accent-light)' : 'transparent'
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 12 }}>
                  {idx + 1}. {question.question_text}
                </div>

                {/* Multiple Choice */}
                {question.question_type === 'multiple_choice' && question.answer_options && (
                  <div style={{ marginLeft: 16 }}>
                    {question.answer_options.map((option, optIdx) => (
                      <label key={optIdx} style={{ display: 'block', marginBottom: 8, cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name={`q${question.id}`}
                          value={option}
                          checked={answers[question.id] === option}
                          onChange={(e) => handleAnswerChange(question.id, e.target.value)}
                          disabled={submitted}
                          style={{ marginRight: 8 }}
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                )}

                {/* True/False */}
                {question.question_type === 'true_false' && (
                  <div style={{ marginLeft: 16 }}>
                    {['True', 'False'].map((opt) => (
                      <label key={opt} style={{ display: 'block', marginBottom: 8, cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name={`q${question.id}`}
                          value={opt}
                          checked={answers[question.id] === opt}
                          onChange={(e) => handleAnswerChange(question.id, e.target.value)}
                          disabled={submitted}
                          style={{ marginRight: 8 }}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                )}

                {/* Open-ended */}
                {question.question_type === 'open_ended' && (
                  <textarea
                    value={answers[question.id] || ''}
                    onChange={(e) => handleAnswerChange(question.id, e.target.value)}
                    disabled={submitted}
                    placeholder="Type your answer here..."
                    style={{
                      width: '100%',
                      minHeight: 100,
                      padding: 12,
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      fontFamily: 'inherit',
                      fontSize: 14,
                      resize: 'vertical'
                    }}
                  />
                )}
              </div>
            ))}
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button
              onClick={onClose}
              disabled={isSubmitting}
              style={{
                background: 'var(--border)',
                color: 'var(--text)',
                border: 'none',
                borderRadius: 6,
                padding: '10px 20px',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                opacity: isSubmitting ? 0.6 : 1
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={isSubmitting || isTimeExpired}
              style={{
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                padding: '10px 20px',
                cursor: isSubmitting || isTimeExpired ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                opacity: isSubmitting || isTimeExpired ? 0.6 : 1
              }}
            >
              {isSubmitting ? 'Submitting...' : 'Submit Quiz'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default QuizTakingPanel
