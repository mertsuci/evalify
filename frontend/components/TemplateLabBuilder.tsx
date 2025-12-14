import React, { useState, useEffect, useCallback } from 'react'
import { useNotification } from '../contexts/NotificationContext'
import ArtifactGridViewer, { Artifact } from './ArtifactGridViewer'
import {
  TemplateQuestion,
  RatingQuestion,
  MultipleChoiceQuestion,
  AnnotationQuestion,
  AnnotationHQuestion,
  CodeEditQuestion,
  TextQuestion,
  TaskType,
  EvaluationMethod,
  TASK_TYPE_CONFIGS,
  getTaskTypeConfig,
  generateQuestionId,
  questionsToRatingCriteria,
  ratingCriteriaToQuestions,
  deriveEvaluationMethod,
  LabTemplate,
  ANNOTATION_COLORS,
  AnnotationColor,
  AnnotationHValidation,
  AnnotationHColorDefinitions
} from '../types/templateLab'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

// Extended template type that can have either questions or rating_criteria
interface TemplateInput extends Partial<LabTemplate> {
  rating_criteria?: any[] // API response format
}

// Task input for edit-task mode
interface TaskInput {
  id: number
  title: string
  description?: string
  task_type: TaskType
  evaluation_method?: string
  instructions?: string
  rating_criteria?: any[]
  time_limit_minutes?: number
  time_limit?: number  // Alias for time_limit_minutes from backend
  is_required?: boolean
  randomize_artifacts?: boolean
  allow_skip?: boolean
  blinded?: boolean
  artifacts?: Artifact[]
  study_id?: number
  study_status?: string  // 'draft' | 'recruitment' | 'in_progress' | 'completed' | 'archived'
}

interface Props {
  existingTemplate?: TemplateInput | null
  existingTask?: TaskInput | null  // For edit-task mode
  mode?: 'create' | 'edit' | 'edit-task' | 'create-task'
  studyId?: number | null  // For create-task mode
  studyTitle?: string  // For create-task mode
  onSaved?: (template: any) => void
  onCancel?: () => void
}

export default function TemplateLabBuilder({
  existingTemplate = null,
  existingTask = null,
  mode = 'create',
  studyId: propStudyId = null,
  studyTitle: propStudyTitle = '',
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

  // Task-specific state (for edit-task mode)
  const [taskArtifacts, setTaskArtifacts] = useState<Artifact[]>([])
  const [taskId, setTaskId] = useState<number | null>(null)
  const [studyId, setStudyId] = useState<number | null>(null)
  const [studyTitle, setStudyTitle] = useState<string>('')
  const [studyStatus, setStudyStatus] = useState<string>('draft')
  const [showArtifactSelector, setShowArtifactSelector] = useState(false)
  const [availableArtifacts, setAvailableArtifacts] = useState<any[]>([])
  const [selectedArtifactIds, setSelectedArtifactIds] = useState<Set<number>>(new Set())
  const [artifactSearchQuery, setArtifactSearchQuery] = useState('')
  const [artifactTypeFilter, setArtifactTypeFilter] = useState<string>('all')
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null)
  const [artifactCollections, setArtifactCollections] = useState<{ id: number, name: string, artifact_count?: number }[]>([])
  const [loadingArtifacts, setLoadingArtifacts] = useState(false)

  // Questions (rich schema)
  const [questions, setQuestions] = useState<TemplateQuestion[]>([])
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)

  // Preview mode
  const [showPreview, setShowPreview] = useState(true)

  // Saving state
  const [saving, setSaving] = useState(false)

  // Determine if we're in task mode (edit or create)
  const isTaskMode = mode === 'edit-task' || mode === 'create-task'
  const isCreateTaskMode = mode === 'create-task'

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

  // Load existing task if editing task
  useEffect(() => {
    if (existingTask && mode === 'edit-task') {
      setTaskId(existingTask.id)
      setTemplateName(existingTask.title || '')
      setTemplateDescription(existingTask.description || '')
      setInstructions(existingTask.instructions || '')
      setTaskType(existingTask.task_type as TaskType || 'side_by_side')
      // Handle both time_limit and time_limit_minutes field names
      setTimeLimitMinutes(existingTask.time_limit_minutes || existingTask.time_limit || '')
      setIsRequired(existingTask.is_required ?? true)
      setRandomizeArtifacts(existingTask.randomize_artifacts ?? false)
      setAllowSkip(existingTask.allow_skip ?? false)
      setTaskArtifacts(existingTask.artifacts || [])
      
      // Set study info
      setStudyId(existingTask.study_id || null)
      setStudyTitle((existingTask as any).study_title || '')
      setStudyStatus(existingTask.study_status || 'draft')
      
      // Initialize selected artifact IDs
      const artifactIds = new Set<number>((existingTask.artifacts || []).map((a: any) => a.id))
      setSelectedArtifactIds(artifactIds)
      
      // Convert rating_criteria to questions array
      const loadedQuestions = ratingCriteriaToQuestions(existingTask.rating_criteria || [])
      setQuestions(loadedQuestions)
    }
    
    // Initialize for create-task mode
    if (mode === 'create-task') {
      setStudyId(propStudyId)
      setStudyTitle(propStudyTitle)
      setStudyStatus('draft')  // New tasks can only be created for draft studies
    }
  }, [existingTask, mode, propStudyId, propStudyTitle])

  const currentTaskConfig = getTaskTypeConfig(taskType)

  // Determine if artifacts can be edited (in create mode or draft status for edit)
  const canEditArtifacts = isTaskMode && (isCreateTaskMode || studyStatus === 'draft')

  // Fetch available artifacts for selection (using same endpoint as Artifact Library)
  const fetchAvailableArtifacts = useCallback(async () => {
    setLoadingArtifacts(true)
    try {
      // Fetch user's artifacts using /api/artifacts/all/ endpoint
      const response = await fetch(`${API}/api/artifacts/all/`, {
        headers: {
          'X-User-Id': getAuthToken(),
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      })
      
      if (response.ok) {
        const data = await response.json()
        // API returns { artifacts: [...] }
        const artifacts = Array.isArray(data?.artifacts) ? data.artifacts : 
                         Array.isArray(data) ? data : []
        setAvailableArtifacts(artifacts)
      } else {
        setAvailableArtifacts([])
      }

      // Fetch collections
      const collectionsResponse = await fetch(`${API}/api/collections/`, {
        headers: {
          'X-User-Id': getAuthToken(),
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      })

      if (collectionsResponse.ok) {
        const collectionsData = await collectionsResponse.json()
        // API returns { collections: [...] } or array
        const collections = Array.isArray(collectionsData?.collections) ? collectionsData.collections :
                           Array.isArray(collectionsData) ? collectionsData : []
        setArtifactCollections(collections)
      }
    } catch (err) {
      console.error('Error fetching artifacts:', err)
      setAvailableArtifacts([])
    } finally {
      setLoadingArtifacts(false)
    }
  }, [])

  // Open artifact selector
  const openArtifactSelector = () => {
    // Re-sync selected artifact IDs with current task artifacts
    const currentIds = new Set<number>(taskArtifacts.map(a => a.id))
    setSelectedArtifactIds(currentIds)
    setSelectedCollectionId(null) // Reset collection filter
    setArtifactTypeFilter('all') // Reset type filter
    setArtifactSearchQuery('') // Reset search
    fetchAvailableArtifacts()
    setShowArtifactSelector(true)
  }

  // Filter artifacts based on search and filters
  const filteredArtifacts = (availableArtifacts || []).filter(artifact => {
    if (!artifact) return false
    
    // Search in title, description, and tags
    const matchesSearch = !artifactSearchQuery || 
      artifact.title?.toLowerCase().includes(artifactSearchQuery.toLowerCase()) ||
      artifact.description?.toLowerCase().includes(artifactSearchQuery.toLowerCase()) ||
      (artifact.tags || []).some((tag: any) => 
        tag.tag_name?.toLowerCase().includes(artifactSearchQuery.toLowerCase())
      )
    
    const matchesType = artifactTypeFilter === 'all' || artifact.type === artifactTypeFilter
    
    return matchesSearch && matchesType
  })

  // Toggle artifact selection
  const toggleArtifactSelection = (artifactId: number) => {
    const newSelection = new Set(selectedArtifactIds)
    if (newSelection.has(artifactId)) {
      newSelection.delete(artifactId)
    } else {
      // Check max artifacts for task type
      const maxArtifacts = currentTaskConfig?.artifactCount.max || 2
      if (newSelection.size >= maxArtifacts) {
        addNotification(`Maximum ${maxArtifacts} artifacts allowed for this task type`, 'error')
        return
      }
      newSelection.add(artifactId)
    }
    setSelectedArtifactIds(newSelection)
  }

  // Apply artifact selection
  const applyArtifactSelection = () => {
    const selectedArtifacts = (availableArtifacts || []).filter(a => a && selectedArtifactIds.has(a.id))
    setTaskArtifacts(selectedArtifacts)
    setShowArtifactSelector(false)
  }

  // Remove artifact from selection
  const removeArtifact = (artifactId: number) => {
    setTaskArtifacts(prev => (prev || []).filter(a => a.id !== artifactId))
    setSelectedArtifactIds(prev => {
      const newSet = new Set(prev)
      newSet.delete(artifactId)
      return newSet
    })
  }

  // Handle task type change with artifact validation
  const handleTaskTypeChange = (newType: TaskType) => {
    const newConfig = TASK_TYPE_CONFIGS.find(c => c.value === newType)
    if (!newConfig) return

    const maxArtifacts = newConfig.artifactCount.max
    
    // Check if current artifacts exceed new max
    if (taskArtifacts.length > maxArtifacts) {
      // Trim artifacts to fit new max
      const trimmedArtifacts = taskArtifacts.slice(0, maxArtifacts)
      setTaskArtifacts(trimmedArtifacts)
      
      // Update selected IDs too
      const trimmedIds = new Set(trimmedArtifacts.map(a => a.id))
      setSelectedArtifactIds(trimmedIds)
      
      addNotification(`Artifacts trimmed to ${maxArtifacts} for ${newConfig.label} task type`, 'info')
    }
    
    setTaskType(newType)
  }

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
      // case 'annotation':
      //   newQuestion = { ...baseQuestion, type: 'annotation', annotation_hint: 'Highlight important sections' }
      //   break
      case 'annotation_h':
        newQuestion = { 
          ...baseQuestion, 
          type: 'annotation_h', 
          prompt: 'Highlight and comment on relevant sections',
          artifact_ids: taskArtifacts.map(a => a.id), // Default to all task artifacts
          validation: {
            min_highlights: 1,
            require_comments: true,
            allowed_colors: ['red', 'yellow', 'green', 'blue', 'purple'] as AnnotationColor[]
          },
          color_definitions: {}
        }
        break
      case 'code_edit':
        newQuestion = { 
          ...baseQuestion, 
          type: 'code_edit', 
          prompt: 'Edit and improve the code',
          artifact_ids: taskArtifacts.filter(a => {
            const ext = a.filename?.split('.').pop()?.toLowerCase() || '';
            const codeExts = ['py', 'java', 'js', 'jsx', 'ts', 'tsx', 'cpp', 'c', 'h', 'cs', 'go', 'rs', 'rb', 'php'];
            return codeExts.includes(ext);
          }).map(a => a.id),
          allow_line_comments: true,
          require_summary: false,
          min_changes: 0,
          max_changes: undefined
        }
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

  // Save task (for edit-task mode)
  const handleSaveTask = async () => {
    if (!templateName.trim()) {
      addNotification('Task title is required', 'error')
      return
    }

    if (!instructions.trim()) {
      addNotification('Instructions are required', 'error')
      return
    }

    if (!taskId) {
      addNotification('Task ID not found', 'error')
      return
    }

    // Derive evaluation method from questions
    const evaluationMethod = deriveEvaluationMethod(questions)

    // Map task type to backend format
    const taskTypeMapping: Record<string, string> = {
      'single': 'single',
      'side-by-side': 'side-by-side',
      'three-way': 'three-way'
    }

    // Map evaluation method to comparison mode for backend
    const comparisonModeMapping: Record<string, string> = {
      'multiple-choice': 'multiple-choice',
      'rating': 'rating',
      'mixed': 'custom'
    }

    const taskData: any = {
      title: templateName,
      description: templateDescription,
      taskType: taskTypeMapping[taskType] || taskType,
      comparisonMode: comparisonModeMapping[evaluationMethod] || evaluationMethod,
      instructions: instructions,
      timeLimit: timeLimitMinutes || 0,
      ratingScale: '1-5',
      ratingQuestions: questionsToRatingCriteria(questions)
    }

    // Include artifacts if they've been modified and we can edit them
    if (canEditArtifacts && taskArtifacts.length > 0) {
      taskData.artifacts = taskArtifacts.map(a => a.id)
    }

    setSaving(true)

    try {
      const response = await fetch(`${API}/api/evaluation-tasks/${taskId}/`, {
        method: 'PATCH',
        headers: {
          'X-User-Id': getAuthToken(),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(taskData)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.detail || 'Failed to save task')
      }

      const savedTask = await response.json()

      addNotification('Task updated successfully', 'success')

      if (onSaved) onSaved(savedTask)

    } catch (error: any) {
      addNotification(error.message || 'Failed to save task', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Create new task (for create-task mode)
  const handleCreateTask = async () => {
    if (!templateName.trim()) {
      addNotification('Task title is required', 'error')
      return
    }

    if (!instructions.trim()) {
      addNotification('Instructions are required', 'error')
      return
    }

    if (!studyId) {
      addNotification('Study ID is required', 'error')
      return
    }

    // Validate artifact count for task type
    const config = getTaskTypeConfig(taskType)
    if (config && taskArtifacts.length < config.artifactCount.min) {
      addNotification(`${config.label} requires at least ${config.artifactCount.min} artifact(s)`, 'error')
      return
    }
    if (config && taskArtifacts.length > config.artifactCount.max) {
      addNotification(`${config.label} allows at most ${config.artifactCount.max} artifacts`, 'error')
      return
    }

    // Derive evaluation method from questions
    const evaluationMethod = deriveEvaluationMethod(questions)

    // Map task type to backend format
    const taskTypeMapping: Record<string, string> = {
      'single': 'single',
      'side-by-side': 'side-by-side',
      'three-way': 'three-way'
    }

    // Map evaluation method to comparison mode for backend
    const comparisonModeMapping: Record<string, string> = {
      'multiple-choice': 'multiple-choice',
      'rating': 'rating',
      'mixed': 'custom'
    }

    const taskData: any = {
      study_id: studyId,
      title: templateName,
      description: templateDescription,
      taskType: taskTypeMapping[taskType] || taskType,
      comparisonMode: comparisonModeMapping[evaluationMethod] || evaluationMethod,
      instructions: instructions,
      timeLimit: timeLimitMinutes || 0,
      ratingScale: '1-5',
      ratingQuestions: questionsToRatingCriteria(questions),
      artifacts: taskArtifacts.map(a => a.id)
    }

    setSaving(true)

    try {
      const response = await fetch(`${API}/api/evaluation-tasks/`, {
        method: 'POST',
        headers: {
          'X-User-Id': getAuthToken(),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(taskData)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.detail || 'Failed to create task')
      }

      const createdTask = await response.json()

      addNotification('Task created successfully', 'success')

      if (onSaved) onSaved(createdTask)

    } catch (error: any) {
      addNotification(error.message || 'Failed to create task', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Unified save handler
  const handleSave = () => {
    if (isCreateTaskMode) {
      handleCreateTask()
    } else if (isTaskMode) {
      handleSaveTask()
    } else {
      handleSaveTemplate()
    }
  }

  // Render question editor
  const renderQuestionEditor = (question: TemplateQuestion) => {
    const isEditing = editingQuestionId === question.id

    return (
      <div
        key={question.id}
        style={{
          background: isEditing ? 'var(--primary-bg)' : 'var(--panel-bg)',
          border: isEditing ? '2px solid var(--primary)' : '1px solid var(--border)',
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
            background: isEditing ? 'var(--info-bg)' : 'transparent'
          }}
          onClick={() => setEditingQuestionId(isEditing ? null : question.id)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '20px' }}>
              {question.type === 'rating' && '⭐'}
              {question.type === 'multiple_choice' && '🔘'}
              {question.type === 'annotation' && '✏️'}
              {question.type === 'annotation_h' && '🎨'}
              {question.type === 'code_edit' && '💻'}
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
                background: 'var(--danger-bg)',
                color: 'var(--danger)',
                border: '1px solid var(--danger-border)',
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
                  border: '1px solid var(--disabled-bg)',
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
                    border: '1px solid var(--disabled-bg)',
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
                      border: '1px solid var(--disabled-bg)',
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
                      border: '1px solid var(--disabled-bg)',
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
                        border: '1px solid var(--disabled-bg)',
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
                        background: 'var(--danger-bg)',
                        color: 'var(--danger)',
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
                    background: 'var(--hover-bg)',
                    border: '1px solid var(--disabled-bg)',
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
                    border: '1px solid var(--disabled-bg)',
                    borderRadius: '6px',
                    fontSize: '14px'
                  }}
                />
              </div>
            )}

            {question.type === 'annotation_h' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Color Palette Info */}
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', fontSize: '13px' }}>
                    🎨 Highlight Colors
                  </label>
                  <div style={{ 
                    display: 'flex', 
                    flexWrap: 'wrap', 
                    gap: '8px',
                    padding: '12px',
                    background: 'var(--bg)',
                    borderRadius: '8px',
                    border: '1px solid var(--border)'
                  }}>
                    {Object.entries(ANNOTATION_COLORS).map(([color, info]) => {
                      const q = question as AnnotationHQuestion
                      const allowedColors = q.validation?.allowed_colors || ['red', 'yellow', 'green', 'blue', 'purple']
                      const isAllowed = allowedColors.includes(color as AnnotationColor)
                      return (
                        <label 
                          key={color}
                          style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '6px',
                            padding: '6px 10px',
                            background: isAllowed ? `${info.hex}20` : 'var(--disabled-bg)',
                            border: `2px solid ${isAllowed ? info.hex : 'var(--border)'}`,
                            borderRadius: '6px',
                            cursor: 'pointer',
                            opacity: isAllowed ? 1 : 0.5
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isAllowed}
                            onChange={(e) => {
                              const currentAllowed = q.validation?.allowed_colors || ['red', 'yellow', 'green', 'blue', 'purple']
                              const newAllowed = e.target.checked
                                ? [...currentAllowed, color as AnnotationColor]
                                : currentAllowed.filter(c => c !== color)
                              updateQuestion(question.id, {
                                validation: { ...q.validation, allowed_colors: newAllowed }
                              })
                            }}
                            style={{ width: '14px', height: '14px' }}
                          />
                          <span style={{ 
                            width: '12px', 
                            height: '12px', 
                            background: info.hex, 
                            borderRadius: '3px',
                            display: 'inline-block'
                          }} />
                          <span style={{ fontSize: '12px', fontWeight: '500' }}>{info.label}</span>
                        </label>
                      )
                    })}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '6px' }}>
                    Select which colors participants can use for highlighting
                  </div>
                </div>

                {/* Validation Settings */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                      Min Highlights
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={(question as AnnotationHQuestion).validation?.min_highlights || 0}
                      onChange={(e) => {
                        const q = question as AnnotationHQuestion
                        updateQuestion(question.id, {
                          validation: { ...q.validation, min_highlights: parseInt(e.target.value) || 0 }
                        })
                      }}
                      style={{
                        width: '100%',
                        padding: '8px',
                        border: '1px solid var(--disabled-bg)',
                        borderRadius: '6px',
                        fontSize: '14px'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                      Max Highlights (0 = unlimited)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={(question as AnnotationHQuestion).validation?.max_highlights || 0}
                      onChange={(e) => {
                        const q = question as AnnotationHQuestion
                        updateQuestion(question.id, {
                          validation: { ...q.validation, max_highlights: parseInt(e.target.value) || 0 }
                        })
                      }}
                      style={{
                        width: '100%',
                        padding: '8px',
                        border: '1px solid var(--disabled-bg)',
                        borderRadius: '6px',
                        fontSize: '14px'
                      }}
                    />
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    checked={(question as AnnotationHQuestion).validation?.require_comments !== false}
                    onChange={(e) => {
                      const q = question as AnnotationHQuestion
                      updateQuestion(question.id, {
                        validation: { ...q.validation, require_comments: e.target.checked }
                      })
                    }}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '13px' }}>Require comments on each highlight</span>
                </label>

                {/* Custom Color Definitions */}
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', fontSize: '13px' }}>
                    📝 Custom Color Meanings (Optional)
                  </label>
                  <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '8px' }}>
                    Override default color meanings for this question
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {Object.entries(ANNOTATION_COLORS).map(([color, info]) => {
                      const q = question as AnnotationHQuestion
                      const allowedColors = q.validation?.allowed_colors || ['red', 'yellow', 'green', 'blue', 'purple']
                      if (!allowedColors.includes(color as AnnotationColor)) return null
                      return (
                        <div key={color} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ 
                            width: '16px', 
                            height: '16px', 
                            background: info.hex, 
                            borderRadius: '4px',
                            flexShrink: 0
                          }} />
                          <input
                            type="text"
                            value={q.color_definitions?.[color as AnnotationColor] || ''}
                            onChange={(e) => {
                              updateQuestion(question.id, {
                                color_definitions: { ...q.color_definitions, [color]: e.target.value }
                              })
                            }}
                            placeholder={info.description}
                            style={{
                              flex: 1,
                              padding: '6px 10px',
                              border: '1px solid var(--disabled-bg)',
                              borderRadius: '6px',
                              fontSize: '13px'
                            }}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Preview Box */}
                <div style={{
                  padding: '16px',
                  background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%)',
                  borderRadius: '8px',
                  border: '2px dashed var(--primary)'
                }}>
                  <div style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '8px' }}>
                    💡 Participants will see a file-type-aware annotation interface:
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '12px', color: 'var(--text)' }}>
                    <li><strong>PDF files:</strong> Adobe-like text highlighting with comment popups</li>
                    <li><strong>Code files:</strong> IDE-like line/block selection with syntax highlighting</li>
                    <li><strong>Text files:</strong> Rich text selection with inline comments</li>
                    <li><strong>Images:</strong> Region selection with comment pins</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Code Edit Question Editor */}
            {question.type === 'code_edit' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Line Comments Toggle */}
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={(question as CodeEditQuestion).allow_line_comments !== false}
                    onChange={(e) => updateQuestion(question.id, { allow_line_comments: e.target.checked })}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '13px' }}>Allow inline comments on code lines</span>
                </label>

                {/* Require Summary Toggle */}
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={(question as CodeEditQuestion).require_summary === true}
                    onChange={(e) => updateQuestion(question.id, { require_summary: e.target.checked })}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '13px' }}>Require edit summary before submission</span>
                </label>

                {/* Minimum Changes */}
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                    Minimum Changes (0 = no minimum)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={(question as CodeEditQuestion).min_changes || 0}
                    onChange={(e) => updateQuestion(question.id, { min_changes: parseInt(e.target.value) || 0 })}
                    style={{
                      width: '100px',
                      padding: '8px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '6px',
                      fontSize: '14px'
                    }}
                  />
                </div>

                {/* Preview Box */}
                <div style={{
                  padding: '16px',
                  background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%)',
                  borderRadius: '8px',
                  border: '2px dashed var(--success)'
                }}>
                  <div style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '8px' }}>
                    💻 Participants will be able to:
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '12px', color: 'var(--text)' }}>
                    <li>Edit code directly in an IDE-like editor with syntax highlighting</li>
                    <li>See their changes in a diff view (lines added/removed)</li>
                    <li>Add inline comments explaining their changes</li>
                    <li>Reviewers will see the exact edits with diff highlighting</li>
                  </ul>
                </div>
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
                    border: '1px solid var(--disabled-bg)',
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

    // For task mode, use real artifact filenames for placeholder substitution
    const substitutePreviewPlaceholders = (text: string) => {
      let result = text
      if (isTaskMode && taskArtifacts.length > 0) {
        taskArtifacts.forEach((artifact, i) => {
          const filename = artifact.filename || artifact.title || `Artifact ${i + 1}`
          result = result.replace(new RegExp(`\\{artifact${i + 1}\\}`, 'g'), `<strong style="color: var(--primary);">${filename}</strong>`)
          result = result.replace(new RegExp(`\\{artifact_${i + 1}\\}`, 'g'), `<strong style="color: var(--primary);">${filename}</strong>`)
        })
      } else {
        Object.entries(placeholderArtifacts).forEach(([key, value]) => {
          result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), `<strong>${value}</strong>`)
          result = result.replace(new RegExp(`\\{${key.replace('artifact', 'artifact_')}\\}`, 'g'), `<strong>${value}</strong>`)
        })
      }
      return result
    }

    return (
      <div style={{
        background: 'linear-gradient(180deg, var(--bg) 0%, var(--bg) 100%)',
        borderRadius: '12px',
        border: '1px solid var(--border)',
        overflow: 'hidden'
      }}>
        {/* Preview Header */}
        <div style={{
          padding: '16px 20px',
          background: isTaskMode ? 'linear-gradient(135deg, var(--purple) 0%, var(--indigo) 100%)' : 'var(--bg)',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <span style={{ fontSize: '20px', color: 'var(--panel-bg)' }}>{isTaskMode ? '📋' : '👁️'}</span>
          <div>
            <div style={{ fontWeight: '600', fontSize: '15px', color: 'var(--text)' }}>
              {isTaskMode ? 'Task Preview' : 'Participant Preview'}
            </div>
            <div style={{ fontSize: '12px', opacity: 0.8, color: 'var(--text)' }}>
              {isTaskMode ? 'Preview with actual artifacts' : 'How participants will see this task'}
            </div>
          </div>
        </div>

        {/* Artifact Preview Area */}
        <div style={{ padding: '20px' }}>
          {/* Artifact Section Header with Edit Button */}
          {isTaskMode && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px'
            }}>
              <div style={{ 
                fontWeight: '600', 
                color: 'var(--text-secondary)', 
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <span>📎</span>
                Artifacts ({taskArtifacts.length}/{currentTaskConfig?.artifactCount.max || 2})
                {!canEditArtifacts && studyStatus !== 'draft' && (
                  <span style={{
                    fontSize: '11px',
                    background: 'var(--warning-bg)',
                    color: 'var(--warning-text)',
                    padding: '2px 8px',
                    borderRadius: '4px'
                  }}>
                    🔒 Locked (Study: {studyStatus})
                  </span>
                )}
              </div>
              {canEditArtifacts && (
                <button
                  onClick={openArtifactSelector}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    background: 'linear-gradient(135deg, var(--purple) 0%, var(--indigo) 100%)',
                    color: 'var(--text)',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '13px',
                    fontWeight: '500',
                    cursor: 'pointer'
                  }}
                >
                  <span>+</span> Edit Artifacts
                </button>
              )}
            </div>
          )}

          {/* Show real artifacts in task mode */}
          {isTaskMode && taskArtifacts.length > 0 ? (
            <div style={{ marginBottom: '20px' }}>
              {/* Artifacts with individual remove buttons */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.min(taskArtifacts.length, currentTaskConfig?.artifactCount.max || 2)}, 1fr)`,
                gap: '12px',
                marginBottom: canEditArtifacts && taskArtifacts.length < (currentTaskConfig?.artifactCount.max || 2) ? '12px' : '0'
              }}>
                {taskArtifacts.map((artifact, idx) => (
                  <div key={artifact.id} style={{ position: 'relative' }}>
                    {/* Remove button on top of each artifact when editable - glass design */}
                    {canEditArtifacts && (
                      <button
                        onClick={() => removeArtifact(artifact.id)}
                        title={`Remove ${artifact.title}`}
                        style={{
                          position: 'absolute',
                          top: '8px',
                          right: '8px',
                          zIndex: 10,
                          background: 'rgba(255, 255, 255, 0.25)',
                          backdropFilter: 'blur(12px)',
                          WebkitBackdropFilter: 'blur(12px)',
                          color: 'var(--danger)',
                          border: '1px solid rgba(220, 38, 38, 0.3)',
                          borderRadius: '50%',
                          width: '28px',
                          height: '28px',
                          fontSize: '14px',
                          fontWeight: '600',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 4px 16px rgba(0,0,0,0.15), inset 0 1px 0 rgba(255,255,255,0.3)',
                          transition: 'all 0.2s ease'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(220, 38, 38, 0.85)';
                          e.currentTarget.style.color = 'white';
                          e.currentTarget.style.transform = 'scale(1.1)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.25)';
                          e.currentTarget.style.color = 'var(--danger)';
                          e.currentTarget.style.transform = 'scale(1)';
                        }}
                      >
                        ✕
                      </button>
                    )}
                    {/* Single artifact viewer */}
                    <ArtifactGridViewer
                      artifacts={[artifact]}
                      taskType="single_artifact"
                      compact={false}
                      height="280px"
                    />
                    {/* Artifact title below */}
                    <div style={{
                      marginTop: '6px',
                      padding: '4px 8px',
                      background: 'var(--bg)',
                      borderRadius: '4px',
                      fontSize: '11px',
                      color: 'var(--muted)',
                      textAlign: 'center',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {artifact.title || artifact.filename || `Artifact ${idx + 1}`}
                    </div>
                  </div>
                ))}
              </div>
              
              {/* Add more artifacts button when below max */}
              {canEditArtifacts && taskArtifacts.length < (currentTaskConfig?.artifactCount.max || 2) && (
                <div style={{
                  marginTop: '12px',
                  textAlign: 'center'
                }}>
                  <button
                    onClick={openArtifactSelector}
                    style={{
                      padding: '8px 16px',
                      background: 'var(--panel-bg)',
                      border: '2px dashed var(--disabled-bg)',
                      borderRadius: '8px',
                      color: 'var(--muted)',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <span style={{ fontSize: '16px' }}>+</span>
                    Add More Artifacts ({taskArtifacts.length}/{currentTaskConfig?.artifactCount.max || 2})
                  </button>
                </div>
              )}
            </div>
          ) : isTaskMode ? (
            <div
              onClick={canEditArtifacts ? openArtifactSelector : undefined}
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${currentTaskConfig?.artifactCount.max || 2}, 1fr)`,
                gap: '12px',
                marginBottom: '20px'
              }}
            >
              {Array.from({ length: currentTaskConfig?.artifactCount.max || 2 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    background: 'var(--panel-bg)',
                    border: '2px dashed var(--disabled-bg)',
                    borderRadius: '8px',
                    padding: '32px 16px',
                    textAlign: 'center',
                    cursor: canEditArtifacts ? 'pointer' : 'default',
                    transition: 'all 0.2s'
                  }}
                >
                  <div style={{ fontSize: '32px', marginBottom: '8px' }}>
                    {canEditArtifacts ? '+' : '📄'}
                  </div>
                  <div style={{ fontWeight: '600', color: 'var(--text-secondary)', fontSize: '14px' }}>
                    {canEditArtifacts ? 'Add Artifact' : `{artifact${i + 1}}`}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                    {canEditArtifacts ? 'Click to select' : 'No artifact assigned'}
                  </div>
                </div>
              ))}
            </div>
          ) : (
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
                    background: 'var(--panel-bg)',
                    border: '2px dashed var(--disabled-bg)',
                    borderRadius: '8px',
                    padding: '32px 16px',
                    textAlign: 'center'
                  }}
                >
                  <div style={{ fontSize: '32px', marginBottom: '8px' }}>📄</div>
                  <div style={{ fontWeight: '600', color: 'var(--text-secondary)', fontSize: '14px' }}>
                    {`{artifact${i + 1}}`}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                    Artifact preview area
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Instructions */}
          {instructions && (
            <div style={{
              background: 'var(--panel-bg)',
              padding: '16px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              marginBottom: '20px'
            }}>
              <div style={{ fontWeight: '600', marginBottom: '8px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                📋 Instructions
              </div>
              <div
                style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: '1.6' }}
                dangerouslySetInnerHTML={{ __html: substitutePreviewPlaceholders(instructions) }}
              />
            </div>
          )}

          {/* Questions Preview */}
          {questions.length > 0 && (
            <div>
              <div style={{ fontWeight: '600', marginBottom: '12px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                ❓ Questions ({questions.length})
              </div>

              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  style={{
                    background: 'var(--panel-bg)',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    marginBottom: '12px'
                  }}
                >
                  <div style={{ fontWeight: '500', marginBottom: '12px', color: 'var(--text)' }}>
                    {idx + 1}. <span dangerouslySetInnerHTML={{ __html: substitutePreviewPlaceholders(q.prompt || 'Untitled question') }} />
                    {q.is_required && <span style={{ color: 'var(--danger)' }}> *</span>}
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
                            border: '2px solid var(--disabled-bg)',
                            background: 'var(--bg)',
                            cursor: 'default',
                            fontWeight: '600',
                            color: 'var(--muted)'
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
                          <span style={{ color: 'var(--text-secondary)' }}>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {q.type === 'annotation' && (
                    <div style={{
                      padding: '12px',
                      background: 'var(--warning-bg)',
                      borderRadius: '6px',
                      fontSize: '13px',
                      color: 'var(--warning-text)'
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
                        border: '1px solid var(--disabled-bg)',
                        borderRadius: '6px',
                        background: 'var(--bg)',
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
              color: 'var(--muted)',
              background: 'var(--panel-bg)',
              borderRadius: '8px',
              border: '1px dashed var(--disabled-bg)'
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

  // Get header title based on mode
  const getHeaderTitle = () => {
    if (isCreateTaskMode) return '➕ Create New Task'
    if (isTaskMode) return '✏️ Edit Task'
    if (mode === 'edit') return '✏️ Edit Template'
    return '✨ Create New Template'
  }

  // Get header subtitle based on mode
  const getHeaderSubtitle = () => {
    if (isCreateTaskMode) return `Create a new evaluation task${studyTitle ? ` for "${studyTitle}"` : ''}`
    if (isTaskMode) return 'Modify task settings, instructions, and questions'
    return 'Build an evaluation template with rich question types'
  }

  // Get save button text based on mode
  const getSaveButtonText = () => {
    if (saving) return '💾 Saving...'
    if (isCreateTaskMode) return '✨ Create Task'
    if (isTaskMode) return '💾 Update Task'
    if (mode === 'edit') return '💾 Update Template'
    return '💾 Save Template'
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
            {getHeaderTitle()}
          </h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '14px' }}>
            {getHeaderSubtitle()}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={() => setShowPreview(!showPreview)}
            style={{
              padding: '10px 16px',
              background: showPreview ? 'var(--info-bg)' : 'transparent',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '500',
              fontSize: '14px',
              color: showPreview ? 'var(--primary-text)' : 'var(--text)'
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
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: '10px 24px',
              background: isTaskMode 
                ? 'linear-gradient(135deg, var(--success) 0%, var(--success) 100%)' 
                : 'linear-gradient(135deg, var(--purple) 0%, var(--indigo) 100%)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '14px',
              opacity: saving ? 0.7 : 1
            }}
          >
            {getSaveButtonText()}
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
              {isTaskMode ? '📋 Task Information' : '📋 Template Information'}
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  {isTaskMode ? 'Task Title *' : 'Template Name *'}
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g., Code Quality Comparison"
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid var(--disabled-bg)',
                    borderRadius: '6px',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '13px' }}>
                  Task Type {isTaskMode && !canEditArtifacts && (
                    <span style={{ fontSize: '11px', color: 'var(--warning-text)', background: 'var(--warning-bg)', padding: '2px 6px', borderRadius: '4px', marginLeft: '8px' }}>
                      🔒 Locked
                    </span>
                  )}
                </label>
                <select
                  value={taskType}
                  onChange={(e) => handleTaskTypeChange(e.target.value as TaskType)}
                  disabled={isTaskMode && !canEditArtifacts}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid var(--disabled-bg)',
                    borderRadius: '6px',
                    fontSize: '14px',
                    background: (isTaskMode && !canEditArtifacts) ? 'var(--hover-bg)' : 'var(--bg)',
                    cursor: (isTaskMode && !canEditArtifacts) ? 'not-allowed' : 'pointer'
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
                  border: '1px solid var(--disabled-bg)',
                  borderRadius: '6px',
                  fontSize: '14px',
                  resize: 'vertical'
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '24px', marginTop: '16px', flexWrap: 'wrap' }}>
              {/* Only show Public option for templates, not tasks */}
              {!isTaskMode && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '13px' }}>🌐 Public template</span>
                </label>
              )}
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
                  border: '1px solid var(--disabled-bg)',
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
              background: 'var(--warning-bg)',
              borderRadius: '8px',
              marginBottom: '12px',
              fontSize: '13px',
              color: 'var(--warning-text)'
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
                border: '1px solid var(--disabled-bg)',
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
                // { type: 'annotation' as const, icon: '✏️', label: 'Basic Annotation' },
                { type: 'annotation_h' as const, icon: '🎨', label: 'Highlight & Comment' },
                { type: 'code_edit' as const, icon: '💻', label: 'Code Edit' },
                { type: 'text' as const, icon: '📝', label: 'Free Text' }
              ].map(({ type, icon, label }) => (
                <button
                  key={type}
                  onClick={() => addQuestion(type)}
                  style={{
                    padding: '10px 16px',
                    background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                    border: '1px solid var(--cyan)',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: '500',
                    color: 'var(--info-text)',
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
                color: 'var(--muted)',
                background: 'var(--bg)',
                borderRadius: '8px',
                border: '2px dashed var(--border)'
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

      {/* Artifact Selector Modal - Matching Artifact Library Design */}
      {showArtifactSelector && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 2000
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: '16px',
            width: '95%',
            maxWidth: '1200px',
            height: '85vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
          }}>
            {/* Modal Header with Study Info */}
            <div style={{
              padding: '16px 24px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)'
            }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '600', color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  📎 Select Artifacts
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '6px' }}>
                  <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                    Task: <strong>{templateName || 'Untitled Task'}</strong>
                  </span>
                  {studyTitle && (
                    <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                      Study: <strong>{studyTitle}</strong>
                    </span>
                  )}
                  <span style={{
                    fontSize: '11px',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontWeight: '500',
                    background: studyStatus === 'draft' ? 'var(--success-bg)' : 'var(--warning-bg)',
                    color: studyStatus === 'draft' ? 'var(--success-text)' : 'var(--warning-text)'
                  }}>
                    {studyStatus === 'draft' ? '✏️ Draft' : `🔒 ${studyStatus}`}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowArtifactSelector(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '28px',
                  cursor: 'pointer',
                  color: 'var(--muted)',
                  lineHeight: 1
                }}
              >
                ×
              </button>
            </div>

            {/* Main Content with Sidebar */}
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              {/* Collections Sidebar */}
              <div style={{
                width: '220px',
                borderRight: '1px solid var(--border)',
                background: 'var(--bg)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}>
                <div style={{ padding: '16px', fontWeight: '600', fontSize: '13px', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>
                  COLLECTIONS
                </div>
                <div style={{ flex: 1, overflow: 'auto', padding: '8px' }}>
                  {/* All Artifacts */}
                  <div
                    onClick={() => setSelectedCollectionId(null)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '4px',
                      background: selectedCollectionId === null ? 'var(--primary)' : 'transparent',
                      color: selectedCollectionId === null ? 'var(--text-secondary)' : 'var(--text-secondary)'
                    }}
                  >
                    <span>🟡</span>
                    <span style={{ fontWeight: '500', fontSize: '14px' }}>All Artifacts</span>
                  </div>

                  {/* Collection list */}
                  {artifactCollections.map(col => (
                    <div
                      key={col.id}
                      onClick={() => setSelectedCollectionId(col.id)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '4px',
                        background: selectedCollectionId === col.id ? 'var(--primary)' : 'transparent',
                        color: selectedCollectionId === col.id ? 'var(--text-secondary)' : 'var(--text-secondary)'
                      }}
                    >
                      <span>📁</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ 
                          fontWeight: '500', 
                          fontSize: '13px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {col.name}
                        </div>
                        {col.artifact_count !== undefined && (
                          <div style={{ fontSize: '11px', opacity: 0.7 }}>
                            {col.artifact_count} items
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Main Artifacts Area */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Stats Row */}
                <div style={{
                  padding: '16px 20px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  gap: '24px'
                }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--primary)' }}>
                      {availableArtifacts.length}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Total Artifacts</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--success)' }}>
                      {selectedArtifactIds.size}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Selected</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--purple)' }}>
                      {currentTaskConfig?.artifactCount.max || 2}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Max Allowed</div>
                  </div>
                </div>

                {/* Search and Filters */}
                <div style={{
                  padding: '12px 20px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center'
                }}>
                  <input
                    type="text"
                    placeholder="Search artifacts by name..."
                    value={artifactSearchQuery}
                    onChange={(e) => setArtifactSearchQuery(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '8px',
                      fontSize: '14px'
                    }}
                  />
                  <select
                    value={artifactTypeFilter}
                    onChange={(e) => setArtifactTypeFilter(e.target.value)}
                    style={{
                      padding: '10px 14px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '8px',
                      fontSize: '14px',
                      background: 'var(--panel-bg)',
                      minWidth: '130px'
                    }}
                  >
                    <option value="all">All Types</option>
                    <option value="source_code">Source Code</option>
                    <option value="requirements_doc">Requirements Doc</option>
                    <option value="test_case">Test Case</option>
                    <option value="uml_diagram">UML Diagram</option>
                    <option value="code">Code</option>
                    <option value="image">Image</option>
                    <option value="pdf">PDF</option>
                    <option value="text">Text</option>
                  </select>
                  <button
                    onClick={() => {
                      setArtifactSearchQuery('')
                      setArtifactTypeFilter('all')
                      setSelectedCollectionId(null)
                    }}
                    style={{
                      padding: '10px 16px',
                      background: 'var(--primary)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '13px',
                      fontWeight: '500',
                      cursor: 'pointer'
                    }}
                  >
                    Clear All
                  </button>
                </div>

                {/* Artifacts Grid */}
                <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>
                  {loadingArtifacts ? (
                    <div style={{ textAlign: 'center', padding: '60px', color: 'var(--muted)' }}>
                      <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                      Loading artifacts...
                    </div>
                  ) : filteredArtifacts.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '60px', color: 'var(--muted)' }}>
                      <div style={{ fontSize: '48px', marginBottom: '12px' }}>📂</div>
                      <div style={{ fontSize: '16px', fontWeight: '500' }}>No artifacts found</div>
                      <div style={{ fontSize: '13px', marginTop: '4px' }}>
                        Try adjusting your search or filters
                      </div>
                    </div>
                  ) : (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                      gap: '16px'
                    }}>
                      {filteredArtifacts.map(artifact => {
                        const isSelected = selectedArtifactIds.has(artifact.id)
                        const isMaxReached = selectedArtifactIds.size >= (currentTaskConfig?.artifactCount.max || 2)
                        const canSelect = !isMaxReached || isSelected
                        
                        return (
                          <div
                            key={artifact.id}
                            onClick={() => canSelect && toggleArtifactSelection(artifact.id)}
                            style={{
                              background: isSelected ? 'var(--primary-bg)' : 'var(--bg)',
                              border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border)',
                              borderRadius: '12px',
                              padding: '16px',
                              cursor: canSelect ? 'pointer' : 'not-allowed',
                              opacity: canSelect ? 1 : 0.5,
                              transition: 'all 0.15s'
                            }}
                          >
                            {/* Header with checkbox and title */}
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
                              <div style={{
                                width: '20px',
                                height: '20px',
                                border: isSelected ? 'none' : '2px solid var(--disabled-bg)',
                                borderRadius: '4px',
                                background: isSelected ? 'var(--primary)' : 'var(--panel-bg)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                marginTop: '2px'
                              }}>
                                {isSelected && <span style={{ color: 'white', fontSize: '12px' }}>✓</span>}
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{
                                  fontWeight: '600',
                                  fontSize: '14px',
                                  color: 'var(--text)',
                                  marginBottom: '4px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap'
                                }}>
                                  {artifact.title || 'Untitled'}
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                                  {artifact.description?.substring(0, 50) || 'No description'}
                                  {artifact.description?.length > 50 ? '...' : ''}
                                </div>
                              </div>
                            </div>

                            {/* Tags */}
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                              {/* Type tag */}
                              <span style={{
                                fontSize: '10px',
                                padding: '3px 8px',
                                borderRadius: '4px',
                                fontWeight: '500',
                                background: artifact.type === 'source_code' || artifact.type === 'code' ? 'var(--purple-bg)' : 
                                           artifact.type === 'requirements_doc' || artifact.type === 'pdf' ? 'var(--danger-border)' :
                                           artifact.type === 'image' ? 'var(--pink-bg)' :
                                           artifact.type === 'uml_diagram' ? 'var(--primary-border)' : 'var(--info-bg)',
                                color: artifact.type === 'source_code' || artifact.type === 'code' ? 'var(--purple-text)' :
                                       artifact.type === 'requirements_doc' || artifact.type === 'pdf' ? 'var(--danger)' :
                                       artifact.type === 'image' ? 'var(--pink-text)' :
                                       artifact.type === 'uml_diagram' ? 'var(--indigo)' : 'var(--info-text)'
                              }}>
                                {artifact.type?.replace('_', ' ') || 'file'}
                              </span>

                              {/* Generation method tag */}
                              {artifact.generation_method && (
                                <span style={{
                                  fontSize: '10px',
                                  padding: '3px 8px',
                                  borderRadius: '4px',
                                  fontWeight: '500',
                                  background: artifact.generation_method === 'human' ? 'var(--warning-border)' : 'var(--success-bg)',
                                  color: artifact.generation_method === 'human' ? 'var(--warning-text)' : 'var(--success-text)'
                                }}>
                                  {artifact.generation_method === 'human' ? '👤 Human' : '🤖 AI'}
                                </span>
                              )}

                              {/* Additional tags */}
                              {(artifact.tags || []).slice(0, 2).map((tag: any, idx: number) => (
                                <span key={idx} style={{
                                  fontSize: '10px',
                                  padding: '3px 8px',
                                  borderRadius: '4px',
                                  background: 'var(--purple-bg)',
                                  color: 'var(--indigo)'
                                }}>
                                  {tag.tag_name}
                                </span>
                              ))}
                            </div>

                            {/* File size */}
                            {artifact.file_size && (
                              <div style={{ fontSize: '11px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <span>📄</span>
                                {(artifact.file_size / 1024).toFixed(1)} KB
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg)'
            }}>
              <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--primary)' }}>{selectedArtifactIds.size}</strong> of <strong>{currentTaskConfig?.artifactCount.max || 2}</strong> artifacts selected
                {selectedArtifactIds.size > 0 && (
                  <button
                    onClick={() => setSelectedArtifactIds(new Set())}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--danger)',
                      fontSize: '13px',
                      cursor: 'pointer',
                      marginLeft: '12px'
                    }}
                  >
                    Clear Selection
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  onClick={() => setShowArtifactSelector(false)}
                  style={{
                    padding: '10px 24px',
                    background: 'var(--panel-bg)',
                    border: '1px solid var(--disabled-bg)',
                    borderRadius: '8px',
                    fontSize: '14px',
                    fontWeight: '500',
                    cursor: 'pointer',
                    color: 'var(--text-secondary)'
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={applyArtifactSelection}
                  disabled={selectedArtifactIds.size === 0}
                  style={{
                    padding: '10px 24px',
                    background: selectedArtifactIds.size > 0 
                      ? 'linear-gradient(135deg, var(--purple) 0%, var(--indigo) 100%)'
                      : 'var(--border)',
                    border: '3px solid var(--primary)',
                    borderRadius: '8px',
                    fontSize: '14px',
                    fontWeight: '500',
                    cursor: selectedArtifactIds.size > 0 ? 'pointer' : 'not-allowed',
                    color: selectedArtifactIds.size > 0 ? 'var(--text)' : 'var(--muted)'
                  }}
                >
                  Apply Selection ({selectedArtifactIds.size})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
