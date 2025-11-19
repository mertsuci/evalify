import React, { useEffect, useState } from 'react'

type Quiz = {
  id: number
  title: string
  description?: string
}

type Question = {
  id: number
  question_text: string
  question_type: string
  correct_answer?: string
  answer_options?: any
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
}

const QuizViewPanel: React.FC<{ quizId: number | string; onClose?: () => void }> = ({ quizId, onClose }) => {
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!quizId) return
    const fetchQuiz = async () => {
      setLoading(true)
      setError(null)
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/quizzes/${quizId}/`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.detail || 'Failed to load quiz')
        }
        const data = await res.json()
        setQuiz(data.quiz || null)
        setQuestions(data.questions || [])
      } catch (err: any) {
        setError(err.message || 'Error')
      } finally {
        setLoading(false)
      }
    }
    fetchQuiz()
  }, [quizId])

  return (
    <div style={{ background: 'var(--panel-bg)', padding: 20, borderRadius: 10, maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>{quiz ? quiz.title : `Quiz ${quizId}`}</h2>
        <div>
          {onClose && (
            <button onClick={onClose} style={{ marginLeft: 8 }}>Close</button>
          )}
        </div>
      </div>

      {loading && <div>Loading...</div>}
      {error && <div style={{ color: 'red' }}>{error}</div>}

      {quiz && (
        <div>
          {quiz.description && <p style={{ color: 'var(--muted)' }}>{quiz.description}</p>}

          <h3>Questions</h3>
          {questions.length === 0 && <div style={{ color: 'var(--muted)' }}>No questions.</div>}
          {questions.map((q, i) => (
            <div key={q.id} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8, marginBottom: 8 }}>
              <div style={{ fontWeight: 600 }}>{i + 1}. {q.question_text}</div>
              <div style={{ color: 'var(--muted)', marginTop: 6 }}>
                Type: {q.question_type}
              </div>
              {q.answer_options && (
                <div style={{ marginTop: 8 }}>
                  <strong>Options:</strong>
                  <ul>
                    {Array.isArray(q.answer_options) ? q.answer_options.map((opt: any, idx: number) => <li key={idx}>{opt}</li>) : <li>{JSON.stringify(q.answer_options)}</li>}
                  </ul>
                </div>
              )}
              {q.correct_answer && (
                <div style={{ marginTop: 6 }}><strong>Correct:</strong> {q.correct_answer}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default QuizViewPanel
