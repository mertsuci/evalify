import React, { useState, useEffect } from 'react'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

type Artifact = {
  id: number
  title: string
  description?: string
  type: string
  file_size?: number
  filename?: string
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

type Props = {
  studyId: number
  onCancel?: () => void
  onCreated?: (task: any) => void
}

export default function TaskConfigurationPanel({ studyId, onCancel, onCreated }: Props) {
  const { addNotification } = useNotification()

  // Basic task fields
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [instructions, setInstructions] = useState('')

  // Task configuration
  const [taskType, setTaskType] = useState<string>('side_by_side')
  const [evaluationMethod, setEvaluationMethod] = useState<string>('rating')
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number | ''>('')
  const [isRequired, setIsRequired] = useState(true)
  const [randomizeArtifacts, setRandomizeArtifacts] = useState(false)

  // Artifacts
  const [availableArtifacts, setAvailableArtifacts] = useState<Artifact[]>([])
  const [selectedArtifactIds, setSelectedArtifactIds] = useState<number[]>([])
  const [loadingArtifacts, setLoadingArtifacts] = useState(false)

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

  const taskTypes = [
    { value: 'side_by_side', label: 'Side-by-Side Comparison' },
    { value: 'three_way', label: 'Three-Way Comparison' },
    { value: 'single_artifact', label: 'Single Artifact Evaluation' },
    { value: 'sequential', label: 'Sequential Evaluation' },
    { value: 'comparative', label: 'Comparative Analysis' }
  ]

  const evaluationMethods = [
    { value: 'rating', label: 'Rating Scale' },
    { value: 'ranking', label: 'Ranking' },
    { value: 'multiple_choice', label: 'Multiple Choice' },
    { value: 'annotation', label: 'Annotation' },
    { value: 'mixed', label: 'Mixed Methods' }
  ]

  const scaleTypes = [
    { value: 'numeric', label: 'Numeric (1-5, 1-10, etc.)' },
    { value: 'likert', label: 'Likert Scale' },
    { value: 'binary', label: 'Binary (Yes/No)' }
  ]

  // Fetch available artifacts for the study
  useEffect(() => {
    const fetchArtifacts = async () => {
      const token = getAuthToken()
      if (!token || !studyId) return

      setLoadingArtifacts(true)
      try {
        const res = await fetch(`${API}/api/projects/${studyId}/artifacts/`, {
          headers: { 'X-User-Id': token }
        })

        if (res.ok) {
          const data = await res.json()
          setAvailableArtifacts(data.artifacts || data || [])
        }
      } catch (e) {
        console.error('Failed to load artifacts:', e)
      } finally {
        setLoadingArtifacts(false)
      }
    }

    fetchArtifacts()
  }, [studyId])

  const handleToggleArtifact = (artifactId: number) => {
    setSelectedArtifactIds(prev => {
      if (prev.includes(artifactId)) {
        return prev.filter(id => id !== artifactId)
      } else {
        return [...prev, artifactId]
      }
    })
  }

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'Unknown size'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const handleAddCriterion = () => {
    if (!criterionName.trim()) {
      addNotification('Criterion name is required', 'error')
      return
    }

    const newCriterion: RatingCriterion = {
      criterion_name: criterionName.trim(),
      description: criterionDescription.trim(),
      scale_type: scaleType,
      scale_min: scaleMin,
      scale_max: scaleMax,
      weight: weight,
      is_required: criterionRequired,
      display_order: criteria.length
    }

    if (editingCriterionIndex !== null) {
      // Update existing criterion
      const updated = [...criteria]
      updated[editingCriterionIndex] = newCriterion
      setCriteria(updated)
      addNotification('Criterion updated', 'success')
    } else {
      // Add new criterion
      setCriteria([...criteria, newCriterion])
      addNotification('Criterion added', 'success')
    }

    // Reset form
    resetCriterionForm()
  }

  const resetCriterionForm = () => {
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
    addNotification('Criterion removed', 'success')
  }

  const validateForm = () => {
    if (!title.trim()) {
      addNotification('Task title is required', 'error')
      return false
    }
    if (!description.trim()) {
      addNotification('Task description is required', 'error')
      return false
    }
    return true
  }

  const handleCreateTask = async () => {
    if (saving) return
    if (!validateForm()) return

    const token = getAuthToken()
    if (!token) {
      addNotification('You must be logged in', 'error')
      return
    }

    setSaving(true)

    try {
      // Create the task
      const taskPayload = {
        study_id: studyId,
        title: title.trim(),
        description: description.trim(),
        taskType: taskType,
        comparisonMode: evaluationMethod,
        timeLimit: timeLimitMinutes || 0,
        instructions: instructions.trim(),
        artifacts: selectedArtifactIds
      }

      const taskRes = await fetch(`${API}/api/evaluation-tasks/`, {
        method: 'POST',
        headers: {
          'X-User-Id': token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(taskPayload)
      })

      if (!taskRes.ok) {
        let m = `Task creation failed (${taskRes.status})`
        try {
          const d = await taskRes.json()
          m = d.detail || JSON.stringify(d)
        } catch {}
        addNotification(m, 'error')
        setSaving(false)
        return
      }

      const createdTask = await taskRes.json()

      // Associate artifacts with task if any selected
      if (selectedArtifactIds.length > 0) {
        await fetch(`${API}/api/evaluation-tasks/${createdTask.id}/artifacts/`, {
          method: 'POST',
          headers: {
            'X-User-Id': token,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ artifacts: selectedArtifactIds })
        })
      }

      // Create rating criteria if any
      if (criteria.length > 0) {
        for (const criterion of criteria) {
          await fetch(`${API}/api/evaluation-tasks/${createdTask.id}/criteria/`, {
            method: 'POST',
            headers: {
              'X-User-Id': token,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(criterion)
          })
        }
      }

      addNotification('Evaluation task created successfully', 'success')
      onCreated?.(createdTask)

      // Reset form
      setTitle('')
      setDescription('')
      setInstructions('')
      setTaskType('side_by_side')
      setEvaluationMethod('rating')
      setTimeLimitMinutes('')
      setSelectedArtifactIds([])
      setCriteria([])
    } catch (e: any) {
      addNotification('Network error while creating task', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '70vh', overflowY: 'auto', padding: '4px' }}>
      {/* Basic Information */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>Task Information</h3>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
            Task Title <span style={{ color: 'var(--primary)' }}>*</span>
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter task title"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
            Description <span style={{ color: 'var(--primary)' }}>*</span>
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Brief description of the evaluation task"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Instructions</label>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={4}
            placeholder="Detailed instructions for participants"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>
      </div>

      {/* Task Configuration */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>Task Configuration</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Task Type</label>
            <select
              value={taskType}
              onChange={(e) => setTaskType(e.target.value)}
              style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
            >
              {taskTypes.map(type => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Evaluation Method</label>
            <select
              value={evaluationMethod}
              onChange={(e) => setEvaluationMethod(e.target.value)}
              style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
            >
              {evaluationMethods.map(method => (
                <option key={method.value} value={method.value}>{method.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Time Limit (minutes)</label>
          <input
            type="number"
            min="0"
            value={timeLimitMinutes}
            onChange={(e) => setTimeLimitMinutes(e.target.value === '' ? '' : parseInt(e.target.value))}
            placeholder="0 = no limit"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>

        <div style={{ display: 'flex', gap: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isRequired}
              onChange={(e) => setIsRequired(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            <span style={{ fontWeight: 600 }}>Required Task</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={randomizeArtifacts}
              onChange={(e) => setRandomizeArtifacts(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            <span style={{ fontWeight: 600 }}>Randomize Artifacts</span>
          </label>
        </div>
      </div>

      {/* Artifact Selection */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>
          Artifacts ({selectedArtifactIds.length} selected)
        </h3>

        {loadingArtifacts && (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--muted)' }}>Loading artifacts...</div>
        )}

        {!loadingArtifacts && availableArtifacts.length === 0 && (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--muted)', background: 'var(--menu-bg)', borderRadius: 6 }}>
            No artifacts available. Please upload artifacts to this study first.
          </div>
        )}

        {!loadingArtifacts && availableArtifacts.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12 }}>
            {availableArtifacts.map(artifact => {
              const isSelected = selectedArtifactIds.includes(artifact.id)
              return (
                <div
                  key={artifact.id}
                  onClick={() => handleToggleArtifact(artifact.id)}
                  style={{
                    padding: 12,
                    border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--menu-bg)'}`,
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: isSelected ? 'rgba(176, 0, 58, 0.05)' : 'var(--menu-bg)',
                    transition: 'all 0.2s',
                    position: 'relative'
                  }}
                >
                  {isSelected && (
                    <div style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: 'var(--primary)',
                      color: 'white',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 12,
                      fontWeight: 'bold'
                    }}>
                      ✓
                    </div>
                  )}

                  <div style={{ fontWeight: 600, marginBottom: 4, paddingRight: 24 }}>
                    {artifact.title}
                  </div>

                  {artifact.description && (
                    <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8, lineHeight: 1.4 }}>
                      {artifact.description.length > 80
                        ? `${artifact.description.substring(0, 80)}...`
                        : artifact.description}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--muted)' }}>
                    <span>Type: {artifact.type || 'Unknown'}</span>
                    <span>•</span>
                    <span>{formatFileSize(artifact.file_size)}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {selectedArtifactIds.length > 0 && (
          <div style={{ marginTop: 12, padding: 12, background: 'rgba(176, 0, 58, 0.1)', borderRadius: 6, fontSize: 14 }}>
            <strong>{selectedArtifactIds.length}</strong> artifact(s) will be associated with this task
          </div>
        )}
      </div>

      {/* Rating Criteria */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Rating Criteria ({criteria.length})</h3>
          <button
            type="button"
            onClick={() => setShowCriteriaForm(!showCriteriaForm)}
            style={{ padding: '6px 12px', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 6, fontSize: 14, cursor: 'pointer' }}
          >
            {showCriteriaForm ? 'Cancel' : '+ Add Criterion'}
          </button>
        </div>

        {/* Criteria List */}
        {criteria.length > 0 && (
          <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {criteria.map((criterion, index) => (
              <div key={index} style={{ padding: 12, background: 'var(--menu-bg)', borderRadius: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{criterion.criterion_name}</div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 4 }}>{criterion.description}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Scale: {criterion.scale_min}-{criterion.scale_max} ({criterion.scale_type}) • Weight: {criterion.weight} • {criterion.is_required ? 'Required' : 'Optional'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => handleEditCriterion(index)}
                    style={{ padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid #ccc', background: 'white', cursor: 'pointer' }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCriterion(index)}
                    style={{ padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--danger)', color: 'var(--danger)', background: 'white', cursor: 'pointer' }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Criterion Form */}
        {showCriteriaForm && (
          <div style={{ padding: 16, background: 'var(--menu-bg)', borderRadius: 6, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Criterion Name *</label>
              <input
                value={criterionName}
                onChange={(e) => setCriterionName(e.target.value)}
                placeholder="e.g., Code Quality, Readability"
                style={{ width: '100%', padding: 8, borderRadius: 4, border: '1px solid #ddd', fontSize: 14 }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Description</label>
              <textarea
                value={criterionDescription}
                onChange={(e) => setCriterionDescription(e.target.value)}
                rows={2}
                placeholder="Brief description of what this criterion measures"
                style={{ width: '100%', padding: 8, borderRadius: 4, border: '1px solid #ddd', fontSize: 14 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Scale Type</label>
                <select
                  value={scaleType}
                  onChange={(e) => setScaleType(e.target.value)}
                  style={{ width: '100%', padding: 8, borderRadius: 4, border: '1px solid #ddd', fontSize: 14 }}
                >
                  {scaleTypes.map(type => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Min Value</label>
                <input
                  type="number"
                  value={scaleMin}
                  onChange={(e) => setScaleMin(parseInt(e.target.value))}
                  style={{ width: '100%', padding: 8, borderRadius: 4, border: '1px solid #ddd', fontSize: 14 }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Max Value</label>
                <input
                  type="number"
                  value={scaleMax}
                  onChange={(e) => setScaleMax(parseInt(e.target.value))}
                  style={{ width: '100%', padding: 8, borderRadius: 4, border: '1px solid #ddd', fontSize: 14 }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Weight</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={weight}
                  onChange={(e) => setWeight(parseFloat(e.target.value))}
                  style={{ width: '100%', padding: 8, borderRadius: 4, border: '1px solid #ddd', fontSize: 14 }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={criterionRequired}
                    onChange={(e) => setCriterionRequired(e.target.checked)}
                    style={{ width: 16, height: 16 }}
                  />
                  <span style={{ fontWeight: 600, fontSize: 14 }}>Required</span>
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                onClick={handleAddCriterion}
                style={{ padding: '8px 16px', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 4, fontSize: 14, cursor: 'pointer' }}
              >
                {editingCriterionIndex !== null ? 'Update Criterion' : 'Add Criterion'}
              </button>
              <button
                type="button"
                onClick={resetCriterionForm}
                style={{ padding: '8px 16px', border: '1px solid #ccc', borderRadius: 4, fontSize: 14, cursor: 'pointer' }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--menu-bg)', position: 'sticky', bottom: 0, background: 'var(--bg-color)', paddingBottom: 8 }}>
        <button
          type="button"
          onClick={handleCreateTask}
          disabled={saving}
          style={{
            padding: '10px 20px',
            background: 'var(--primary)',
            color: 'white',
            border: 'none',
            borderRadius: 8,
            fontWeight: 600,
            cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.6 : 1
          }}
        >
          {saving ? 'Creating…' : 'Create Task'}
        </button>
        <button
          type="button"
          onClick={() => onCancel?.()}
          disabled={saving}
          style={{
            padding: '10px 20px',
            borderRadius: 8,
            border: '1px solid var(--menu-bg)',
            background: 'transparent',
            cursor: saving ? 'not-allowed' : 'pointer'
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
