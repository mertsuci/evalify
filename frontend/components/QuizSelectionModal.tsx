import React, { useState } from 'react'

interface Quiz {
  id: number
  title: string
  description?: string
  question_count?: number
  passing_threshold?: number
  time_limit_minutes?: number
}

interface QuizSelectionModalProps {
  isOpen: boolean
  quizzes: Quiz[]
  onSelect: (quiz: Quiz) => void
  onClose: () => void
  studyId: number
}

const QuizSelectionModal: React.FC<QuizSelectionModalProps> = ({
  isOpen,
  quizzes,
  onSelect,
  onClose,
  studyId
}) => {
  const [selectedQuizId, setSelectedQuizId] = useState<number | null>(null)

  if (!isOpen) return null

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
        maxWidth: 600,
        width: '90%',
        maxHeight: '80vh',
        overflowY: 'auto',
        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
      }}>
        <h2 style={{ margin: '0 0 16px 0', fontSize: 20, fontWeight: 700 }}>
          Bu study'ye eklenmiş quizler
        </h2>
        <p style={{ margin: '0 0 24px 0', fontSize: 14, color: 'var(--muted)' }}>
          Görüntülemek istediğiniz quizi seçin
        </p>

        {quizzes.length === 0 ? (
          <div style={{
            padding: 16,
            background: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            borderRadius: 8,
            color: 'var(--danger-text)',
            fontSize: 14,
            textAlign: 'center'
          }}>
            Bu study'ye henüz quiz eklenmemiştir
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
            {quizzes.map((quiz) => (
              <div
                key={quiz.id}
                onClick={() => setSelectedQuizId(quiz.id)}
                style={{
                  padding: 16,
                  border: selectedQuizId === quiz.id ? '2px solid var(--primary)' : '1px solid var(--border)',
                  borderRadius: 8,
                  cursor: 'pointer',
                  background: selectedQuizId === quiz.id ? 'rgba(59, 130, 246, 0.05)' : 'var(--bg)',
                  transition: 'all 0.2s'
                }}
              >
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8
                }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                      {quiz.title}
                    </h3>
                    {quiz.description && (
                      <p style={{
                        margin: '8px 0 0 0',
                        fontSize: 13,
                        color: 'var(--muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 500
                      }}>
                        {quiz.description}
                      </p>
                    )}
                  </div>
                  <div style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    border: '2px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: selectedQuizId === quiz.id ? 'var(--primary)' : 'transparent',
                    flexShrink: 0,
                    marginLeft: 12
                  }}>
                    {selectedQuizId === quiz.id && (
                      <span style={{ color: 'white', fontSize: 12, fontWeight: 700 }}>✓</span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--muted)' }}>
                  {quiz.question_count !== undefined && (
                    <span>📝 {quiz.question_count} question{quiz.question_count !== 1 ? 's' : ''}</span>
                  )}
                  {quiz.passing_threshold !== undefined && (
                    <span>✅ {quiz.passing_threshold}% pass</span>
                  )}
                  {quiz.time_limit_minutes !== undefined && quiz.time_limit_minutes > 0 && (
                    <span>⏱️ {quiz.time_limit_minutes}m</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{
          display: 'flex',
          gap: 12,
          justifyContent: 'flex-end'
        }}>
          <button
            onClick={onClose}
            style={{
              padding: '10px 20px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14
            }}
          >
            İptal
          </button>
          <button
            onClick={() => {
              const selected = quizzes.find(q => q.id === selectedQuizId)
              if (selected) {
                // Save to localStorage for persistence
                try {
                  localStorage.setItem(`study_${studyId}_selected_quiz`, JSON.stringify(selected))
                } catch (e) {}
                onSelect(selected)
              }
            }}
            disabled={!selectedQuizId}
            style={{
              padding: '10px 20px',
              borderRadius: 6,
              border: 'none',
              background: selectedQuizId ? 'var(--primary)' : 'var(--disabled-bg)',
              color: 'white',
              cursor: selectedQuizId ? 'pointer' : 'not-allowed',
              fontWeight: 600,
              fontSize: 14
            }}
          >
            Seç
          </button>
        </div>
      </div>
    </div>
  )
}

export default QuizSelectionModal
