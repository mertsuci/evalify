import React, { useState, useEffect } from 'react'

interface Question {
  id: number
  question: string
  type: string
  options?: string[]
  correct_answer?: string | number
  correct_index?: number
}

interface Quiz {
  id: number
  title: string
  description?: string
  question_count?: number
  passing_threshold?: number
  time_limit_minutes?: number
}

interface ViewQuizModalProps {
  isOpen: boolean
  studyId: number
  onClose: () => void
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try {
    return localStorage.getItem('userId') || ''
  } catch {
    return ''
  }
}

const ViewQuizModal: React.FC<ViewQuizModalProps> = ({ isOpen, studyId, onClose }) => {
  const [quizzes, setQuizzes] = useState<Quiz[]>([])
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState<'select' | 'view'>('select')

  useEffect(() => {
    if (isOpen) {
      fetchStudyQuizzes()
    }
  }, [isOpen])

  const fetchStudyQuizzes = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/studies/${studyId}/quizzes/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })

      if (res.ok) {
        const data = await res.json()
        setQuizzes(data.quizzes || [])

        // If only one quiz, auto-select and fetch questions
        if (data.quizzes && data.quizzes.length === 1) {
          handleSelectQuiz(data.quizzes[0])
        }
      }
    } catch (err) {
      console.error('Failed to fetch quizzes', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSelectQuiz = async (quiz: Quiz) => {
    setSelectedQuiz(quiz)
    setLoading(true)

    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/quizzes/${quiz.id}/questions/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })

      if (res.ok) {
        const data = await res.json()
        setQuestions(Array.isArray(data) ? data : (data.questions || []))
        setStep('view')
      } else {
        alert('Failed to load quiz questions')
      }
    } catch (err) {
      console.error('Failed to fetch questions', err)
      alert('Error loading questions')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  // No quizzes added
  if (quizzes.length === 0) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2000
      }}>
        <div style={{
          background: 'var(--panel-bg)',
          borderRadius: 12,
          padding: 40,
          maxWidth: 500,
          textAlign: 'center',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
          <h2 style={{ margin: '0 0 12px 0', fontWeight: 700 }}>No Quizzes Added</h2>
          <p style={{ margin: '0 0 24px 0', color: 'var(--muted)', fontSize: 14 }}>
            This study does not have any quizzes yet. Use the "Add Quiz" button to add quizzes.
          </p>
          <button
            onClick={onClose}
            style={{
              padding: '10px 20px',
              background: 'var(--accent)',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            Close
          </button>
        </div>
      </div>
    )
  }

  // Select quiz view
  if (step === 'select' && quizzes.length > 1) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2000
      }}>
        <div style={{
          background: 'var(--panel-bg)',
          borderRadius: 12,
          padding: 24,
          maxWidth: 600,
          width: '90%',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 24
          }}>
            <h2 style={{ margin: 0, fontWeight: 700 }}>Select a Quiz to View</h2>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                fontSize: 24,
                cursor: 'pointer',
                color: 'var(--text)'
              }}
            >
              ×
            </button>
          </div>

          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            maxHeight: '400px',
            overflowY: 'auto'
          }}>
            {quizzes.map(quiz => (
              <button
                key={quiz.id}
                onClick={() => handleSelectQuiz(quiz)}
                style={{
                  padding: 16,
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  background: 'var(--bg)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.2s'
                }}
                onMouseOver={(e) => {
                  const target = e.currentTarget as HTMLButtonElement
                  target.style.background = 'var(--hover-bg)'
                  target.style.borderColor = 'var(--primary)'
                }}
                onMouseOut={(e) => {
                  const target = e.currentTarget as HTMLButtonElement
                  target.style.background = 'var(--bg)'
                  target.style.borderColor = 'var(--border)'
                }}
              >
                <h4 style={{ margin: '0 0 8px 0', fontWeight: 600 }}>{quiz.title}</h4>
                {quiz.description && (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
                    {quiz.description}
                  </p>
                )}
                <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--muted)' }}>
                  {quiz.question_count && <span>📝 {quiz.question_count} questions</span>}
                  {quiz.passing_threshold && <span>✅ {quiz.passing_threshold}% pass</span>}
                  {quiz.time_limit_minutes && quiz.time_limit_minutes > 0 && (
                    <span>⏱️ {quiz.time_limit_minutes}m</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // View quiz questions
  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 2000
    }}>
      <div style={{
        background: 'var(--panel-bg)',
        borderRadius: 12,
        padding: 24,
        maxWidth: 800,
        width: '90%',
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'start',
          marginBottom: 24
        }}>
          <div>
            <h2 style={{ margin: '0 0 8px 0', fontWeight: 700 }}>{selectedQuiz?.title}</h2>
            {selectedQuiz?.description && (
              <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>
                {selectedQuiz.description}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: 24,
              cursor: 'pointer',
              color: 'var(--text)',
              marginLeft: 12
            }}
          >
            ×
          </button>
        </div>

        {/* Quiz Meta */}
        {selectedQuiz && (
          <div style={{
            display: 'flex',
            gap: 16,
            marginBottom: 24,
            padding: 12,
            background: 'var(--bg)',
            borderRadius: 6,
            fontSize: 13
          }}>
            {selectedQuiz.question_count && (
              <span>📝 <strong>{selectedQuiz.question_count}</strong> questions</span>
            )}
            {selectedQuiz.passing_threshold && (
              <span>✅ <strong>{selectedQuiz.passing_threshold}%</strong> to pass</span>
            )}
            {selectedQuiz.time_limit_minutes && selectedQuiz.time_limit_minutes > 0 && (
              <span>⏱️ <strong>{selectedQuiz.time_limit_minutes}</strong> minutes</span>
            )}
          </div>
        )}

        {/* Questions */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
            Loading questions...
          </div>
        ) : questions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
            No questions found for this quiz.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {questions.map((q, idx) => (
              <div
                key={q.id}
                style={{
                  padding: 16,
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  background: 'var(--bg)'
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 8 }}>
                  {idx + 1}. {q.question}
                </div>

                {q.type === 'multiple-choice' && Array.isArray(q.options) && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Options:</div>
                    <ul style={{ margin: 0, paddingLeft: 20 }}>
                      {q.options.map((opt, optIdx) => (
                        <li
                          key={optIdx}
                          style={{
                            padding: '4px 0',
                            color: q.correct_index === optIdx ? 'var(--primary)' : 'var(--text)',
                            fontWeight: q.correct_index === optIdx ? 600 : 400
                          }}
                        >
                          {opt}
                          {q.correct_index === optIdx && ' ✓ (Correct)'}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {q.type === 'true-false' && (
                  <div style={{ marginTop: 12, fontSize: 14 }}>
                    <span style={{
                      display: 'inline-block',
                      padding: '4px 8px',
                      background: q.correct_answer === 'true' ? 'var(--success-bg)' : 'var(--bg)',
                      color: q.correct_answer === 'true' ? 'var(--success-text)' : 'var(--text)',
                      borderRadius: 4,
                      marginRight: 8,
                      fontWeight: q.correct_answer === 'true' ? 600 : 400
                    }}>
                      True {q.correct_answer === 'true' && '✓'}
                    </span>
                    <span style={{
                      display: 'inline-block',
                      padding: '4px 8px',
                      background: q.correct_answer === 'false' ? 'var(--success-bg)' : 'var(--bg)',
                      color: q.correct_answer === 'false' ? 'var(--success-text)' : 'var(--text)',
                      borderRadius: 4,
                      fontWeight: q.correct_answer === 'false' ? 600 : 400
                    }}>
                      False {q.correct_answer === 'false' && '✓'}
                    </span>
                  </div>
                )}

                {q.type === 'open-ended' && (
                  <div style={{
                    marginTop: 12,
                    padding: 8,
                    background: 'var(--bg)',
                    borderRadius: 4,
                    color: 'var(--muted)',
                    fontSize: 13
                  }}>
                    [Open-ended question - no predefined answer]
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Back button if multiple quizzes */}
        {quizzes.length > 1 && step === 'view' && (
          <div style={{ marginTop: 24, display: 'flex', gap: 8 }}>
            <button
              onClick={() => setStep('select')}
              style={{
                padding: '10px 20px',
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: 'var(--text)',
                borderRadius: 6,
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              Back to Selection
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default ViewQuizModal
