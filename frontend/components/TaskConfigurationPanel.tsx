import React, { useState, useEffect } from 'react'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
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

type TaskTypeInfo = {
  value: string
  label: string
  icon: string
  description: string
  requiredArtifacts: number | null
  color: string
  example: string
}

type Props = {
  studyId: number | null
  studies?: any[]
  initialTask?: any
  onCancel?: () => void
  onCreated?: (task: any) => void
}

export default function TaskConfigurationPanel({ studyId, studies, initialTask, onCancel, onCreated }: Props) {
  const { addNotification } = useNotification()

  const [internalStudyId, setInternalStudyId] = useState<number | null>(studyId)

  useEffect(() => {
    if (studyId !== null) {
      setInternalStudyId(studyId)
    }
  }, [studyId])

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
  const [collections, setCollections] = useState<any[]>([])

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

  // Populate form from initialTask
  useEffect(() => {
    if (initialTask) {
      setTitle(initialTask.title || '')
      setDescription(initialTask.description || '')
      setInstructions(initialTask.instructions || '')
      setTaskType(initialTask.task_type || 'side_by_side')
      setEvaluationMethod(initialTask.evaluation_method || 'rating')
      setTimeLimitMinutes(initialTask.time_limit_minutes || '')
      setIsRequired(initialTask.is_required !== undefined ? initialTask.is_required : true)
      setRandomizeArtifacts(initialTask.randomize_artifacts || false)
      
      if (initialTask.artifacts) {
        setSelectedArtifactIds(initialTask.artifacts.map((a: any) => a.id))
      }
    }
  }, [initialTask])

  // Task type information with guidance
  const taskTypesInfo: TaskTypeInfo[] = [
    {
      value: 'side_by_side',
      label: 'Two-Way Comparison',
      icon: '🔀',
      description: 'Compare 2 artifacts side-by-side',
      requiredArtifacts: 2,
      color: '#3b82f6',
      example: 'Which code snippet is more readable?'
    },
    {
      value: 'three_way',
      label: 'Three-Way Comparison',
      icon: '🔱',
      description: 'Compare 3 artifacts simultaneously',
      requiredArtifacts: 3,
      color: '#8b5cf6',
      example: 'Rank these three implementations by quality'
    },
    {
      value: 'single_artifact',
      label: 'Single Evaluation',
      icon: '📄',
      description: 'Evaluate one artifact independently',
      requiredArtifacts: 1,
      color: '#10b981',
      example: 'Rate the quality of this design document'
    },
    {
      value: 'sequential',
      label: 'Sequential Review',
      icon: '➡️',
      description: 'Review multiple artifacts one after another',
      requiredArtifacts: null,
      color: '#f59e0b',
      example: 'Review these artifacts in sequence'
    },
    {
      value: 'comparative',
      label: 'Comparative Analysis',
      icon: '📊',
      description: 'Deep comparison of 2+ artifacts',
      requiredArtifacts: null,
      color: '#ec4899',
      example: 'Compare and analyze these implementations'
    }
  ]

  const evaluationMethods = [
    { value: 'rating', label: '⭐ Rating Scale', description: 'Rate on a numeric scale' },
    { value: 'ranking', label: '🏆 Ranking', description: 'Rank artifacts by preference' },
    { value: 'multiple_choice', label: '🔘 Multiple Choice', description: 'Select best artifact' },
    { value: 'annotation', label: '✏️ Annotation', description: 'Annotate and comment' },
    { value: 'questionnaire', label: '📋 Questionnaire', description: 'Answer specific questions' },
    { value: 'mixed', label: '🔀 Mixed Methods', description: 'Combination of methods' }
  ]

  const scaleTypes = [
    { value: 'numeric', label: 'Numeric (1-5, 1-10, etc.)' },
    { value: 'likert', label: 'Likert Scale' },
    { value: 'binary', label: 'Binary (Yes/No)' }
  ]

  // Get current task type info
  const currentTaskTypeInfo = taskTypesInfo.find(t => t.value === taskType) || taskTypesInfo[0]

  // Fetch collections on mount
  useEffect(() => {
    const fetchCollections = async () => {
      const token = getAuthToken()
      if (!token) return
      try {
        const res = await fetch(`${API}/api/collections/`, {
          headers: { Authorization: `Bearer ${token}` }
        })
        if (res.ok) {
          const data = await res.json()
          setCollections(data.collections || [])
        }
      } catch (e) {
        console.error('Failed to load collections:', e)
      }
    }
    fetchCollections()
  }, [])

  // Fetch available artifacts for the study
  useEffect(() => {
    const fetchArtifacts = async () => {
      const token = getAuthToken()
      if (!token) return

      setLoadingArtifacts(true)
      try {
        let url = `${API}/api/artifacts/all/`
        
        // If a study is selected, try to find a matching collection
        if (internalStudyId && studies && collections.length > 0) {
            const selectedStudy = studies.find(s => s.id === internalStudyId)
            if (selectedStudy) {
                const matchingCollection = collections.find(c => c.name === selectedStudy.title)
                if (matchingCollection) {
                    // Fetch artifacts from the matching collection
                    url = `${API}/api/collections/${matchingCollection.id}`
                }
            }
        }

        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` }
        })

        if (res.ok) {
          const data = await res.json()
          // Handle both direct list and collection object response
          setAvailableArtifacts(data.artifacts || data || [])
          
          // If we loaded from a collection, notify the user
          if (url.includes('/api/collections/')) {
             // Optional: addNotification('Loaded artifacts from matching collection', 'success')
          }
        }
      } catch (e) {
        console.error('Failed to load artifacts:', e)
      } finally {
        setLoadingArtifacts(false)
      }
    }

    fetchArtifacts()
  }, [internalStudyId, initialTask, studies, collections])

  // Update instructions placeholder based on task type
  useEffect(() => {
    if (!instructions) {
      setInstructions(currentTaskTypeInfo.example)
    }
  }, [taskType])

  const handleToggleArtifact = (artifactId: number) => {
    setSelectedArtifactIds(prev => {
      if (prev.includes(artifactId)) {
        return prev.filter(id => id !== artifactId)
      } else {
        // Check if we've reached the limit for this task type
        const limit = currentTaskTypeInfo.requiredArtifacts
        if (limit && prev.length >= limit) {
          addNotification(`${currentTaskTypeInfo.label} requires exactly ${limit} artifact(s)`, 'info')
          return prev
        }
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
      const updated = [...criteria]
      updated[editingCriterionIndex] = newCriterion
      setCriteria(updated)
      addNotification('Criterion updated', 'success')
    } else {
      setCriteria([...criteria, newCriterion])
      addNotification('Criterion added', 'success')
    }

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
    if (!internalStudyId && !initialTask) {
      addNotification('Please select a study', 'error')
      return false
    }
    if (!title.trim()) {
      addNotification('Task title is required', 'error')
      return false
    }
    if (!description.trim()) {
      addNotification('Task description is required', 'error')
      return false
    }
    if (!instructions.trim()) {
      addNotification('Task instructions are required', 'error')
      return false
    }

    // Validate artifact count
    const requiredCount = currentTaskTypeInfo.requiredArtifacts
    if (requiredCount && selectedArtifactIds.length !== requiredCount) {
      addNotification(`${currentTaskTypeInfo.label} requires exactly ${requiredCount} artifact(s). You have selected ${selectedArtifactIds.length}.`, 'error')
      return false
    }

    if (selectedArtifactIds.length === 0) {
      addNotification('Please select at least one artifact', 'error')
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
      const taskPayload = {
        study_id: internalStudyId || (initialTask ? initialTask.study_id : null),
        title: title.trim(),
        description: description.trim(),
        taskType: taskType,
        comparisonMode: evaluationMethod,
        timeLimit: timeLimitMinutes || 0,
        instructions: instructions.trim(),
        artifacts: selectedArtifactIds
      }

      const method = initialTask ? 'PUT' : 'POST'
      const url = initialTask 
        ? `${API}/api/evaluation-tasks/${initialTask.id}/`
        : `${API}/api/evaluation-tasks/`

      const taskRes = await fetch(url, {
        method: method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(taskPayload)
      })

      if (!taskRes.ok) {
        let m = `Task ${initialTask ? 'update' : 'creation'} failed (${taskRes.status})`
        try {
          const d = await taskRes.json()
          m = d.detail || JSON.stringify(d)
        } catch {}
        addNotification(m, 'error')
        setSaving(false)
        return
      }

      const resultTask = await taskRes.json()

      // If creating, we need to associate artifacts and criteria separately
      // If updating, artifacts are handled by the PUT request (backend updated)
      if (!initialTask) {
        // Associate artifacts with task
        if (selectedArtifactIds.length > 0) {
          await fetch(`${API}/api/evaluation-tasks/${resultTask.id}/artifacts/`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ artifacts: selectedArtifactIds })
          })
        }

        // Create rating criteria
        if (criteria.length > 0) {
          for (const criterion of criteria) {
            await fetch(`${API}/api/evaluation-tasks/${resultTask.id}/criteria/`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(criterion)
            })
          }
        }
      }

      addNotification(`Evaluation task ${initialTask ? 'updated' : 'created'} successfully`, 'success')
      onCreated?.(resultTask)

      if (!initialTask) {
        // Reset form only if creating
        setTitle('')
        setDescription('')
        setInstructions('')
        setTaskType('side_by_side')
        setEvaluationMethod('rating')
        setTimeLimitMinutes('')
        setSelectedArtifactIds([])
        setCriteria([])
      }
    } catch (e: any) {
      addNotification(`Network error while ${initialTask ? 'updating' : 'creating'} task`, 'error')
      console.error('Task error:', e)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxHeight: '80vh', overflowY: 'auto', padding: '8px' }}>

      {/* Step 1: Choose Task Type */}
      <div style={{ borderBottom: '2px solid var(--menu-bg)', paddingBottom: 24 }}>
        
        {(!studies || studies.length === 0) ? (
            <div style={{ padding: 16, background: '#fee2e2', color: '#991b1b', borderRadius: 8, marginBottom: 24 }}>
                ⚠️ No studies available. Please create a study first.
            </div>
        ) : (
            <div style={{ marginBottom: 24 }}>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
                    Study <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <select
                    value={internalStudyId || ''}
                    onChange={(e) => setInternalStudyId(Number(e.target.value))}
                    style={{
                        width: '100%',
                        padding: 12,
                        borderRadius: 8,
                        border: '2px solid var(--menu-bg)',
                        background: 'white',
                        fontSize: 15,
                        fontWeight: 500
                    }}
                >
                    <option value="">-- Select a Study --</option>
                    {studies.map(s => (
                        <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                </select>
            </div>
        )}

        <h3 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 700, color: '#1f2937' }}>
          Step 1: Choose Task Type
        </h3>
        <p style={{ margin: '0 0 16px 0', fontSize: 14, color: '#6b7280' }}>
          Select how participants will evaluate the artifacts
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          {taskTypesInfo.map(type => (
            <div
              key={type.value}
              onClick={() => setTaskType(type.value)}
              style={{
                padding: 16,
                border: `3px solid ${taskType === type.value ? type.color : 'var(--menu-bg)'}`,
                borderRadius: 12,
                cursor: 'pointer',
                background: taskType === type.value ? `${type.color}10` : 'var(--menu-bg)',
                transition: 'all 0.2s',
                position: 'relative'
              }}
            >
              {taskType === type.value && (
                <div style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: type.color,
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14,
                  fontWeight: 'bold'
                }}>
                  ✓
                </div>
              )}

              <div style={{ fontSize: 32, marginBottom: 8 }}>{type.icon}</div>
              <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 15, color: '#1f2937' }}>
                {type.label}
              </div>
              <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 8, lineHeight: 1.4 }}>
                {type.description}
              </div>
              {type.requiredArtifacts && (
                <div style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '4px 8px',
                  background: type.color,
                  color: 'white',
                  borderRadius: 4,
                  display: 'inline-block'
                }}>
                  Needs {type.requiredArtifacts} artifact{type.requiredArtifacts > 1 ? 's' : ''}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Selected Task Type Info */}
        <div style={{
          marginTop: 16,
          padding: 16,
          background: `${currentTaskTypeInfo.color}15`,
          border: `2px solid ${currentTaskTypeInfo.color}`,
          borderRadius: 8
        }}>
          <div style={{ fontWeight: 700, marginBottom: 4, color: currentTaskTypeInfo.color }}>
            {currentTaskTypeInfo.icon} {currentTaskTypeInfo.label} Selected
          </div>
          <div style={{ fontSize: 13, color: '#374151' }}>
            Example question: "{currentTaskTypeInfo.example}"
          </div>
        </div>
      </div>

      {/* Step 2: Write Question/Instructions */}
      <div style={{ borderBottom: '2px solid var(--menu-bg)', paddingBottom: 24 }}>
        <h3 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 700, color: '#1f2937' }}>
          Step 2: Write Your Question
        </h3>
        <p style={{ margin: '0 0 16px 0', fontSize: 14, color: '#6b7280' }}>
          What do you want participants to evaluate?
        </p>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
            Task Title <span style={{ color: '#ef4444' }}>*</span>
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Code Readability Comparison"
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 8,
              border: '2px solid var(--menu-bg)',
              background: 'white',
              fontSize: 15,
              fontWeight: 500
            }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
            Brief Description <span style={{ color: '#ef4444' }}>*</span>
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Brief summary for task list"
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 8,
              border: '2px solid var(--menu-bg)',
              background: 'white',
              fontSize: 14,
              resize: 'vertical'
            }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
            Detailed Instructions <span style={{ color: '#ef4444' }}>*</span>
          </label>
          <div style={{
            marginBottom: 8,
            padding: 10,
            background: '#fef3c7',
            border: '1px solid #fbbf24',
            borderRadius: 6,
            fontSize: 13,
            color: '#92400e'
          }}>
            💡 <strong>Example:</strong> {currentTaskTypeInfo.example}
          </div>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={5}
            placeholder={`Enter detailed instructions here...\n\nExample: ${currentTaskTypeInfo.example}`}
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 8,
              border: '2px solid var(--menu-bg)',
              background: 'white',
              fontSize: 14,
              resize: 'vertical',
              fontFamily: 'inherit'
            }}
          />
          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
            {instructions.length} characters
          </div>
        </div>
      </div>

      {/* Step 3: Select Artifacts */}
      <div style={{ borderBottom: '2px solid var(--menu-bg)', paddingBottom: 24 }}>
        <h3 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 700, color: '#1f2937' }}>
          Step 3: Select Artifacts
        </h3>
        <p style={{ margin: '0 0 16px 0', fontSize: 14, color: '#6b7280' }}>
          {currentTaskTypeInfo.requiredArtifacts
            ? `Select exactly ${currentTaskTypeInfo.requiredArtifacts} artifact(s) for this ${currentTaskTypeInfo.label.toLowerCase()}`
            : `Select artifacts for participants to evaluate`}
        </p>

        {/* Artifact Count Status */}
        <div style={{
          marginBottom: 16,
          padding: 12,
          background: selectedArtifactIds.length === currentTaskTypeInfo.requiredArtifacts && currentTaskTypeInfo.requiredArtifacts
            ? '#dcfce7'
            : selectedArtifactIds.length > 0
            ? '#fef3c7'
            : '#fee2e2',
          border: `2px solid ${
            selectedArtifactIds.length === currentTaskTypeInfo.requiredArtifacts && currentTaskTypeInfo.requiredArtifacts
              ? '#10b981'
              : selectedArtifactIds.length > 0
              ? '#fbbf24'
              : '#ef4444'
          }`,
          borderRadius: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 8
        }}>
          <span style={{ fontSize: 20 }}>
            {selectedArtifactIds.length === currentTaskTypeInfo.requiredArtifacts && currentTaskTypeInfo.requiredArtifacts
              ? '✅'
              : selectedArtifactIds.length > 0
              ? '⚠️'
              : '❌'}
          </span>
          <span style={{ fontWeight: 600, fontSize: 14 }}>
            Selected: {selectedArtifactIds.length}
            {currentTaskTypeInfo.requiredArtifacts && ` / ${currentTaskTypeInfo.requiredArtifacts} required`}
          </span>
        </div>

        {loadingArtifacts && (
          <div style={{ padding: 40, textAlign: 'center', color: '#6b7280' }}>
            Loading artifacts...
          </div>
        )}

        {!loadingArtifacts && availableArtifacts.length === 0 && (
          <div style={{
            padding: 40,
            textAlign: 'center',
            color: '#6b7280',
            background: 'var(--menu-bg)',
            borderRadius: 8,
            border: '2px dashed #d1d5db'
          }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>📦</div>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>
              No artifacts available
            </div>
            <div style={{ fontSize: 14 }}>
              Please upload artifacts to this study first.
            </div>
          </div>
        )}

        {!loadingArtifacts && availableArtifacts.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
            {availableArtifacts.map(artifact => {
              const isSelected = selectedArtifactIds.includes(artifact.id)
              return (
                <div
                  key={artifact.id}
                  onClick={() => handleToggleArtifact(artifact.id)}
                  style={{
                    padding: 14,
                    border: `3px solid ${isSelected ? currentTaskTypeInfo.color : 'var(--menu-bg)'}`,
                    borderRadius: 10,
                    cursor: 'pointer',
                    background: isSelected ? `${currentTaskTypeInfo.color}10` : 'white',
                    transition: 'all 0.2s',
                    position: 'relative'
                  }}
                >
                  {isSelected && (
                    <div style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      width: 26,
                      height: 26,
                      borderRadius: '50%',
                      background: currentTaskTypeInfo.color,
                      color: 'white',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                      fontWeight: 'bold'
                    }}>
                      ✓
                    </div>
                  )}

                  <div style={{ fontWeight: 700, marginBottom: 6, paddingRight: 32, fontSize: 15 }}>
                    {artifact.title}
                  </div>

                  {artifact.description && (
                    <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 10, lineHeight: 1.4 }}>
                      {artifact.description.length > 100
                        ? `${artifact.description.substring(0, 100)}...`
                        : artifact.description}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#9ca3af' }}>
                    <span>📁 {artifact.type || 'Unknown'}</span>
                    <span>•</span>
                    <span>📊 {formatFileSize(artifact.file_size)}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Step 4: Configure Evaluation Method */}
      <div style={{ borderBottom: '2px solid var(--menu-bg)', paddingBottom: 24 }}>
        <h3 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 700, color: '#1f2937' }}>
          Step 4: Evaluation Method & Settings
        </h3>
        <p style={{ margin: '0 0 16px 0', fontSize: 14, color: '#6b7280' }}>
          How should participants evaluate the artifacts?
        </p>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
            Evaluation Method
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
            {evaluationMethods.map(method => (
              <div
                key={method.value}
                onClick={() => setEvaluationMethod(method.value)}
                style={{
                  padding: 12,
                  border: `2px solid ${evaluationMethod === method.value ? currentTaskTypeInfo.color : 'var(--menu-bg)'}`,
                  borderRadius: 8,
                  cursor: 'pointer',
                  background: evaluationMethod === method.value ? `${currentTaskTypeInfo.color}10` : 'white',
                  transition: 'all 0.2s'
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 2, fontSize: 13 }}>
                  {method.label}
                </div>
                <div style={{ fontSize: 11, color: '#6b7280' }}>
                  {method.description}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
              Time Limit (minutes)
            </label>
            <input
              type="number"
              min="0"
              value={timeLimitMinutes}
              onChange={(e) => setTimeLimitMinutes(e.target.value === '' ? '' : parseInt(e.target.value))}
              placeholder="0 = no limit"
              style={{
                width: '100%',
                padding: 10,
                borderRadius: 8,
                border: '2px solid var(--menu-bg)',
                background: 'white',
                fontSize: 14
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isRequired}
              onChange={(e) => setIsRequired(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            <span style={{ fontWeight: 600, fontSize: 14 }}>Required Task</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={randomizeArtifacts}
              onChange={(e) => setRandomizeArtifacts(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            <span style={{ fontWeight: 600, fontSize: 14 }}>Randomize Order</span>
          </label>
        </div>
      </div>

      {/* Rating Criteria (Optional) */}
      {evaluationMethod === 'rating' && (
        <div style={{ paddingBottom: 24 }}>
          <h3 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 700, color: '#1f2937' }}>
            Rating Criteria (Optional)
          </h3>
          <p style={{ margin: '0 0 16px 0', fontSize: 14, color: '#6b7280' }}>
            Define specific criteria for rating artifacts
          </p>

          {criteria.length > 0 && (
            <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {criteria.map((criterion, index) => (
                <div
                  key={index}
                  style={{
                    padding: 12,
                    background: 'white',
                    border: '2px solid var(--menu-bg)',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>{criterion.criterion_name}</div>
                    <div style={{ fontSize: 13, color: '#6b7280' }}>
                      {criterion.scale_type} ({criterion.scale_min}-{criterion.scale_max}) • Weight: {criterion.weight}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => handleEditCriterion(index)}
                      style={{
                        padding: '6px 12px',
                        background: '#3b82f6',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 600
                      }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteCriterion(index)}
                      style={{
                        padding: '6px 12px',
                        background: '#ef4444',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 600
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!showCriteriaForm && (
            <button
              onClick={() => setShowCriteriaForm(true)}
              style={{
                padding: '10px 16px',
                background: 'white',
                color: currentTaskTypeInfo.color,
                border: `2px solid ${currentTaskTypeInfo.color}`,
                borderRadius: 8,
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 600
              }}
            >
              + Add Criterion
            </button>
          )}

          {showCriteriaForm && (
            <div style={{
              padding: 16,
              background: 'white',
              border: '2px solid var(--menu-bg)',
              borderRadius: 8
            }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 16 }}>
                {editingCriterionIndex !== null ? 'Edit Criterion' : 'Add Criterion'}
              </h4>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>
                    Criterion Name
                  </label>
                  <input
                    value={criterionName}
                    onChange={(e) => setCriterionName(e.target.value)}
                    placeholder="e.g., Code Readability"
                    style={{
                      width: '100%',
                      padding: 8,
                      borderRadius: 6,
                      border: '1px solid var(--menu-bg)',
                      fontSize: 14
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>
                    Description
                  </label>
                  <textarea
                    value={criterionDescription}
                    onChange={(e) => setCriterionDescription(e.target.value)}
                    rows={2}
                    placeholder="Describe what to evaluate"
                    style={{
                      width: '100%',
                      padding: 8,
                      borderRadius: 6,
                      border: '1px solid var(--menu-bg)',
                      fontSize: 14,
                      resize: 'vertical'
                    }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>
                      Scale Type
                    </label>
                    <select
                      value={scaleType}
                      onChange={(e) => setScaleType(e.target.value)}
                      style={{
                        width: '100%',
                        padding: 8,
                        borderRadius: 6,
                        border: '1px solid var(--menu-bg)',
                        fontSize: 13
                      }}
                    >
                      {scaleTypes.map(type => (
                        <option key={type.value} value={type.value}>{type.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>
                      Min
                    </label>
                    <input
                      type="number"
                      value={scaleMin}
                      onChange={(e) => setScaleMin(parseInt(e.target.value))}
                      style={{
                        width: '100%',
                        padding: 8,
                        borderRadius: 6,
                        border: '1px solid var(--menu-bg)',
                        fontSize: 14
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>
                      Max
                    </label>
                    <input
                      type="number"
                      value={scaleMax}
                      onChange={(e) => setScaleMax(parseInt(e.target.value))}
                      style={{
                        width: '100%',
                        padding: 8,
                        borderRadius: 6,
                        border: '1px solid var(--menu-bg)',
                        fontSize: 14
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                  <button
                    onClick={handleAddCriterion}
                    style={{
                      flex: 1,
                      padding: '10px',
                      background: currentTaskTypeInfo.color,
                      color: 'white',
                      border: 'none',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontSize: 14,
                      fontWeight: 600
                    }}
                  >
                    {editingCriterionIndex !== null ? 'Update' : 'Add'} Criterion
                  </button>
                  <button
                    onClick={resetCriterionForm}
                    style={{
                      flex: 1,
                      padding: '10px',
                      background: 'white',
                      color: '#6b7280',
                      border: '2px solid var(--menu-bg)',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontSize: 14,
                      fontWeight: 600
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action Buttons */}
      <div style={{
        display: 'flex',
        gap: 12,
        paddingTop: 16,
        borderTop: '2px solid var(--menu-bg)',
        position: 'sticky',
        bottom: 0,
        background: 'white',
        paddingBottom: 8
      }}>
        {onCancel && (
          <button
            onClick={onCancel}
            disabled={saving}
            style={{
              flex: 1,
              padding: '14px',
              background: 'white',
              color: '#6b7280',
              border: '2px solid var(--menu-bg)',
              borderRadius: 8,
              cursor: saving ? 'not-allowed' : 'pointer',
              fontSize: 15,
              fontWeight: 600,
              opacity: saving ? 0.5 : 1
            }}
          >
            Cancel
          </button>
        )}
        <button
          onClick={handleCreateTask}
          disabled={saving}
          style={{
            flex: 2,
            padding: '14px',
            background: currentTaskTypeInfo.color,
            color: 'white',
            border: 'none',
            borderRadius: 8,
            cursor: saving ? 'not-allowed' : 'pointer',
            fontSize: 15,
            fontWeight: 600,
            opacity: saving ? 0.7 : 1
          }}
        >
          {saving ? 'Creating Task...' : '✨ Create Evaluation Task'}
        </button>
      </div>
    </div>
  )
}
