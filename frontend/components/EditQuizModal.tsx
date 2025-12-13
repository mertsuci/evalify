import React, { useState } from 'react'

interface EditQuizModalProps {
  quiz: {
    id: number
    title: string
    description?: string
    passing_threshold?: number
    time_limit_minutes?: number
  } | null
  onClose: () => void
  onSave: (updated: any) => Promise<void>
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

const EditQuizModal: React.FC<EditQuizModalProps> = ({ quiz, onClose, onSave }) => {
  console.log('EditQuizModal render - quiz:', quiz)
  const [title, setTitle] = useState(quiz?.title || '')
  const [description, setDescription] = useState(quiz?.description || '')
  const [passingThreshold, setPassingThreshold] = useState(quiz?.passing_threshold || 70)
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(quiz?.time_limit_minutes || 30)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async () => {
    console.log('handleSave called with:', { title, description, passingThreshold, timeLimitMinutes })
    setError('')
    setIsSaving(true)

    try {
      if (!quiz) {
        setError('Quiz data missing')
        return
      }

      if (!title.trim()) {
        setError('Title is required')
        return
      }

      if (passingThreshold < 0 || passingThreshold > 100) {
        setError('Passing grade must be between 0 and 100')
        return
      }

      if (timeLimitMinutes < 1 || timeLimitMinutes > 300) {
        setError('Time limit must be between 1 and 300 minutes')
        return
      }

      const token = getAuthToken()
      const response = await fetch(`${API}/api/quizzes/${quiz.id}/`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          passing_threshold: passingThreshold,
          time_limit_minutes: timeLimitMinutes,
        }),
      })

      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.detail || 'Failed to update quiz')
      }

      const updated = await response.json()
      await onSave(updated)
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to update quiz')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000
    }}>
      <div style={{
        background: 'var(--panel-bg)',
        borderRadius: 12,
        padding: 24,
        maxWidth: 500,
        width: '90%',
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Edit Quiz</h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: 20,
              cursor: 'pointer',
              color: 'var(--muted)'
            }}
          >
            ✕
          </button>
        </div>

        {error && (
          <div style={{
            background: 'var(--danger-bg)',
            color: 'var(--danger-text)',
            padding: 12,
            borderRadius: 6,
            marginBottom: 16,
            fontSize: 14
          }}>
            {error}
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              border: '1px solid var(--border)',
              borderRadius: 6,
              fontSize: 14,
              fontFamily: 'inherit',
              boxSizing: 'border-box'
            }}
            placeholder="Enter quiz title"
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              border: '1px solid var(--border)',
              borderRadius: 6,
              fontSize: 14,
              fontFamily: 'inherit',
              boxSizing: 'border-box',
              minHeight: 80,
              resize: 'vertical'
            }}
            placeholder="Enter quiz description"
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
            Passing Grade (%) *
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <input
              type="range"
              min="0"
              max="100"
              value={passingThreshold}
              onChange={(e) => setPassingThreshold(Number(e.target.value))}
              style={{ flex: 1 }}
            />
            <span style={{ fontWeight: 600, minWidth: 40 }}>{passingThreshold}%</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
            Score needed to pass the quiz
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
            Time Limit (minutes) *
          </label>
          <input
            type="number"
            min="1"
            max="300"
            value={timeLimitMinutes}
            onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
            style={{
              width: '100%',
              padding: '10px 12px',
              border: '1px solid var(--border)',
              borderRadius: 6,
              fontSize: 14,
              fontFamily: 'inherit',
              boxSizing: 'border-box'
            }}
            placeholder="Enter time limit in minutes"
          />
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
            1-300 minutes allowed
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={isSaving}
            style={{
              padding: '10px 16px',
              border: '1px solid var(--border)',
              background: 'var(--panel-bg)',
              borderRadius: 6,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14,
              opacity: isSaving ? 0.6 : 1
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            style={{
              padding: '10px 16px',
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14,
              opacity: isSaving ? 0.6 : 1
            }}
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default EditQuizModal
