import React, { useState, useEffect } from 'react'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
}

type TaskTemplate = {
  id: number
  name: string
  description: string
  task_type: string
  evaluation_method: string
  instructions_template: string
  usage_count: number
  is_owner: boolean
  creator_name: string
}

type BulkCreationResult = {
  bulk_creation_id: number
  collection_id: number
  collection_name: string
  total_artifacts: number
  total_csv_rows: number
  successful_tasks: number
  failed_tasks: number
  errors: Array<{ row: number, error: string }>
  csv_summary: {
    total_rows: number
    unique_artifacts: number
    task_type: string
  }
}

type Props = {
  studyId: number | null
  studies?: any[]
  onComplete?: (result: BulkCreationResult) => void
  onCancel?: () => void
}

export default function BulkTaskCreationWizard({ studyId, studies, onComplete, onCancel }: Props) {
  const { addNotification } = useNotification()

  // Wizard steps
  const [currentStep, setCurrentStep] = useState(1)

  // Study selection
  const [internalStudyId, setInternalStudyId] = useState<number | null>(studyId)

  useEffect(() => {
    if (studyId !== null) {
      setInternalStudyId(studyId)
    }
  }, [studyId])

  // Step 1: Template selection
  const [templates, setTemplates] = useState<TaskTemplate[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null)
  const [loadingTemplates, setLoadingTemplates] = useState(false)

  // Step 2: File uploads
  const [zipFile, setZipFile] = useState<File | null>(null)
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [collectionName, setCollectionName] = useState('')

  // Step 3: Processing
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [result, setResult] = useState<BulkCreationResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Load templates
  useEffect(() => {
    loadTemplates()
  }, [])

  const loadTemplates = async () => {
    setLoadingTemplates(true)
    try {
      const response = await fetch(`${API}/api/task-templates/`, {
        headers: {
          'Authorization': `Bearer ${getAuthToken()}`
        },
        credentials: 'include'
      })

      if (!response.ok) {
        throw new Error('Failed to load templates')
      }

      const data = await response.json()
      setTemplates(data)
    } catch (error: any) {
      addNotification(error.message || 'Failed to load templates', 'error')
    } finally {
      setLoadingTemplates(false)
    }
  }

  const selectedTemplate = templates.find(t => t.id === selectedTemplateId)

  const handleZipFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (!file.name.endsWith('.zip')) {
        addNotification('Please select a ZIP file', 'error')
        return
      }
      setZipFile(file)
    }
  }

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (!file.name.endsWith('.csv')) {
        addNotification('Please select a CSV file', 'error')
        return
      }
      setCsvFile(file)
    }
  }

  const canProceedToStep2 = selectedTemplateId !== null && internalStudyId !== null
  const canProceedToStep3 = zipFile !== null && csvFile !== null

  const handleSubmit = async () => {
    if (!selectedTemplateId || !zipFile || !csvFile || !internalStudyId) {
      addNotification('Please select a study, template and upload both ZIP and CSV files', 'error')
      return
    }

    setUploading(true)
    setUploadProgress(0)
    setError(null)

    try {
      const formData = new FormData()
      formData.append('zip_file', zipFile)
      formData.append('csv_file', csvFile)
      formData.append('template_id', selectedTemplateId.toString())
      if (collectionName.trim()) {
        formData.append('collection_name', collectionName.trim())
      }

      // Simulate progress (since we can't track actual upload progress easily)
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + 10, 90))
      }, 500)

      const response = await fetch(`${API}/api/studies/${internalStudyId}/bulk-tasks/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getAuthToken()}`
        },
        credentials: 'include',
        body: formData
      })

      clearInterval(progressInterval)
      setUploadProgress(100)

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.detail || 'Failed to create bulk tasks')
      }

      const resultData = await response.json()
      setResult(resultData)
      setCurrentStep(4) // Move to results step

      addNotification(
        `Successfully created ${resultData.successful_tasks} tasks!`,
        'success'
      )

      if (onComplete) {
        onComplete(resultData)
      }

    } catch (error: any) {
      setError(error.message || 'Failed to create bulk tasks')
      addNotification(error.message || 'Failed to create bulk tasks', 'error')
    } finally {
      setUploading(false)
    }
  }

  const downloadCsvTemplate = () => {
    if (!selectedTemplate) return

    const taskType = selectedTemplate.task_type

    // Generate simplified CSV template (only artifact filenames)
    let csvContent = ''

    if (taskType === 'side_by_side') {
      csvContent = 'example1.java,example2.java\nexample3.cpp,example4.cpp\n'
    } else if (taskType === 'three_way') {
      csvContent = 'example1.java,example2.java,example3.java\nexample4.cpp,example5.cpp,example6.cpp\n'
    } else if (taskType === 'single_artifact') {
      csvContent = 'example1.java\nexample2.cpp\n'
    } else {
      csvContent = 'example1.java,example2.java\nexample3.cpp,example4.cpp,example5.cpp\n'
    }

    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bulk_task_template_${taskType}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)

    addNotification('CSV template downloaded', 'success')
  }

  const renderStepIndicator = () => (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: '32px',
      gap: '16px'
    }}>
      {[1, 2, 3, 4].map((step) => (
        <React.Fragment key={step}>
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px'
          }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              backgroundColor: currentStep >= step ? '#3b82f6' : '#e5e7eb',
              color: currentStep >= step ? 'white' : '#9ca3af',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: '600',
              fontSize: '18px'
            }}>
              {step}
            </div>
            <div style={{
              fontSize: '12px',
              color: currentStep >= step ? '#1f2937' : '#9ca3af',
              fontWeight: currentStep === step ? '600' : '400'
            }}>
              {step === 1 ? 'Template' : step === 2 ? 'Files' : step === 3 ? 'Preview' : 'Results'}
            </div>
          </div>
          {step < 4 && (
            <div style={{
              width: '60px',
              height: '3px',
              backgroundColor: currentStep > step ? '#3b82f6' : '#e5e7eb',
              marginBottom: '28px'
            }} />
          )}
        </React.Fragment>
      ))}
    </div>
  )

  const renderStep1 = () => (
    <div>
      <h3 style={{ marginBottom: '16px', color: '#1f2937' }}>Step 1: Select Task Template</h3>
      <p style={{ marginBottom: '20px', color: '#6b7280', fontSize: '14px' }}>
        Choose a task template that will be used to create multiple tasks from your CSV mappings.
      </p>

      {(!studies || studies.length === 0) ? (
        <div style={{ marginBottom: '24px', padding: '16px', backgroundColor: '#fee2e2', borderRadius: '8px', color: '#991b1b' }}>
            ⚠️ No studies available. Please create a study first.
        </div>
      ) : (
        <div style={{ marginBottom: '24px', padding: '16px', backgroundColor: '#f3f4f6', borderRadius: '8px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#374151' }}>
            Study <span style={{ color: '#ef4444' }}>*</span>
          </label>
          <select
            value={internalStudyId || ''}
            onChange={(e) => setInternalStudyId(Number(e.target.value))}
            style={{
              width: '100%',
              padding: '10px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '14px',
              backgroundColor: 'white'
            }}
          >
            <option value="">-- Select a Study --</option>
            {studies.map(s => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </select>
        </div>
      )}

      {loadingTemplates ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
          Loading templates...
        </div>
      ) : templates.length === 0 ? (
        <div style={{
          textAlign: 'center',
          padding: '40px',
          backgroundColor: '#fef3c7',
          borderRadius: '8px',
          color: '#92400e'
        }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>📝</div>
          <div style={{ fontWeight: '600', marginBottom: '8px' }}>No templates available</div>
          <div style={{ fontSize: '14px' }}>
            You need to create a task template first before using bulk task creation.
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
          {templates.map((template) => (
            <div
              key={template.id}
              onClick={() => setSelectedTemplateId(template.id)}
              style={{
                padding: '20px',
                border: selectedTemplateId === template.id ? '3px solid #3b82f6' : '2px solid #e5e7eb',
                borderRadius: '8px',
                cursor: 'pointer',
                backgroundColor: selectedTemplateId === template.id ? '#eff6ff' : 'white',
                transition: 'all 0.2s'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '12px' }}>
                <div style={{ fontWeight: '600', fontSize: '16px', color: '#1f2937' }}>
                  {template.name}
                </div>
                {template.is_owner && (
                  <span style={{
                    fontSize: '10px',
                    padding: '3px 8px',
                    backgroundColor: '#dbeafe',
                    color: '#1e40af',
                    borderRadius: '12px',
                    fontWeight: '600'
                  }}>
                    YOUR TEMPLATE
                  </span>
                )}
              </div>

              {template.description && (
                <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '12px' }}>
                  {template.description}
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '12px' }}>
                <span style={{
                  padding: '4px 8px',
                  backgroundColor: '#f3f4f6',
                  borderRadius: '4px',
                  color: '#374151'
                }}>
                  {template.task_type.replace('_', ' ')}
                </span>
                <span style={{
                  padding: '4px 8px',
                  backgroundColor: '#f3f4f6',
                  borderRadius: '4px',
                  color: '#374151'
                }}>
                  {template.evaluation_method}
                </span>
                <span style={{
                  padding: '4px 8px',
                  backgroundColor: '#f3f4f6',
                  borderRadius: '4px',
                  color: '#374151'
                }}>
                  Used {template.usage_count}x
                </span>
              </div>

              <div style={{
                marginTop: '12px',
                fontSize: '12px',
                color: '#9ca3af',
                fontStyle: 'italic'
              }}>
                By {template.creator_name}
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
        {onCancel && (
          <button
            onClick={onCancel}
            style={{
              padding: '10px 20px',
              backgroundColor: '#6b7280',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500'
            }}
          >
            Cancel
          </button>
        )}
        <button
          onClick={() => setCurrentStep(2)}
          disabled={!canProceedToStep2}
          style={{
            padding: '10px 20px',
            backgroundColor: canProceedToStep2 ? '#3b82f6' : '#d1d5db',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: canProceedToStep2 ? 'pointer' : 'not-allowed',
            fontSize: '14px',
            fontWeight: '500'
          }}
        >
          Next: Upload Files →
        </button>
      </div>
    </div>
  )

  const renderStep2 = () => (
    <div>
      <h3 style={{ marginBottom: '16px', color: '#1f2937' }}>Step 2: Upload Files</h3>
      <p style={{ marginBottom: '20px', color: '#6b7280', fontSize: '14px' }}>
        Upload your ZIP file containing artifacts and CSV file with task mappings.
      </p>

      {/* Selected template info */}
      {selectedTemplate && (
        <div style={{
          padding: '16px',
          backgroundColor: '#eff6ff',
          borderRadius: '8px',
          marginBottom: '24px',
          borderLeft: '4px solid #3b82f6'
        }}>
          <div style={{ fontWeight: '600', color: '#1e40af', marginBottom: '4px' }}>
            Selected Template: {selectedTemplate.name}
          </div>
          <div style={{ fontSize: '13px', color: '#3b82f6' }}>
            Task Type: {selectedTemplate.task_type.replace('_', ' ')} |
            Evaluation Method: {selectedTemplate.evaluation_method}
          </div>
        </div>
      )}

      {/* CSV Template Download */}
      <div style={{
        padding: '16px',
        backgroundColor: '#fef3c7',
        borderRadius: '8px',
        marginBottom: '24px',
        borderLeft: '4px solid #f59e0b'
      }}>
        <div style={{ fontWeight: '600', color: '#92400e', marginBottom: '8px' }}>
          📥 Simplified CSV Format
        </div>
        <div style={{ fontSize: '13px', color: '#92400e', marginBottom: '8px' }}>
          CSV contains <strong>only artifact filenames</strong> - no headers needed!
          {selectedTemplate && (
            <div style={{ marginTop: '8px', fontFamily: 'monospace', backgroundColor: 'white', padding: '8px', borderRadius: '4px', fontSize: '12px' }}>
              Example for {selectedTemplate.task_type}:<br/>
              {selectedTemplate.task_type === 'side_by_side' && 'file1.cpp,file2.cpp'}
              {selectedTemplate.task_type === 'three_way' && 'file1.java,file2.java,file3.java'}
              {selectedTemplate.task_type === 'single_artifact' && 'file1.py'}
              {!['side_by_side', 'three_way', 'single_artifact'].includes(selectedTemplate.task_type) && 'file1.cpp,file2.cpp'}
            </div>
          )}
        </div>
        <button
          onClick={downloadCsvTemplate}
          style={{
            padding: '8px 16px',
            backgroundColor: '#f59e0b',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '500'
          }}
        >
          Download Example CSV
        </button>
      </div>

      {/* Collection name */}
      <div style={{ marginBottom: '24px' }}>
        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', color: '#374151' }}>
          Collection Name (Optional)
        </label>
        <input
          type="text"
          value={collectionName}
          onChange={(e) => setCollectionName(e.target.value)}
          placeholder="e.g., Java Code Samples - November 2024"
          style={{
            width: '100%',
            padding: '10px',
            border: '1px solid #d1d5db',
            borderRadius: '6px',
            fontSize: '14px'
          }}
        />
        <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
          If not specified, a default name will be generated
        </div>
      </div>

      {/* ZIP file upload */}
      <div style={{ marginBottom: '24px' }}>
        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', color: '#374151' }}>
          ZIP File (Artifacts) *
        </label>
        <div style={{
          border: '2px dashed #d1d5db',
          borderRadius: '8px',
          padding: '24px',
          textAlign: 'center',
          backgroundColor: zipFile ? '#f0fdf4' : 'white'
        }}>
          <input
            type="file"
            accept=".zip"
            onChange={handleZipFileChange}
            style={{ display: 'none' }}
            id="zip-upload"
          />
          <label
            htmlFor="zip-upload"
            style={{
              cursor: 'pointer',
              display: 'block'
            }}
          >
            {zipFile ? (
              <>
                <div style={{ fontSize: '48px', marginBottom: '12px' }}>✅</div>
                <div style={{ fontWeight: '600', color: '#059669', marginBottom: '4px' }}>
                  {zipFile.name}
                </div>
                <div style={{ fontSize: '13px', color: '#6b7280' }}>
                  {(zipFile.size / 1024 / 1024).toFixed(2)} MB
                </div>
                <div style={{ fontSize: '12px', color: '#3b82f6', marginTop: '8px' }}>
                  Click to change file
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: '48px', marginBottom: '12px' }}>📦</div>
                <div style={{ fontWeight: '600', color: '#1f2937', marginBottom: '4px' }}>
                  Click to upload ZIP file
                </div>
                <div style={{ fontSize: '13px', color: '#6b7280' }}>
                  ZIP file containing your artifacts
                </div>
              </>
            )}
          </label>
        </div>
      </div>

      {/* CSV file upload */}
      <div style={{ marginBottom: '24px' }}>
        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500', color: '#374151' }}>
          CSV File (Task Mappings) *
        </label>
        <div style={{
          border: '2px dashed #d1d5db',
          borderRadius: '8px',
          padding: '24px',
          textAlign: 'center',
          backgroundColor: csvFile ? '#f0fdf4' : 'white'
        }}>
          <input
            type="file"
            accept=".csv"
            onChange={handleCsvFileChange}
            style={{ display: 'none' }}
            id="csv-upload"
          />
          <label
            htmlFor="csv-upload"
            style={{
              cursor: 'pointer',
              display: 'block'
            }}
          >
            {csvFile ? (
              <>
                <div style={{ fontSize: '48px', marginBottom: '12px' }}>✅</div>
                <div style={{ fontWeight: '600', color: '#059669', marginBottom: '4px' }}>
                  {csvFile.name}
                </div>
                <div style={{ fontSize: '13px', color: '#6b7280' }}>
                  {(csvFile.size / 1024).toFixed(2)} KB
                </div>
                <div style={{ fontSize: '12px', color: '#3b82f6', marginTop: '8px' }}>
                  Click to change file
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: '48px', marginBottom: '12px' }}>📊</div>
                <div style={{ fontWeight: '600', color: '#1f2937', marginBottom: '4px' }}>
                  Click to upload CSV file
                </div>
                <div style={{ fontSize: '13px', color: '#6b7280' }}>
                  CSV file with artifact-to-task mappings
                </div>
              </>
            )}
          </label>
        </div>
      </div>

      <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'space-between' }}>
        <button
          onClick={() => setCurrentStep(1)}
          style={{
            padding: '10px 20px',
            backgroundColor: '#6b7280',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '500'
          }}
        >
          ← Back
        </button>
        <button
          onClick={() => setCurrentStep(3)}
          disabled={!canProceedToStep3}
          style={{
            padding: '10px 20px',
            backgroundColor: canProceedToStep3 ? '#3b82f6' : '#d1d5db',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: canProceedToStep3 ? 'pointer' : 'not-allowed',
            fontSize: '14px',
            fontWeight: '500'
          }}
        >
          Next: Preview & Submit →
        </button>
      </div>
    </div>
  )

  const renderStep3 = () => (
    <div>
      <h3 style={{ marginBottom: '16px', color: '#1f2937' }}>Step 3: Review & Submit</h3>
      <p style={{ marginBottom: '20px', color: '#6b7280', fontSize: '14px' }}>
        Review your selections and submit to create bulk tasks.
      </p>

      {/* Summary */}
      <div style={{
        padding: '20px',
        backgroundColor: 'white',
        borderRadius: '8px',
        border: '1px solid #e5e7eb',
        marginBottom: '24px'
      }}>
        <h4 style={{ marginBottom: '16px', color: '#1f2937' }}>Summary</h4>

        <div style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#6b7280' }}>Template:</span>
            <span style={{ fontWeight: '600', color: '#1f2937' }}>{selectedTemplate?.name}</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#6b7280' }}>Task Type:</span>
            <span style={{ fontWeight: '600', color: '#1f2937' }}>
              {selectedTemplate?.task_type.replace('_', ' ')}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#6b7280' }}>ZIP File:</span>
            <span style={{ fontWeight: '600', color: '#1f2937' }}>{zipFile?.name}</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#6b7280' }}>CSV File:</span>
            <span style={{ fontWeight: '600', color: '#1f2937' }}>{csvFile?.name}</span>
          </div>

          {collectionName && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#6b7280' }}>Collection Name:</span>
              <span style={{ fontWeight: '600', color: '#1f2937' }}>{collectionName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Progress bar during upload */}
      {uploading && (
        <div style={{
          padding: '20px',
          backgroundColor: '#eff6ff',
          borderRadius: '8px',
          marginBottom: '24px'
        }}>
          <div style={{ fontWeight: '600', color: '#1e40af', marginBottom: '12px' }}>
            Creating tasks... {uploadProgress}%
          </div>
          <div style={{
            width: '100%',
            height: '8px',
            backgroundColor: '#dbeafe',
            borderRadius: '4px',
            overflow: 'hidden'
          }}>
            <div style={{
              width: `${uploadProgress}%`,
              height: '100%',
              backgroundColor: '#3b82f6',
              transition: 'width 0.3s'
            }} />
          </div>
        </div>
      )}

      {/* Error display */}
      {error && (
        <div style={{
          padding: '16px',
          backgroundColor: '#fee2e2',
          borderRadius: '8px',
          marginBottom: '24px',
          borderLeft: '4px solid #ef4444'
        }}>
          <div style={{ fontWeight: '600', color: '#991b1b', marginBottom: '4px' }}>
            Error
          </div>
          <div style={{ fontSize: '13px', color: '#dc2626' }}>
            {error}
          </div>
        </div>
      )}

      <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'space-between' }}>
        <button
          onClick={() => setCurrentStep(2)}
          disabled={uploading}
          style={{
            padding: '10px 20px',
            backgroundColor: uploading ? '#d1d5db' : '#6b7280',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: uploading ? 'not-allowed' : 'pointer',
            fontSize: '14px',
            fontWeight: '500'
          }}
        >
          ← Back
        </button>
        <button
          onClick={handleSubmit}
          disabled={uploading}
          style={{
            padding: '10px 20px',
            backgroundColor: uploading ? '#d1d5db' : '#10b981',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: uploading ? 'not-allowed' : 'pointer',
            fontSize: '14px',
            fontWeight: '500'
          }}
        >
          {uploading ? '⏳ Creating Tasks...' : '✅ Create Bulk Tasks'}
        </button>
      </div>
    </div>
  )

  const renderStep4 = () => (
    <div>
      <h3 style={{ marginBottom: '16px', color: '#1f2937' }}>✅ Bulk Task Creation Complete!</h3>

      {result && (
        <>
          {/* Success summary */}
          <div style={{
            padding: '24px',
            backgroundColor: '#f0fdf4',
            borderRadius: '8px',
            marginBottom: '24px',
            border: '1px solid #86efac'
          }}>
            <div style={{ fontSize: '48px', textAlign: 'center', marginBottom: '16px' }}>🎉</div>
            <div style={{ textAlign: 'center', fontSize: '18px', fontWeight: '600', color: '#059669', marginBottom: '8px' }}>
              Successfully created {result.successful_tasks} task{result.successful_tasks !== 1 ? 's' : ''}!
            </div>
            <div style={{ textAlign: 'center', fontSize: '14px', color: '#6b7280' }}>
              Collection: {result.collection_name}
            </div>
          </div>

          {/* Detailed stats */}
          <div style={{
            padding: '20px',
            backgroundColor: 'white',
            borderRadius: '8px',
            border: '1px solid #e5e7eb',
            marginBottom: '24px'
          }}>
            <h4 style={{ marginBottom: '16px', color: '#1f2937' }}>Details</h4>

            <div style={{ display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>Artifacts Created:</span>
                <span style={{ fontWeight: '600', color: '#1f2937' }}>{result.total_artifacts}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>CSV Rows Processed:</span>
                <span style={{ fontWeight: '600', color: '#1f2937' }}>{result.total_csv_rows}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>Successful Tasks:</span>
                <span style={{ fontWeight: '600', color: '#10b981' }}>{result.successful_tasks}</span>
              </div>

              {result.failed_tasks > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#6b7280' }}>Failed Tasks:</span>
                  <span style={{ fontWeight: '600', color: '#ef4444' }}>{result.failed_tasks}</span>
                </div>
              )}
            </div>
          </div>

          {/* Errors if any */}
          {result.errors && result.errors.length > 0 && (
            <div style={{
              padding: '16px',
              backgroundColor: '#fef3c7',
              borderRadius: '8px',
              marginBottom: '24px',
              border: '1px solid #fbbf24'
            }}>
              <h4 style={{ marginBottom: '12px', color: '#92400e' }}>⚠️ Errors</h4>
              <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                {result.errors.map((err, index) => (
                  <div key={index} style={{ fontSize: '13px', color: '#92400e', marginBottom: '8px' }}>
                    • Row {err.row}: {err.error}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'center', gap: '12px' }}>
        <button
          onClick={() => {
            // Reset wizard
            setCurrentStep(1)
            setSelectedTemplateId(null)
            setZipFile(null)
            setCsvFile(null)
            setCollectionName('')
            setResult(null)
            setError(null)
          }}
          style={{
            padding: '10px 20px',
            backgroundColor: '#3b82f6',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '500'
          }}
        >
          Create Another Batch
        </button>

        {onCancel && (
          <button
            onClick={onCancel}
            style={{
              padding: '10px 20px',
              backgroundColor: '#6b7280',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500'
            }}
          >
            Close
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div style={{
      maxWidth: '900px',
      margin: '0 auto',
      padding: '20px',
      backgroundColor: '#f9fafb',
      borderRadius: '8px'
    }}>
      <h2 style={{ marginBottom: '24px', color: '#1f2937', textAlign: 'center' }}>
        🚀 Bulk Task Creation Wizard
      </h2>

      {renderStepIndicator()}

      <div style={{
        backgroundColor: 'white',
        padding: '32px',
        borderRadius: '8px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
      }}>
        {currentStep === 1 && renderStep1()}
        {currentStep === 2 && renderStep2()}
        {currentStep === 3 && renderStep3()}
        {currentStep === 4 && renderStep4()}
      </div>
    </div>
  )
}
