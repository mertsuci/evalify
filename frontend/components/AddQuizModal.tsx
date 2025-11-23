import React, { useState, useEffect } from 'react'

interface Quiz {
  id: number
  title: string
  description?: string
  question_count?: number
  passing_threshold?: number
  time_limit_minutes?: number
}

interface AddedQuiz extends Quiz {
  added_at?: string
}

interface AddQuizModalProps {
  isOpen: boolean
  studyId: number
  onClose: () => void
  onQuizAdded?: () => void
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try {
    return localStorage.getItem('authToken') || ''
  } catch {
    return ''
  }
}

const AddQuizModal: React.FC<AddQuizModalProps> = ({ isOpen, studyId, onClose, onQuizAdded }) => {
  const [allQuizzes, setAllQuizzes] = useState<Quiz[]>([])
  const [addedQuizzes, setAddedQuizzes] = useState<AddedQuiz[]>([])
  const [selectedQuizId, setSelectedQuizId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<'add' | 'manage'>('add')

  useEffect(() => {
    if (isOpen) {
      fetchQuizzes()
    }
  }, [isOpen])

  const fetchQuizzes = async () => {
    setLoading(true)
    try {
      const token = getAuthToken()

      // Fetch all quizzes
      const allRes = await fetch(`${API}/api/quizzes/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (allRes.ok) {
        const allData = await allRes.json()
        setAllQuizzes(allData)
      }

      // Fetch quizzes added to this study
      const studyRes = await fetch(`${API}/api/studies/${studyId}/quizzes/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (studyRes.ok) {
        const studyData = await studyRes.json()
        setAddedQuizzes(studyData.quizzes || [])
      }
    } catch (err) {
      console.error('Failed to fetch quizzes', err)
    } finally {
      setLoading(false)
    }
  }

  const handleAddQuiz = async () => {
    if (!selectedQuizId) return

    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/studies/${studyId}/add-quiz/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quiz_id: selectedQuizId }),
      })

      if (res.ok) {
        setSelectedQuizId(null)
        await fetchQuizzes()
        onQuizAdded?.()
      } else {
        const err = await res.json()
        alert(`Failed to add quiz: ${err.detail || 'Unknown error'}`)
      }
    } catch (err) {
      alert('Error adding quiz')
      console.error(err)
    }
  }

  const handleRemoveQuiz = async (quizId: number) => {
    if (!confirm('Remove this quiz from the study?')) return

    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/studies/${studyId}/remove-quiz/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quiz_id: quizId }),
      })

      if (res.ok) {
        await fetchQuizzes()
        onQuizAdded?.()
      } else {
        const err = await res.json()
        alert(`Failed to remove quiz: ${err.detail || 'Unknown error'}`)
      }
    } catch (err) {
      alert('Error removing quiz')
      console.error(err)
    }
  }

  if (!isOpen) return null

  const availableQuizzes = allQuizzes.filter(q => !addedQuizzes.some(aq => aq.id === q.id))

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
        maxWidth: 700,
        width: '90%',
        maxHeight: '80vh',
        overflowY: 'auto',
        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24
        }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Manage Study Quizzes</h2>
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

        {/* Tabs */}
        <div style={{
          display: 'flex',
          gap: 12,
          marginBottom: 24,
          borderBottom: '2px solid var(--border)',
        }}>
          <button
            onClick={() => setTab('add')}
            style={{
              padding: '12px 16px',
              background: tab === 'add' ? 'var(--accent)' : 'transparent',
              color: tab === 'add' ? 'white' : 'var(--text)',
              border: 'none',
              borderBottom: tab === 'add' ? '3px solid var(--accent)' : 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14
            }}
          >
            Add Quiz
          </button>
          <button
            onClick={() => setTab('manage')}
            style={{
              padding: '12px 16px',
              background: tab === 'manage' ? 'var(--accent)' : 'transparent',
              color: tab === 'manage' ? 'white' : 'var(--text)',
              border: 'none',
              borderBottom: tab === 'manage' ? '3px solid var(--accent)' : 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14
            }}
          >
            Manage ({addedQuizzes.length})
          </button>
        </div>

        {/* Add Quiz Tab */}
        {tab === 'add' && (
          <div>
            {availableQuizzes.length === 0 ? (
              <div style={{
                padding: 24,
                textAlign: 'center',
                color: 'var(--muted)'
              }}>
                All available quizzes are already added to this study.
              </div>
            ) : (
              <div>
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  marginBottom: 24,
                  maxHeight: '400px',
                  overflowY: 'auto'
                }}>
                  {availableQuizzes.map(quiz => (
                    <div
                      key={quiz.id}
                      onClick={() => setSelectedQuizId(quiz.id)}
                      style={{
                        padding: 16,
                        border: selectedQuizId === quiz.id ? '2px solid #3b82f6' : '1px solid var(--border)',
                        borderRadius: 8,
                        cursor: 'pointer',
                        background: selectedQuizId === quiz.id ? 'rgba(59, 130, 246, 0.05)' : 'var(--bg)',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                        <div>
                          <h4 style={{ margin: '0 0 8px 0', fontWeight: 600 }}>{quiz.title}</h4>
                          {quiz.description && (
                            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                              {quiz.description}
                            </p>
                          )}
                          <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
                            {quiz.question_count && <span>📝 {quiz.question_count} questions</span>}
                            {quiz.passing_threshold && <span>✅ {quiz.passing_threshold}% pass</span>}
                            {quiz.time_limit_minutes && quiz.time_limit_minutes > 0 && (
                              <span>⏱️ {quiz.time_limit_minutes}m</span>
                            )}
                          </div>
                        </div>
                        <div style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          border: '2px solid var(--border)',
                          background: selectedQuizId === quiz.id ? '#3b82f6' : 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'white',
                          fontWeight: 700,
                          marginLeft: 12
                        }}>
                          {selectedQuizId === quiz.id && '✓'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  onClick={handleAddQuiz}
                  disabled={!selectedQuizId}
                  style={{
                    width: '100%',
                    padding: 12,
                    background: selectedQuizId ? '#3b82f6' : '#d1d5db',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    cursor: selectedQuizId ? 'pointer' : 'not-allowed',
                    fontWeight: 600,
                    fontSize: 14
                  }}
                >
                  Add Selected Quiz
                </button>
              </div>
            )}
          </div>
        )}

        {/* Manage Tab */}
        {tab === 'manage' && (
          <div>
            {addedQuizzes.length === 0 ? (
              <div style={{
                padding: 24,
                textAlign: 'center',
                color: 'var(--muted)'
              }}>
                No quizzes added yet. Go to "Add Quiz" tab to add quizzes.
              </div>
            ) : (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                maxHeight: '400px',
                overflowY: 'auto'
              }}>
                {addedQuizzes.map(quiz => (
                  <div
                    key={quiz.id}
                    style={{
                      padding: 16,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      background: 'var(--bg)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'start'
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <h4 style={{ margin: '0 0 8px 0', fontWeight: 600 }}>{quiz.title}</h4>
                      {quiz.description && (
                        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                          {quiz.description}
                        </p>
                      )}
                      <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
                        {quiz.question_count && <span>📝 {quiz.question_count} questions</span>}
                        {quiz.passing_threshold && <span>✅ {quiz.passing_threshold}% pass</span>}
                        {quiz.time_limit_minutes && quiz.time_limit_minutes > 0 && (
                          <span>⏱️ {quiz.time_limit_minutes}m</span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveQuiz(quiz.id)}
                      style={{
                        padding: '8px 12px',
                        background: '#ef4444',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: 12,
                        marginLeft: 12
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default AddQuizModal
