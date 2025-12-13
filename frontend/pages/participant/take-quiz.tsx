import Head from 'next/head'
import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/router'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const formatTime = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export default function TakeQuiz() {
  const router = useRouter()
  const { quiz_id, study_id } = router.query

  const [quiz, setQuiz] = useState<any>(null)
  const [questions, setQuestions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<number, any>>({})
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<any | null>(null)
  const [timeRemaining, setTimeRemaining] = useState<number>(0)
  const [timeExpired, setTimeExpired] = useState(false)
  const [startTime, setStartTime] = useState<number>(Date.now())
  const [studyInfo, setStudyInfo] = useState<any>(null)

  useEffect(() => {
    if (!quiz_id) return
    fetchQuiz()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz_id])

  // Timer countdown
  useEffect(() => {
    if (timeRemaining <= 0 || submitting || result || !quiz) return

    const timer = setInterval(() => {
      setTimeRemaining(prev => {
        if (prev <= 1) {
          setTimeExpired(true)
          // Auto-submit when time expires
          handleSubmit()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [timeRemaining, submitting, result, quiz])

  const fetchQuiz = async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('userId')
      const res = await fetch(`${API}/api/quizzes/${quiz_id}/`, {
        headers: {
          'X-User-Id': token
        }
      })
      if (!res.ok) {
        setError('Failed to load quiz')
        return
      }
      const data = await res.json()
      if (data && data.ok) {
        setQuiz(data.quiz)
        setQuestions(data.questions || [])
        // Set timer - default to 30 minutes if not set
        const timeLimit = data.quiz.time_limit_minutes || 30
        setTimeRemaining(timeLimit * 60)
        // Set start time for calculating time spent
        setStartTime(Date.now())
      } else {
        setError('Invalid quiz data')
      }
    } catch (e) {
      setError('Failed to load quiz')
    } finally {
      setLoading(false)
    }
  }

  const fetchStudyInfo = async () => {
    try {
      const token = localStorage.getItem('userId')
      const res = await fetch(`${API}/api/projects/${study_id}/`, {
        headers: {
          'X-User-Id': token
        }
      })
      if (res.ok) {
        const data = await res.json()
        setStudyInfo(data)
      }
    } catch (e) {
      console.log('Could not fetch study info:', e)
      // Continue anyway - study info is optional
    }
  }

  const setAnswer = (questionId: number, payload: any) => {
    setAnswers(prev => ({ ...prev, [questionId]: payload }))
  }

  const handleSubmit = async () => {
    setSubmitting(true)
    try {
      const token = localStorage.getItem('userId')
      // Build responses array
      const responses = questions.map(q => {
        const ans = answers[q.id]
        if (!ans) {
          return { question_id: q.id }
        }
        if (q.question_type === 'multiple_choice' || q.question_type === 'multiple-choice') {
          return { question_id: q.id, selected_option: ans.selected_index }
        }
        if (q.question_type === 'true_false' || q.question_type === 'true-false') {
          return { question_id: q.id, selected_option: ans.selected }
        }
        // open-ended
        return { question_id: q.id, response_text: ans.text }
      })

      const payload: any = { responses }
      if (study_id) payload.study_id = parseInt(String(study_id))
      // Calculate time spent in seconds
      payload.time_spent_seconds = Math.floor((Date.now() - startTime) / 1000)

      const res = await fetch(`${API}/api/quizzes/${quiz_id}/attempts/`, {
        method: 'POST',
        headers: {
          'X-User-Id': token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })

      if (res.ok) {
        const data = await res.json()
        setResult(data)
      } else {
        const err = await res.json().catch(() => ({}))
        setError(err.detail || 'Failed to submit responses')
      }

    } catch (e) {
      setError('Failed to submit responses')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <div style={{ padding: 20 }}>Loading quiz...</div>
  if (error) return <div style={{ padding: 20, color: 'var(--danger)' }}>{error}</div>

  if (result) {
    // If server returned evaluation details (rare for researchers), show them.
    if (typeof result.score !== 'undefined') {
      return (
        <div style={{ padding: 20, maxWidth: 900, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ background: 'var(--primary)', color: 'white', padding: '8px 12px', borderRadius: 8, fontWeight: 700 }}>✓ Evaluated</div>
            <h2 style={{ margin: 0 }}>Quiz complete</h2>
          </div>

          {studyInfo && (
            <div style={{ marginTop: 16, padding: 16, background: 'var(--primary-bg)', border: '1px solid var(--primary-border)', borderRadius: 8 }}>
              <div style={{ fontWeight: 600, fontSize: 16, color: 'var(--primary-text)', marginBottom: 8 }}>
                Study Application: {studyInfo.title}
              </div>
              <div style={{ fontSize: 14, color: 'var(--primary-text)', lineHeight: 1.6 }}>
                Your quiz has been submitted and your application is now <strong>pending researcher approval</strong>.
                Check your "My Studies" page to track the approval status.
              </div>
            </div>
          )}

          <div style={{ marginTop: 16, padding: 16, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8 }}>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 4 }}>Attempt ID: {result.attempt_id}</div>
            {typeof result.score !== 'undefined' && (
              <div style={{ marginTop: 8, fontSize: 18, fontWeight: 600, color: 'var(--text)' }}>
                Score: {result.score} / {result.total_possible} ({result.percentage ? result.percentage.toFixed(2) : 'N/A'}%)
              </div>
            )}
          </div>

          <div style={{ marginTop: 18 }}>
            <h3 style={{ marginBottom: 8 }}>Question feedback</h3>
            {Array.isArray(result.responses) && result.responses.length > 0 ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {questions.map((q: any, idx: number) => {
                  const summary = result.responses.find((r: any) => r.question_id === q.id) || null
                  const correct = summary?.is_correct
                  return (
                    <div key={q.id} style={{ padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: correct === true ? 'var(--success-bg)' : correct === false ? 'var(--danger-bg)' : 'var(--warning-bg)' }}>
                      <div style={{ fontWeight: 600 }}>{idx + 1}. {q.question_text}</div>
                      <div style={{ marginTop: 6 }}>
                        {correct === true && <span style={{ color: 'var(--success-text)', fontWeight: 700 }}>✔ Correct</span>}
                        {correct === false && <span style={{ color: 'var(--danger-text)', fontWeight: 700 }}>✖ Incorrect</span>}
                        {correct === null && <span style={{ color: 'var(--warning-text)', fontWeight: 700 }}>• Pending manual review</span>}
                      </div>
                      {summary && typeof summary.points_earned !== 'undefined' && (
                        <div style={{ marginTop: 8, color: 'var(--muted)' }}>Points: {summary.points_earned} / {summary.max_points}</div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div style={{ color: 'var(--muted)' }}>No detailed feedback available.</div>
            )}
          </div>

          <div style={{ marginTop: 20 }}>
            <button
              onClick={() => router.push('/participant/home')}
              style={{
                padding: '12px 24px',
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                fontSize: 15,
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              {study_id ? 'View My Studies' : 'Back to Home'}
            </button>
          </div>
        </div>
      )
    }

    // Default: participant view — server intentionally hides score; show generic confirmation
    return (
      <div style={{ padding: 20, maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ background: 'var(--primary)', color: 'white', padding: '8px 12px', borderRadius: 8, fontWeight: 700 }}>✓ Submitted</div>
          <h2 style={{ margin: 0 }}>Quiz submitted successfully</h2>
        </div>

        {studyInfo && (
          <div style={{ marginTop: 16, padding: 16, background: 'var(--primary-bg)', border: '1px solid var(--primary-border)', borderRadius: 8 }}>
            <div style={{ fontWeight: 600, fontSize: 16, color: 'var(--primary-text)', marginBottom: 8 }}>
              Study Application: {studyInfo.title}
            </div>
            <div style={{ fontSize: 14, color: 'var(--primary-text)', lineHeight: 1.6 }}>
              Your quiz has been submitted and your application is now <strong>pending researcher approval</strong>.
              The researcher will review your responses and decide whether to approve your participation.
            </div>
          </div>
        )}

        <div style={{ marginTop: 16, padding: 16, background: 'var(--primary-bg)', border: '1px solid var(--primary-border)', borderRadius: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--primary-text)', marginBottom: 8 }}>What happens next?</div>
          <div style={{ fontSize: 14, color: 'var(--primary-text)', lineHeight: 1.6 }}>
            {study_id ? (
              <>
                <div style={{ marginBottom: 8 }}>1. The researcher will review your quiz responses</div>
                <div style={{ marginBottom: 8 }}>2. You'll receive an email notification when they make a decision</div>
                <div style={{ marginBottom: 8 }}>3. If approved, you can join the study from your "My Studies" page</div>
                <div>4. Check your "My Studies" page to track the status</div>
              </>
            ) : (
              <div>Your responses were submitted successfully. Results are not shown to participants; researchers will be able to view anonymized results and statistics.</div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <div style={{ color: 'var(--muted)' }}>Your responses were submitted successfully. Results are not shown to participants; researchers will be able to view anonymized results and statistics.</div>
        </div>

        <div style={{ marginTop: 20, display: 'flex', gap: 12 }}>
          <button
            onClick={() => router.push('/participant/home')}
            style={{
              padding: '12px 24px',
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              fontSize: 15,
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            {study_id ? 'View My Studies' : 'Back to Home'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: 20, maxWidth: 900, margin: '0 auto' }}>
      <Head>
        <title>Take Quiz - Evalify</title>
      </Head>

      {studyInfo && (
        <div style={{
          marginBottom: 20,
          padding: 16,
          background: 'var(--warning-bg)',
          border: '1px solid var(--warning-border)',
          borderRadius: 8
        }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--warning-text)', marginBottom: 4 }}>
            Study Application Quiz
          </div>
          <div style={{ fontSize: 14, color: 'var(--warning-text)' }}>
            You are taking this quiz as part of your application to join: <strong>{studyInfo.title}</strong>
          </div>
        </div>
      )}

      <h1 style={{ marginBottom: 6 }}>{quiz?.title}</h1>
      {quiz?.description && <p style={{ color: 'var(--muted)' }}>{quiz.description}</p>}
      
      {timeRemaining >= 0 && !result && (
        <div style={{ marginTop: 16, marginBottom: 16, padding: 12, background: timeRemaining < 300 ? 'var(--danger-bg)' : timeRemaining < 900 ? 'var(--warning-bg)' : 'var(--primary-bg)', borderRadius: 8, border: `1px solid ${timeRemaining < 300 ? 'var(--danger-border)' : timeRemaining < 900 ? 'var(--warning-border)' : 'var(--primary-border)'}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: timeRemaining < 300 ? 'var(--danger)' : timeRemaining < 900 ? 'var(--warning)' : 'var(--success)' }}>
              ⏱️ Time Remaining
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, fontFamily: 'monospace', color: timeRemaining < 300 ? 'var(--danger)' : timeRemaining < 900 ? 'var(--warning)' : 'var(--success)' }}>
              {formatTime(timeRemaining)}
            </div>
          </div>
          {timeExpired && <div style={{ marginTop: 8, fontSize: 14, color: 'var(--danger)', fontWeight: 600 }}>Time expired - Auto-submitting...</div>}
        </div>
      )}

      <div style={{ marginTop: 20 }}>
        {questions.map((q: any, idx: number) => (
          <div key={q.id} style={{ marginBottom: 20, padding: 16, border: '1px solid #eee', borderRadius: 8 }}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>{idx + 1}. {q.question_text}</div>

            { (q.question_type === 'multiple_choice' || q.question_type === 'multiple-choice') && (
              <div>
                {(q.answer_options || []).map((opt: any, i: number) => (
                  <label key={i} style={{ display: 'block', marginBottom: 8 }}>
                    <input
                      type="radio"
                      name={`q_${q.id}`}
                      checked={(answers[q.id]?.selected_index ?? -1) === i}
                      onChange={() => setAnswer(q.id, { selected_index: i })}
                    />{' '}
                    {typeof opt === 'string' ? opt : JSON.stringify(opt)}
                  </label>
                ))}
              </div>
            )}

            { (q.question_type === 'true_false' || q.question_type === 'true-false') && (
              <div>
                <label style={{ marginRight: 12 }}>
                  <input type="radio" name={`q_${q.id}`} checked={answers[q.id]?.selected === true} onChange={() => setAnswer(q.id, { selected: true })} /> True
                </label>
                <label>
                  <input type="radio" name={`q_${q.id}`} checked={answers[q.id]?.selected === false} onChange={() => setAnswer(q.id, { selected: false })} /> False
                </label>
              </div>
            )}

            { (q.question_type === 'open_ended' || q.question_type === 'open-ended') && (
              <div>
                <textarea rows={4} style={{ width: '100%' }} value={answers[q.id]?.text || ''} onChange={(e) => setAnswer(q.id, { text: e.target.value })} />
              </div>
            )}

          </div>
        ))}
      </div>

      <div style={{ marginTop: 20 }}>
        <button onClick={handleSubmit} disabled={submitting} style={{ padding: '10px 18px', fontSize: 16 }}>{submitting ? 'Submitting...' : 'Submit Answers'}</button>
      </div>
    </div>
  )
}
