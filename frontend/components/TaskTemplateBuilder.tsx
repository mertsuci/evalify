import React, { useState, useEffect } from 'react'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

type RatingCriterion = {
  id?: number
  criterion_name: string
  description: string
  scale_type: string
  scale_min: number
  scale_max: number
  weight: number
  is_required: boolean
  display_order: number
}

type TaskTemplate = {
  id?: number
  name: string
  description: string
  task_type: string
  evaluation_method: string
  instructions_template: string
  time_limit_minutes?: number
  is_required: boolean
  randomize_artifacts: boolean
  allow_skip: boolean
  rating_criteria: RatingCriterion[]
  is_public: boolean
}

type TaskTypeInfo = {
  value: string
  label: string
  icon: string
  description: string
  requiredArtifacts: string
  color: string
  example: string
}

type Props = {
  onSaved?: (template: TaskTemplate) => void
  onCancel?: () => void
  existingTemplate?: TaskTemplate | null
  mode?: 'create' | 'edit'
}

export default function TaskTemplateBuilder({
  onSaved,
  onCancel,
  existingTemplate = null,
  mode = 'create'
}: Props) {
  const { addNotification } = useNotification()

  // Template basic fields
  const [templateName, setTemplateName] = useState('')
  const [templateDescription, setTemplateDescription] = useState('')
  const [instructions, setInstructions] = useState('')

  // Task configuration
  const [taskType, setTaskType] = useState<string>('side_by_side')
  const [evaluationMethod, setEvaluationMethod] = useState<string>('rating')
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number | ''>('')
  const [isRequired, setIsRequired] = useState(true)
  const [randomizeArtifacts, setRandomizeArtifacts] = useState(false)
  const [allowSkip, setAllowSkip] = useState(false)
  const [isPublic, setIsPublic] = useState(false)

  // Rating criteria
  const [criteria, setCriteria] = useState<RatingCriterion[]>([])
  const [showCriteriaForm, setShowCriteriaForm] = useState(false)
  const [editingCriterionIndex, setEditingCriterionIndex] = useState<number | null>(null)

  // Criterion form fields
  const [criterionName, setCriterionName] = useState('')
  const [criterionDescription, setCriterionDescription] = useState('')
  const [scaleType, setScaleType] = useState('numeric')
  const [scaleMin, setScaleMin] = useState(1)
  const [scaleMax, setScaleMax] = useState(5)
  const [weight, setWeight] = useState(1.0)
  const [criterionRequired, setCriterionRequired] = useState(true)

  const [saving, setSaving] = useState(false)

  // Load existing template if in edit mode
  useEffect(() => {
    if (existingTemplate && mode === 'edit') {
      setTemplateName(existingTemplate.name || '')
      setTemplateDescription(existingTemplate.description || '')
      setInstructions(existingTemplate.instructions_template || '')
      setTaskType(existingTemplate.task_type || 'side_by_side')
      setEvaluationMethod(existingTemplate.evaluation_method || 'rating')
      setTimeLimitMinutes(existingTemplate.time_limit_minutes || '')
      setIsRequired(existingTemplate.is_required ?? true)
      setRandomizeArtifacts(existingTemplate.randomize_artifacts ?? false)
      setAllowSkip(existingTemplate.allow_skip ?? false)
      setIsPublic(existingTemplate.is_public ?? false)
      setCriteria(existingTemplate.rating_criteria || [])
    }
  }, [existingTemplate, mode])

  // Task type information
  const taskTypesInfo: TaskTypeInfo[] = [
    {
      value: 'side_by_side',
      label: 'Two-Way Comparison',
      icon: '🔀',
      description: 'Compare 2 artifacts side-by-side',
      requiredArtifacts: 'Exactly 2',
      color: 'var(--primary)',
      example: 'Compare {artifact1} with {artifact2} for readability'
    },
    {
      value: 'three_way',
      label: 'Three-Way Comparison',
      icon: '🔱',
      description: 'Compare 3 artifacts simultaneously',
      requiredArtifacts: 'Exactly 3',
      color: 'var(--primary)',
      example: 'Rank {artifact1}, {artifact2}, and {artifact3} by quality'
    },
    {
      value: 'four_way',
      label: 'Four-Way Comparison',
      icon: '🔲',
      description: 'Compare 4 artifacts simultaneously',
      requiredArtifacts: 'Exactly 4',
      color: 'var(--purple)',
      example: 'Compare {artifact1}, {artifact2}, {artifact3}, and {artifact4}'
    },
    {
      value: 'single_artifact',
      label: 'Single Evaluation',
      icon: '📄',
      description: 'Evaluate one artifact independently',
      requiredArtifacts: 'Exactly 1',
      color: 'var(--primary)',
      example: 'Rate the quality of {artifact1}'
    },
    {
      value: 'sequential',
      label: 'Sequential Review',
      icon: '➡️',
      description: 'Review artifacts one after another',
      requiredArtifacts: '1 or more',
      color: 'var(--warning)',
      example: 'Review these artifacts in sequence'
    },
    {
      value: 'comparative',
      label: 'Comparative Analysis',
      icon: '📊',
      description: 'Deep comparison of multiple artifacts',
      requiredArtifacts: '2 or more',
      color: 'var(--pink)',
      example: 'Compare and analyze these implementations'
    }
  ]

  const evaluationMethods = [
    { value: 'rating', label: '⭐ Rating Scale', description: 'Rate on a numeric scale' },
    { value: 'ranking', label: '🏆 Ranking', description: 'Rank artifacts by preference' },
    { value: 'multiple_choice', label: '🔘 Multiple Choice', description: 'Select best artifact' },
    // { value: 'annotation', label: '✏️ Annotation', description: 'Annotate and comment' },
    { value: 'questionnaire', label: '📋 Questionnaire', description: 'Answer specific questions' },
    { value: 'mixed', label: '🔀 Mixed Methods', description: 'Combination of methods' }
  ]

  const scaleTypes = [
    { value: 'numeric', label: 'Numeric (1-5, 1-10, etc.)' },
    { value: 'likert', label: 'Likert Scale' },
    { value: 'binary', label: 'Binary (Yes/No)' }
  ]

  const currentTaskTypeInfo = taskTypesInfo.find(t => t.value === taskType) || taskTypesInfo[0]

  // Add or update criterion
  const handleSaveCriterion = () => {
    if (!criterionName.trim()) {
      addNotification('Criterion name is required', 'error')
      return
    }

    const newCriterion: RatingCriterion = {
      criterion_name: criterionName,
      description: criterionDescription,
      scale_type: scaleType,
      scale_min: scaleMin,
      scale_max: scaleMax,
      weight: weight,
      is_required: criterionRequired,
      display_order: editingCriterionIndex !== null ? editingCriterionIndex : criteria.length
    }

    if (editingCriterionIndex !== null) {
      const updated = [...criteria]
      updated[editingCriterionIndex] = newCriterion
      setCriteria(updated)
    } else {
      setCriteria([...criteria, newCriterion])
    }

    // Reset form
    setCriterionName('')
    setCriterionDescription('')
    setScaleType('numeric')
    setScaleMin(1)
    setScaleMax(5)
    setWeight(1.0)
    setCriterionRequired(true)
    setShowCriteriaForm(false)
    setEditingCriterionIndex(null)
  }

  const handleEditCriterion = (index: number) => {
    const criterion = criteria[index]
    setCriterionName(criterion.criterion_name)
    setCriterionDescription(criterion.description)
    setScaleType(criterion.scale_type)
    setScaleMin(criterion.scale_min)
    setScaleMax(criterion.scale_max)
    setWeight(criterion.weight)
    setCriterionRequired(criterion.is_required)
    setEditingCriterionIndex(index)
    setShowCriteriaForm(true)
  }

  const handleDeleteCriterion = (index: number) => {
    setCriteria(criteria.filter((_, i) => i !== index))
  }

  const handleCancelCriterion = () => {
    setCriterionName('')
    setCriterionDescription('')
    setScaleType('numeric')
    setScaleMin(1)
    setScaleMax(5)
    setWeight(1.0)
    setCriterionRequired(true)
    setShowCriteriaForm(false)
    setEditingCriterionIndex(null)
  }

  // Save template
  const handleSaveTemplate = async () => {
    // Validation
    if (!templateName.trim()) {
      addNotification('Template name is required', 'error')
      return
    }

    if (!instructions.trim()) {
      addNotification('Instructions are required', 'error')
      return
    }

    const templateData: any = {
      name: templateName,
      description: templateDescription,
      task_type: taskType,
      evaluation_method: evaluationMethod,
      instructions_template: instructions,
      time_limit_minutes: timeLimitMinutes || null,
      is_required: isRequired,
      randomize_artifacts: randomizeArtifacts,
      allow_skip: allowSkip,
      rating_criteria: criteria,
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

      if (onSaved) {
        onSaved(savedTemplate)
      }

      // Reset form if creating new
      if (mode === 'create') {
        setTemplateName('')
        setTemplateDescription('')
        setInstructions('')
        setTaskType('side_by_side')
        setEvaluationMethod('rating')
        setTimeLimitMinutes('')
        setIsRequired(true)
        setRandomizeArtifacts(false)
        setAllowSkip(false)
        setIsPublic(false)
        setCriteria([])
      }

    } catch (error: any) {
      addNotification(error.message || 'Failed to save template', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{
      maxWidth: '900px',
      margin: '0 auto',
      padding: '20px',
      backgroundColor: 'var(--panel-bg)',
      borderRadius: '8px'
    }}>
      <h2 style={{ marginBottom: '24px', color: 'var(--text)' }}>
        {mode === 'edit' ? '✏️ Edit Task Template' : '🎨 Create Task Template'}
      </h2>

      {/* Template Basic Info */}
      <div style={{
        backgroundColor: 'var(--panel-bg)',
        padding: '24px',
        borderRadius: '8px',
        marginBottom: '20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ marginBottom: '16px', color: 'var(--text)' }}>📋 Template Information</h3>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', color: 'var(--text)' }}>
            Template Name *
          </label>
          <input
            type="text"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="e.g., Code Readability Comparison"
            style={{
              width: '100%',
              padding: '10px',
              border: '1px solid var(--disabled-bg)',
              borderRadius: '6px',
              fontSize: '14px'
            }}
          />
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', color: 'var(--text)' }}>
            Description
          </label>
          <textarea
            value={templateDescription}
            onChange={(e) => setTemplateDescription(e.target.value)}
            placeholder="Brief description of what this template is used for..."
            rows={3}
            style={{
              width: '100%',
              padding: '10px',
              border: '1px solid var(--disabled-bg)',
              borderRadius: '6px',
              fontSize: '14px',
              resize: 'vertical'
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              style={{ width: '18px', height: '18px', cursor: 'pointer' }}
            />
            <span style={{ fontSize: '14px', color: 'var(--text)' }}>
              🌐 Make this template public (shareable with other researchers)
            </span>
          </label>
        </div>
      </div>

      {/* Step 1: Task Type Selection */}
      <div style={{
        backgroundColor: 'var(--panel-bg)',
        padding: '24px',
        borderRadius: '8px',
        marginBottom: '20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ marginBottom: '16px', color: 'var(--text)' }}>Step 1: Select Task Type</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          {taskTypesInfo.map((type) => (
            <div
              key={type.value}
              onClick={() => setTaskType(type.value)}
              style={{
                padding: '16px',
                border: taskType === type.value ? `3px solid ${type.color}` : '2px solid var(--border)',
                borderRadius: '8px',
                cursor: 'pointer',
                backgroundColor: taskType === type.value ? `${type.color}15` : 'var(--panel-bg)',
                transition: 'all 0.2s',
                textAlign: 'center'
              }}
            >
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>{type.icon}</div>
              <div style={{ fontWeight: '600', marginBottom: '4px', color: 'var(--text)' }}>{type.label}</div>
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }}>{type.description}</div>
              <div style={{
                fontSize: '11px',
                color: type.color,
                fontWeight: '600',
                backgroundColor: 'var(--panel-bg)',
                padding: '4px 8px',
                borderRadius: '4px',
                display: 'inline-block'
              }}>
                {type.requiredArtifacts} artifacts
              </div>
            </div>
          ))}
        </div>

        <div style={{
          marginTop: '16px',
          padding: '12px',
          backgroundColor: 'var(--panel-bg)',
          borderRadius: '6px',
          borderLeft: `4px solid ${currentTaskTypeInfo.color}`
        }}>
          <div style={{ fontSize: '13px', color: 'var(--primary-text)' }}>
            <strong>Selected:</strong> {currentTaskTypeInfo.label}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--primary)', marginTop: '4px' }}>
            💡 Example: {currentTaskTypeInfo.example}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--primary)', marginTop: '4px' }}>
            📎 CSV will need: {currentTaskTypeInfo.requiredArtifacts} artifact references per row
          </div>
        </div>
      </div>

      {/* Step 2: Instructions */}
      <div style={{
        backgroundColor: 'var(--panel-bg)',
        padding: '24px',
        borderRadius: '8px',
        marginBottom: '20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ marginBottom: '16px', color: 'var(--text)' }}>
          Step 2: Write Instructions/Question Template *
        </h3>

        <div style={{
          backgroundColor: 'var(--warning-bg)',
          padding: '12px',
          borderRadius: '6px',
          marginBottom: '12px',
          fontSize: '13px',
          color: 'var(--warning-text)'
        }}>
          💡 You can use placeholders like <code>{'{artifact1}'}</code>, <code>{'{artifact2}'}</code>, <code>{'{artifact3}'}</code>
          in your instructions. They will be replaced with actual artifact names from the CSV.
        </div>

        <textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder={currentTaskTypeInfo.example}
          rows={4}
          style={{
            width: '100%',
            padding: '12px',
            border: '2px solid var(--disabled-bg)',
            borderRadius: '6px',
            fontSize: '14px',
            resize: 'vertical',
            fontFamily: 'inherit'
          }}
        />
      </div>

      {/* Step 3: Evaluation Method */}
      <div style={{
        backgroundColor: 'var(--panel-bg)',
        padding: '24px',
        borderRadius: '8px',
        marginBottom: '20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ marginBottom: '16px', color: 'var(--text)' }}>Step 3: Evaluation Method</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          {evaluationMethods.map((method) => (
            <div
              key={method.value}
              onClick={() => setEvaluationMethod(method.value)}
              style={{
                padding: '14px',
                border: evaluationMethod === method.value ? '3px solid var(--primary)' : '2px solid var(--border)',
                borderRadius: '8px',
                cursor: 'pointer',
                backgroundColor: 'var(--panel-bg)',
                transition: 'all 0.2s'
              }}
            >
              <div style={{ fontWeight: '600', marginBottom: '4px', color: 'var(--text)' }}>{method.label}</div>
              <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{method.description}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Step 4: Rating Criteria (if rating method selected) */}
      {evaluationMethod === 'rating' && (
        <div style={{
          backgroundColor: 'var(--panel-bg)',
          padding: '24px',
          borderRadius: '8px',
          marginBottom: '20px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
        }}>
          <h3 style={{ marginBottom: '16px', color: 'var(--text)' }}>Step 4: Rating Criteria</h3>

          {criteria.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              {criteria.map((criterion, index) => (
                <div
                  key={index}
                  style={{
                    padding: '12px',
                    backgroundColor: 'var(--bg)',
                    borderRadius: '6px',
                    marginBottom: '8px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '600', color: 'var(--text)' }}>{criterion.criterion_name}</div>
                    <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                      {criterion.description}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                      Scale: {criterion.scale_min}-{criterion.scale_max} | Weight: {criterion.weight} |
                      {criterion.is_required ? ' Required' : ' Optional'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleEditCriterion(index)}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: 'var(--primary)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteCriterion(index)}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: 'var(--danger)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!showCriteriaForm ? (
            <button
              onClick={() => setShowCriteriaForm(true)}
              style={{
                padding: '10px 16px',
                backgroundColor: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '500'
              }}
            >
              + Add Criterion
            </button>
          ) : (
            <div style={{
              padding: '16px',
              backgroundColor: 'var(--bg)',
              borderRadius: '6px',
              border: '1px solid var(--border)'
            }}>
              <h4 style={{ marginBottom: '12px', color: 'var(--text)' }}>
                {editingCriterionIndex !== null ? 'Edit Criterion' : 'Add New Criterion'}
              </h4>

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500' }}>
                  Criterion Name *
                </label>
                <input
                  type="text"
                  value={criterionName}
                  onChange={(e) => setCriterionName(e.target.value)}
                  placeholder="e.g., Code Readability"
                  style={{
                    width: '100%',
                    padding: '8px',
                    border: '1px solid var(--disabled-bg)',
                    borderRadius: '4px',
                    fontSize: '13px'
                  }}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500' }}>
                  Description
                </label>
                <textarea
                  value={criterionDescription}
                  onChange={(e) => setCriterionDescription(e.target.value)}
                  placeholder="What should participants evaluate?"
                  rows={2}
                  style={{
                    width: '100%',
                    padding: '8px',
                    border: '1px solid var(--disabled-bg)',
                    borderRadius: '4px',
                    fontSize: '13px',
                    resize: 'vertical'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500' }}>
                    Scale Type
                  </label>
                  <select
                    value={scaleType}
                    onChange={(e) => setScaleType(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '4px',
                      fontSize: '13px'
                    }}
                  >
                    {scaleTypes.map(type => (
                      <option key={type.value} value={type.value}>{type.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500' }}>
                    Min Value
                  </label>
                  <input
                    type="number"
                    value={scaleMin}
                    onChange={(e) => setScaleMin(parseInt(e.target.value) || 1)}
                    style={{
                      width: '100%',
                      padding: '8px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '4px',
                      fontSize: '13px'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500' }}>
                    Max Value
                  </label>
                  <input
                    type="number"
                    value={scaleMax}
                    onChange={(e) => setScaleMax(parseInt(e.target.value) || 5)}
                    style={{
                      width: '100%',
                      padding: '8px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '4px',
                      fontSize: '13px'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500' }}>
                    Weight
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={weight}
                    onChange={(e) => setWeight(parseFloat(e.target.value) || 1.0)}
                    style={{
                      width: '100%',
                      padding: '8px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '4px',
                      fontSize: '13px'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '500' }}>
                    Options
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
                    <input
                      type="checkbox"
                      checked={criterionRequired}
                      onChange={(e) => setCriterionRequired(e.target.checked)}
                      style={{ width: '16px', height: '16px' }}
                    />
                    <span style={{ fontSize: '13px' }}>Required</span>
                  </label>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={handleSaveCriterion}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: 'var(--primary)',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: '500'
                  }}
                >
                  {editingCriterionIndex !== null ? 'Update' : 'Add'} Criterion
                </button>
                <button
                  onClick={handleCancelCriterion}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: 'var(--muted)',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: '500'
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step 5: Advanced Settings */}
      <div style={{
        backgroundColor: 'var(--panel-bg)',
        padding: '24px',
        borderRadius: '8px',
        marginBottom: '20px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ marginBottom: '16px', color: 'var(--text)' }}>Step 5: Advanced Settings</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', color: 'var(--text)' }}>
              Time Limit (minutes)
            </label>
            <input
              type="number"
              value={timeLimitMinutes}
              onChange={(e) => setTimeLimitMinutes(e.target.value ? parseInt(e.target.value) : '')}
              placeholder="Optional"
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid var(--disabled-bg)',
                borderRadius: '6px',
                fontSize: '14px'
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', justifyContent: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isRequired}
                onChange={(e) => setIsRequired(e.target.checked)}
                style={{ width: '18px', height: '18px', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '14px', color: 'var(--text)' }}>Task is required</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={randomizeArtifacts}
                onChange={(e) => setRandomizeArtifacts(e.target.checked)}
                style={{ width: '18px', height: '18px', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '14px', color: 'var(--text)' }}>Randomize artifact order</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={allowSkip}
                onChange={(e) => setAllowSkip(e.target.checked)}
                style={{ width: '18px', height: '18px', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '14px', color: 'var(--text)' }}>Allow participants to skip</span>
            </label>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
        {onCancel && (
          <button
            onClick={onCancel}
            disabled={saving}
            style={{
              padding: '12px 24px',
              backgroundColor: 'var(--muted)',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: saving ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: '500',
              opacity: saving ? 0.6 : 1
            }}
          >
            Cancel
          </button>
        )}

        <button
          onClick={handleSaveTemplate}
          disabled={saving}
          style={{
            padding: '12px 24px',
            backgroundColor: 'var(--primary)',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: saving ? 'not-allowed' : 'pointer',
            fontSize: '14px',
            fontWeight: '500',
            opacity: saving ? 0.6 : 1
          }}
        >
          {saving
            ? '💾 Saving...'
            : mode === 'edit'
              ? '💾 Update Template'
              : '💾 Save Template'
          }
        </button>
      </div>
    </div>
  )
}
