import React, { useState, useEffect, useCallback } from 'react'
import { useNotification } from '../contexts/NotificationContext'
import {
  TemplateQuestion,
  RatingQuestion,
  MultipleChoiceQuestion,
  AnnotationQuestion,
  TextQuestion,
  TaskType,
  EvaluationMethod,
  TASK_TYPE_CONFIGS,
  getTaskTypeConfig,
  generateQuestionId,
  questionsToRatingCriteria,
  ratingCriteriaToQuestions,
  deriveEvaluationMethod,
  LabTemplate
} from '../types/templateLab'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

// Extended template type that can have either questions or rating_criteria
interface TemplateInput extends Partial<LabTemplate> {
  rating_criteria?: any[] // API response format
}

interface Props {
  existingTemplate?: TemplateInput | null
  mode?: 'create' | 'edit'
  onSaved?: (template: any) => void
  onCancel?: () => void
}

export default function TemplateLabBuilder({
  existingTemplate = null,
  mode = 'create',
  onSaved,
  onCancel
}: Props) {
  const { addNotification } = useNotification()

  // Template basic fields
  const [templateName, setTemplateName] = useState('')
  const [templateDescription, setTemplateDescription] = useState('')
  const [instructions, setInstructions] = useState('')

  // Task configuration
  const [taskType, setTaskType] = useState<TaskType>('side_by_side')
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number | ''>('')
  const [isRequired, setIsRequired] = useState(true)
  const [randomizeArtifacts, setRandomizeArtifacts] = useState(false)
  const [allowSkip, setAllowSkip] = useState(false)
  const [isPublic, setIsPublic] = useState(false)

  // Questions (rich schema)
  const [questions, setQuestions] = useState<TemplateQuestion[]>([])
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)

  // Preview mode
  const [showPreview, setShowPreview] = useState(true)

  // Saving state
  const [saving, setSaving] = useState(false)

  // Load existing template if editing
  useEffect(() => {
    if (existingTemplate && mode === 'edit') {
      setTemplateName(existingTemplate.name || '')
      setTemplateDescription(existingTemplate.description || '')
      setInstructions(existingTemplate.instructions_template || '')
      setTaskType(existingTemplate.task_type as TaskType || 'side_by_side')
      setTimeLimitMinutes(existingTemplate.time_limit_minutes || '')
      setIsRequired(existingTemplate.is_required ?? true)
      setRandomizeArtifacts(existingTemplate.randomize_artifacts ?? false)
      setAllowSkip(existingTemplate.allow_skip ?? false)
      setIsPublic(existingTemplate.is_public ?? false)
      
      // Convert rating_criteria or questions to questions array
      // Support both API format (rating_criteria) and converted format (questions)
      const loadedQuestions = existingTemplate.questions?.length 
        ? existingTemplate.questions 
        : ratingCriteriaToQuestions(existingTemplate.rating_criteria || [])
      setQuestions(loadedQuestions)
    }
  }, [existingTemplate, mode])

  const currentTaskConfig = getTaskTypeConfig(taskType)

  // Add a new question
  const addQuestion = (type: TemplateQuestion['type']) => {
    const baseQuestion = {
      id: generateQuestionId(),
      prompt: '',
      is_required: true,
      weight: 1,
      display_order: questions.length
    }

    let newQuestion: TemplateQuestion

    switch (type) {
      case 'rating':
        newQuestion = { ...baseQuestion, type: 'rating', scale_min: 1, scale_max: 5 }
        break
      case 'multiple_choice':
        newQuestion = { ...baseQuestion, type: 'multiple_choice', options: ['Option 1', 'Option 2'], allow_multiple: false }
        break
      case 'annotation':
        newQuestion = { ...baseQuestion, type: 'annotation', annotation_hint: 'Highlight important sections' }
        break
      case 'text':
        newQuestion = { ...baseQuestion, type: 'text', placeholder: 'Enter your response...' }
        break
      default:
        return
    }

    setQuestions([...questions, newQuestion])
    setEditingQuestionId(newQuestion.id)
  }

  // Update a question
  const updateQuestion = (id: string, updates: Partial<TemplateQuestion>) => {
    setQuestions(questions.map(q => q.id === id ? { ...q, ...updates } as TemplateQuestion : q))
  }

  // Delete a question
  const deleteQuestion = (id: string) => {
    setQuestions(questions.filter(q => q.id !== id))
    if (editingQuestionId === id) setEditingQuestionId(null)
  }

  // Move question up/down
  const moveQuestion = (id: string, direction: 'up' | 'down') => {
    const index = questions.findIndex(q => q.id === id)
    if (index === -1) return
    
    const newIndex = direction === 'up' ? index - 1 : index + 1
    if (newIndex < 0 || newIndex >= questions.length) return

    const newQuestions = [...questions]
    const [removed] = newQuestions.splice(index, 1)
    newQuestions.splice(newIndex, 0, removed)
    
    // Update display_order
    newQuestions.forEach((q, i) => q.display_order = i)
    setQuestions(newQuestions)
  }

  // Duplicate a question
  const duplicateQuestion = (id: string) => {
    const original = questions.find(q => q.id === id)
    if (!original) return

    const duplicate = {
      ...original,
      id: generateQuestionId(),
      prompt: `${original.prompt} (copy)`,
      display_order: questions.length
    }

    setQuestions([...questions, duplicate])
  }

  // Save template
  const handleSaveTemplate = async () => {
    if (!templateName.trim()) {
      addNotification('Template name is required', 'error')
      return
    }

    if (!instructions.trim()) {
      addNotification('Instructions are required', 'error')
      return
    }

    // Derive evaluation method from questions
    const evaluationMethod = deriveEvaluationMethod(questions)

    const templateData = {
      name: templateName,
      description: templateDescription,
      task_type: taskType,
      evaluation_method: evaluationMethod,
      instructions_template: instructions,
      time_limit_minutes: timeLimitMinutes || null,
      is_required: isRequired,
      randomize_artifacts: randomizeArtifacts,
      allow_skip: allowSkip,
      rating_criteria: questionsToRatingCriteria(questions),
      is_public: isPublic
    }

    setSaving(true)

    try {
      const url = mode === 'edit' && existingTemplate?.id
        ? `${API}/api/task-templates/${existingTemplate.id}/`
        : `${API}/api/task-templates/`

      const method = mode === 'edit' && existingTemplate?.id ? 'PATCH' : 'POST'

      const response = await fetch(url, {
        method,
        headers: {
          'X-User-Id': getAuthToken(),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(templateData)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.detail || 'Failed to save template')
      }

      const savedTemplate = await response.json()

      addNotification(
        mode === 'edit' ? 'Template updated successfully' : 'Template created successfully',
        'success'
      )

      if (onSaved) onSaved(savedTemplate)

    } catch (error: any) {
      addNotification(error.message || 'Failed to save template', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Render question editor
  const renderQuestionEditor = (question: TemplateQuestion) => {
    const isEditing = editingQuestionId === question.id

    return (
      <div
        key={question.id}
        style={{
          background: isEditing ? '#f0f9ff' : 'var(--panel-bg)',
          border: isEditing ? '2px solid #3b82f6' : '1px solid var(--border)',
          borderRadius: '12px',
          marginBottom: '16px',
          overflow: 'hidden'
        }}
      >
        {/* Question Header */}
        <div
          style={{
            padding: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
            background: isEditing ? '#dbeafe' : 'transparent'
          }}
          onClick={() => setEditingQuestionId(isEditing ? null : question.id)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '20px' }}>
              {question.type === 'rating' && '⭐'}
              {question.type === 'multiple_choice' && '🔘'}
              {question.type === 'annotation' && '✏️'}
              {question.type === 'text' && '📝'}
            </span>
            <div>
              <div style={{ fontWeight: '600', color: 'var(--text)' }}>
                {question.prompt || `New ${question.type.replace('_', ' ')} question`}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                {question.type.replace('_', ' ')} • {question.is_required ? 'Required' : 'Optional'} • Weight: {question.weight}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={(e) => { e.stopPropagation(); moveQuestion(question.id, 'up') }}
              disabled={questions.indexOf(question) === 0}
              style={{
                padding: '6px 10px',
                background: 'transparent',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                cursor: 'pointer',
                opacity: questions.indexOf(question) === 0 ? 0.4 : 1
              }}
            >
              ↑
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); moveQuestion(question.id, 'down') }}
              disabled={questions.indexOf(question) === questions.length - 1}
              style={{
                padding: '6px 10px',
                background: 'transparent',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                cursor: 'pointer',
                opacity: questions.indexOf(question) === questions.length - 1 ? 0.4 : 1
              }}
            >
              ↓
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); duplicateQuestion(question.id) }}
              style={{
                padding: '6px 10px',
                background: 'transparent',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              📋
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); deleteQuestion(question.id) }}
              style={{
                padding: '6px 10px',
                background: '#fee2e2',
                color: '#dc2626',
                border: '1px solid #fecaca',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              🗑️
            </button>
          </div>
        </div>

        {/* Question Editor Body */}
        {isEditing && (
          <div style={{ padding: '16px', borderTop: '1px solid var(--border)' }}>
            {/* Common Fields */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                Question Prompt *
              </label>
              <textarea
                value={question.prompt}
                onChange={(e) => updateQuestion(question.id, { prompt: e.target.value })}
                placeholder="e.g., Rate the readability of {artifact1} compared to {artifact2}"
                rows={2}
                style={{
                  width: '100%',
                  padding: '10px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px',
                  resize: 'vertical'
                }}
              />
              <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>
                💡 Use placeholders: {currentTaskConfig?.placeholderHint}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  Weight
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={question.weight}
                  onChange={(e) => updateQuestion(question.id, { weight: parseFloat(e.target.value) || 1 })}
                  style={{
                    width: '100%',
                    padding: '8px',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '24px' }}>
                  <input
                    type="checkbox"
                    checked={question.is_required}
                    onChange={(e) => updateQuestion(question.id, { is_required: e.target.checked })}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '13px' }}>Required</span>
                </label>
              </div>
            </div>

            {/* Type-Specific Fields */}
            {question.type === 'rating' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                    Scale Min
                  </label>
                  <input
                    type="number"
                    value={(question as RatingQuestion).scale_min}
                    onChange={(e) => updateQuestion(question.id, { scale_min: parseInt(e.target.value) || 1 })}
                    style={{
                      width: '100%',
                      padding: '8px',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      fontSize: '14px'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                    Scale Max
                  </label>
                  <input
                    type="number"
                    value={(question as RatingQuestion).scale_max}
                    onChange={(e) => updateQuestion(question.id, { scale_max: parseInt(e.target.value) || 5 })}
                    style={{
                      width: '100%',
                      padding: '8px',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      fontSize: '14px'
                    }}
                  />
                </div>
              </div>
            )}

            {question.type === 'multiple_choice' && (
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  Options
                </label>
                {(question as MultipleChoiceQuestion).options.map((option, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                    <input
                      type="text"
                      value={option}
                      onChange={(e) => {
                        const newOptions = [...(question as MultipleChoiceQuestion).options]
                        newOptions[idx] = e.target.value
                        updateQuestion(question.id, { options: newOptions })
                      }}
                      placeholder={`Option ${idx + 1}`}
                      style={{
                        flex: 1,
                        padding: '8px',
                        border: '1px solid #d1d5db',
                        borderRadius: '6px',
                        fontSize: '14px'
                      }}
                    />
                    <button
                      onClick={() => {
                        const newOptions = (question as MultipleChoiceQuestion).options.filter((_, i) => i !== idx)
                        updateQuestion(question.id, { options: newOptions })
                      }}
                      disabled={(question as MultipleChoiceQuestion).options.length <= 2}
                      style={{
                        padding: '8px 12px',
                        background: '#fee2e2',
                        color: '#dc2626',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        opacity: (question as MultipleChoiceQuestion).options.length <= 2 ? 0.4 : 1
                      }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => {
                    const newOptions = [...(question as MultipleChoiceQuestion).options, `Option ${(question as MultipleChoiceQuestion).options.length + 1}`]
                    updateQuestion(question.id, { options: newOptions })
                  }}
                  style={{
                    padding: '8px 16px',
                    background: '#f3f4f6',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '13px'
                  }}
                >
                  + Add Option
                </button>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
                  <input
                    type="checkbox"
                    checked={(question as MultipleChoiceQuestion).allow_multiple}
                    onChange={(e) => updateQuestion(question.id, { allow_multiple: e.target.checked })}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '13px' }}>Allow multiple selections</span>
                </label>
              </div>
            )}

            {question.type === 'annotation' && (
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  Annotation Hint
                </label>
                <input
                  type="text"
                  value={(question as AnnotationQuestion).annotation_hint || ''}
                  onChange={(e) => updateQuestion(question.id, { annotation_hint: e.target.value })}
                  placeholder="e.g., Highlight problematic code sections"
                  style={{
                    width: '100%',
                    padding: '8px',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    fontSize: '14px'
                  }}
                />
              </div>
            )}

            {question.type === 'text' && (
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  Placeholder Text
                </label>
                <input
                  type="text"
                  value={(question as TextQuestion).placeholder || ''}
                  onChange={(e) => updateQuestion(question.id, { placeholder: e.target.value })}
                  placeholder="e.g., Describe your reasoning..."
                  style={{
                    width: '100%',
                    padding: '8px',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    fontSize: '14px'
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  // Render participant preview
  const renderPreview = () => {
    const placeholderArtifacts: { [key: string]: string } = {}
    const config = currentTaskConfig
    if (config) {
      config.csvColumns.forEach((col, i) => {
        placeholderArtifacts[`artifact${i + 1}`] = `sample_file_${i + 1}.java`
      })
    }

    const substitutePreviewPlaceholders = (text: string) => {
      let result = text
      Object.entries(placeholderArtifacts).forEach(([key, value]) => {
        result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), `<strong>${value}</strong>`)
        result = result.replace(new RegExp(`\\{${key.replace('artifact', 'artifact_')}\\}`, 'g'), `<strong>${value}</strong>`)
      })
      return result
    }

    return (
      <div style={{
        background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
        borderRadius: '12px',
        border: '1px solid var(--border)',
        overflow: 'hidden'
      }}>
        {/* Preview Header */}
        <div style={{
          padding: '16px 20px',
          background: '#1e293b',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <span style={{ fontSize: '20px' }}>👁️</span>
          <div>
            <div style={{ fontWeight: '600', fontSize: '15px' }}>Participant Preview</div>
            <div style={{ fontSize: '12px', opacity: 0.8 }}>How participants will see this task</div>
          </div>
        </div>

        {/* Artifact Preview Area */}
        <div style={{ padding: '20px' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${config?.artifactCount.max || 2}, 1fr)`,
            gap: '12px',
            marginBottom: '20px'
          }}>
            {Array.from({ length: config?.artifactCount.max || 2 }).map((_, i) => (
              <div
                key={i}
                style={{
                  background: 'white',
                  border: '2px dashed #d1d5db',
                  borderRadius: '8px',
                  padding: '32px 16px',
                  textAlign: 'center'
                }}
              >
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>📄</div>
                <div style={{ fontWeight: '600', color: '#374151', fontSize: '14px' }}>
                  {`{artifact${i + 1}}`}
                </div>
                <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
                  Artifact preview area
                </div>
              </div>
            ))}
          </div>

          {/* Instructions */}
          {instructions && (
            <div style={{
              background: 'white',
              padding: '16px',
              borderRadius: '8px',
              border: '1px solid #e5e7eb',
              marginBottom: '20px'
            }}>
              <div style={{ fontWeight: '600', marginBottom: '8px', color: '#374151', fontSize: '14px' }}>
                📋 Instructions
              </div>
              <div
                style={{ color: '#4b5563', fontSize: '14px', lineHeight: '1.6' }}
                dangerouslySetInnerHTML={{ __html: substitutePreviewPlaceholders(instructions) }}
              />
            </div>
          )}

          {/* Questions Preview */}
          {questions.length > 0 && (
            <div>
              <div style={{ fontWeight: '600', marginBottom: '12px', color: '#374151', fontSize: '14px' }}>
                ❓ Questions ({questions.length})
              </div>

              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  style={{
                    background: 'white',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #e5e7eb',
                    marginBottom: '12px'
                  }}
                >
                  <div style={{ fontWeight: '500', marginBottom: '12px', color: '#1f2937' }}>
                    {idx + 1}. <span dangerouslySetInnerHTML={{ __html: substitutePreviewPlaceholders(q.prompt || 'Untitled question') }} />
                    {q.is_required && <span style={{ color: '#dc2626' }}> *</span>}
                  </div>

                  {/* Render question input based on type */}
                  {q.type === 'rating' && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {Array.from({ length: (q as RatingQuestion).scale_max - (q as RatingQuestion).scale_min + 1 }).map((_, i) => (
                        <button
                          key={i}
                          disabled
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '8px',
                            border: '2px solid #d1d5db',
                            background: '#f9fafb',
                            cursor: 'default',
                            fontWeight: '600',
                            color: '#6b7280'
                          }}
                        >
                          {(q as RatingQuestion).scale_min + i}
                        </button>
                      ))}
                    </div>
                  )}

                  {q.type === 'multiple_choice' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {(q as MultipleChoiceQuestion).options.map((opt, i) => (
                        <label key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input
                            type={(q as MultipleChoiceQuestion).allow_multiple ? 'checkbox' : 'radio'}
                            disabled
                            style={{ width: '16px', height: '16px' }}
                          />
                          <span style={{ color: '#4b5563' }}>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {q.type === 'annotation' && (
                    <div style={{
                      padding: '12px',
                      background: '#fef3c7',
                      borderRadius: '6px',
                      fontSize: '13px',
                      color: '#92400e'
                    }}>
                      ✏️ {(q as AnnotationQuestion).annotation_hint || 'Highlight relevant sections in the artifact above'}
                    </div>
                  )}

                  {q.type === 'text' && (
                    <textarea
                      disabled
                      placeholder={(q as TextQuestion).placeholder || 'Enter your response...'}
                      rows={3}
                      style={{
                        width: '100%',
                        padding: '10px',
                        border: '1px solid #d1d5db',
                        borderRadius: '6px',
                        background: '#f9fafb',
                        fontSize: '14px',
                        resize: 'none'
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {questions.length === 0 && (
            <div style={{
              textAlign: 'center',
              padding: '32px',
              color: '#9ca3af',
              background: 'white',
              borderRadius: '8px',
              border: '1px dashed #d1d5db'
            }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>❓</div>
              <div>No questions added yet</div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>
                Add questions using the builder on the left
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '24px'
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '24px', fontWeight: '700', color: 'var(--text)' }}>
            {mode === 'edit' ? '✏️ Edit Template' : '✨ Create New Template'}
          </h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '14px' }}>
            Build an evaluation template with rich question types
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={() => setShowPreview(!showPreview)}
            style={{
              padding: '10px 16px',
              background: showPreview ? '#dbeafe' : 'transparent',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '500',
              fontSize: '14px',
              color: showPreview ? '#1d4ed8' : 'var(--text)'
            }}
          >
            👁️ {showPreview ? 'Hide Preview' : 'Show Preview'}
          </button>

          {onCancel && (
            <button
              onClick={onCancel}
              disabled={saving}
              style={{
                padding: '10px 20px',
                background: 'transparent',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '14px',
                opacity: saving ? 0.5 : 1
              }}
            >
              Cancel
            </button>
          )}

          <button
            onClick={handleSaveTemplate}
            disabled={saving}
            style={{
              padding: '10px 24px',
              background: 'linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%)',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '14px',
              opacity: saving ? 0.7 : 1
            }}
          >
            {saving ? '💾 Saving...' : mode === 'edit' ? '💾 Update Template' : '💾 Save Template'}
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: showPreview ? '1fr 480px' : '1fr',
        gap: '24px'
      }}>
        {/* Left Panel: Builder */}
        <div>
          {/* Template Info Section */}
          <div style={{
            background: 'var(--panel-bg)',
            padding: '24px',
            borderRadius: '12px',
            border: '1px solid var(--border)',
            marginBottom: '20px'
          }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '600', color: 'var(--text)' }}>
              📋 Template Information
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  Template Name *
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g., Code Quality Comparison"
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  Task Type
                </label>
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value as TaskType)}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    fontSize: '14px',
                    background: 'white'
                  }}
                >
                  {TASK_TYPE_CONFIGS.map(config => (
                    <option key={config.value} value={config.value}>
                      {config.icon} {config.label} ({config.artifactCount.min === config.artifactCount.max 
                        ? `${config.artifactCount.min} artifact${config.artifactCount.min > 1 ? 's' : ''}` 
                        : `${config.artifactCount.min}-${config.artifactCount.max} artifacts`})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: '16px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                Description
              </label>
              <textarea
                value={templateDescription}
                onChange={(e) => setTemplateDescription(e.target.value)}
                placeholder="Brief description of what this template evaluates..."
                rows={2}
                style={{
                  width: '100%',
                  padding: '10px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px',
                  resize: 'vertical'
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '24px', marginTop: '16px', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                <span style={{ fontSize: '13px' }}>🌐 Public template</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isRequired}
                  onChange={(e) => setIsRequired(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                <span style={{ fontSize: '13px' }}>Required task</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={randomizeArtifacts}
                  onChange={(e) => setRandomizeArtifacts(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                <span style={{ fontSize: '13px' }}>🔀 Randomize artifacts</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={allowSkip}
                  onChange={(e) => setAllowSkip(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                <span style={{ fontSize: '13px' }}>⏭️ Allow skip</span>
              </label>
            </div>

            <div style={{ marginTop: '16px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                Time Limit (minutes)
              </label>
              <input
                type="number"
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(e.target.value ? parseInt(e.target.value) : '')}
                placeholder="Optional"
                style={{
                  width: '120px',
                  padding: '8px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px'
                }}
              />
            </div>
          </div>

          {/* Instructions Section */}
          <div style={{
            background: 'var(--panel-bg)',
            padding: '24px',
            borderRadius: '12px',
            border: '1px solid var(--border)',
            marginBottom: '20px'
          }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '600', color: 'var(--text)' }}>
              📝 Instructions *
            </h3>

            <div style={{
              padding: '12px',
              background: '#fef3c7',
              borderRadius: '8px',
              marginBottom: '12px',
              fontSize: '13px',
              color: '#92400e'
            }}>
              💡 <strong>Placeholder Variables:</strong> Use {currentTaskConfig?.placeholderHint} in your instructions.
              They will be replaced with actual artifact filenames when tasks are created.
            </div>

            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={`e.g., Compare ${currentTaskConfig?.placeholderHint} and evaluate their code quality...`}
              rows={4}
              style={{
                width: '100%',
                padding: '12px',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                fontSize: '14px',
                resize: 'vertical'
              }}
            />
          </div>

          {/* Questions Builder Section */}
          <div style={{
            background: 'var(--panel-bg)',
            padding: '24px',
            borderRadius: '12px',
            border: '1px solid var(--border)'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '20px'
            }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--text)' }}>
                ❓ Questions ({questions.length})
              </h3>
            </div>

            {/* Add Question Buttons */}
            <div style={{
              display: 'flex',
              gap: '8px',
              marginBottom: '20px',
              flexWrap: 'wrap'
            }}>
              {[
                { type: 'rating' as const, icon: '⭐', label: 'Rating Scale' },
                { type: 'multiple_choice' as const, icon: '🔘', label: 'Multiple Choice' },
                { type: 'annotation' as const, icon: '✏️', label: 'Annotation' },
                { type: 'text' as const, icon: '📝', label: 'Free Text' }
              ].map(({ type, icon, label }) => (
                <button
                  key={type}
                  onClick={() => addQuestion(type)}
                  style={{
                    padding: '10px 16px',
                    background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                    border: '1px solid #7dd3fc',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: '500',
                    color: '#0369a1',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {icon} + {label}
                </button>
              ))}
            </div>

            {/* Questions List */}
            {questions.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '40px',
                color: '#9ca3af',
                background: '#f9fafb',
                borderRadius: '8px',
                border: '2px dashed #e5e7eb'
              }}>
                <div style={{ fontSize: '48px', marginBottom: '12px' }}>❓</div>
                <div style={{ fontWeight: '500', marginBottom: '8px' }}>No questions yet</div>
                <div style={{ fontSize: '13px' }}>
                  Click the buttons above to add different question types
                </div>
              </div>
            ) : (
              <div>
                {questions.map(renderQuestionEditor)}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Preview */}
        {showPreview && (
          <div style={{ position: 'sticky', top: '80px', alignSelf: 'start' }}>
            {renderPreview()}
          </div>
        )}
      </div>
    </div>
  )
}
