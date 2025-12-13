import React, { useState, useEffect } from 'react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

type BulkUploadResult = {
  bulk_upload_id: number
  collection_id: number
  collection_name: string
  total_files: number
  successful_uploads: number
  failed_uploads: number
  status: string
  artifacts: Array<{
    id: number
    title: string
    type: string
    file_size: number
  }>
  errors: Array<{
    filename: string
    error: string
  }>
}

type Props = {
  onClose: () => void
  onUploaded?: (result: BulkUploadResult) => void
  existingCollectionId?: number | null
}

export default function BulkUploadModal({ onClose, onUploaded, existingCollectionId }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [collectionName, setCollectionName] = useState('')
  const [collectionDescription, setCollectionDescription] = useState('')
  const [useExistingCollection, setUseExistingCollection] = useState(!!existingCollectionId)
  const [defaultArtifactType, setDefaultArtifactType] = useState('source_code')
  const [defaultGenerationMethod, setDefaultGenerationMethod] = useState('human')
  const [autoDetectTypes, setAutoDetectTypes] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [uploadResult, setUploadResult] = useState<BulkUploadResult | null>(null)
  const [showResults, setShowResults] = useState(false)

  useEffect(() => {
    if (existingCollectionId) {
      setUseExistingCollection(true)
    }
  }, [existingCollectionId])

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const files = Array.from(e.dataTransfer.files || [])
    if (files.length > 0 && files[0].name.toLowerCase().endsWith('.zip')) {
      setFile(files[0])
      setError('')
    } else {
      setError('Please drop a ZIP file')
    }
  }

  const handleFilePick = (fileList: FileList | null) => {
    if (fileList && fileList.length > 0) {
      const selectedFile = fileList[0]
      if (selectedFile.name.toLowerCase().endsWith('.zip')) {
        setFile(selectedFile)
        setError('')
      } else {
        setError('Please select a ZIP file')
      }
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
  }

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a ZIP file to upload')
      return
    }

    if (!useExistingCollection && !collectionName.trim()) {
      setError('Please provide a collection name')
      return
    }

    const token = getAuthToken()
    if (!token) {
      setError('You must be logged in to upload artifacts')
      return
    }

    setUploading(true)
    setError('')
    setUploadProgress(0)

    const formData = new FormData()
    formData.append('zip_file', file)

    if (useExistingCollection && existingCollectionId) {
      formData.append('collection_id', existingCollectionId.toString())
    } else {
      formData.append('collection_name', collectionName.trim())
      if (collectionDescription.trim()) {
        formData.append('collection_description', collectionDescription.trim())
      }
    }

    formData.append('default_artifact_type', defaultArtifactType)
    formData.append('default_generation_method', defaultGenerationMethod)
    formData.append('auto_detect_types', autoDetectTypes.toString())

    try {
      // Simulate progress for better UX
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + 5, 90))
      }, 500)

      const res = await fetch(`${API}/api/artifacts/bulk-upload`, {
        method: 'POST',
        headers: { 'X-User-Id': token },
        body: formData,
      })

      clearInterval(progressInterval)
      setUploadProgress(100)

      if (!res.ok) {
        let msg = `Upload failed (${res.status})`
        try {
          const errorData = await res.json()
          msg = errorData.detail || msg
        } catch (e) {
          // ignore JSON parse errors
        }
        throw new Error(msg)
      }

      const result: BulkUploadResult = await res.json()
      setUploadResult(result)
      setShowResults(true)

      // Call success callback
      if (onUploaded) {
        onUploaded(result)
      }

    } catch (err: any) {
      setError(err.message || 'Upload failed')
      setUploadProgress(0)
    } finally {
      setUploading(false)
    }
  }

  if (showResults && uploadResult) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '20px',
      }}>
        <div style={{
          background: 'var(--panel-bg)',
          borderRadius: '8px',
          width: '100%',
          maxWidth: '700px',
          maxHeight: '90vh',
          overflow: 'auto',
          padding: '24px',
          border: '1px solid var(--border)',
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '20px',
          }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 600 }}>
              📦 Bulk Upload Complete
            </h2>
            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '24px',
                cursor: 'pointer',
                padding: '4px 8px',
                color: 'var(--text)',
              }}
            >
              ×
            </button>
          </div>

          {/* Summary Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '16px',
            marginBottom: '24px',
          }}>
            <div style={{
              padding: '16px',
              background: 'var(--primary-bg)',
              borderRadius: '8px',
              border: '1px solid var(--success-border)',
            }}>
              <div style={{ fontSize: '14px', color: 'var(--primary-text)', fontWeight: 500 }}>
                ✅ Successful
              </div>
              <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--primary-text)', marginTop: '8px' }}>
                {uploadResult.successful_uploads}
              </div>
            </div>

            <div style={{
              padding: '16px',
              background: uploadResult.failed_uploads > 0 ? 'var(--danger-bg)' : 'var(--bg)',
              borderRadius: '8px',
              border: uploadResult.failed_uploads > 0 ? '1px solid var(--danger-light)' : '1px solid var(--border)',
            }}>
              <div style={{ fontSize: '14px', color: uploadResult.failed_uploads > 0 ? 'var(--danger-text)' : 'var(--muted)', fontWeight: 500 }}>
                ❌ Failed
              </div>
              <div style={{ fontSize: '32px', fontWeight: 700, color: uploadResult.failed_uploads > 0 ? 'var(--danger)' : 'var(--muted)', marginTop: '8px' }}>
                {uploadResult.failed_uploads}
              </div>
            </div>

            <div style={{
              padding: '16px',
              background: 'var(--primary-bg)',
              borderRadius: '8px',
              border: '1px solid var(--primary-border)',
            }}>
              <div style={{ fontSize: '14px', color: 'var(--primary-text)', fontWeight: 500 }}>
                📁 Total Files
              </div>
              <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--primary-text)', marginTop: '8px' }}>
                {uploadResult.total_files}
              </div>
            </div>
          </div>

          {/* Collection Info */}
          <div style={{
            padding: '16px',
            background: 'var(--bg)',
            borderRadius: '8px',
            marginBottom: '24px',
            border: '1px solid var(--border)',
          }}>
            <div style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '4px' }}>
              Collection
            </div>
            <div style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text)' }}>
              📁 {uploadResult.collection_name}
            </div>
          </div>

          {/* Error List (if any) */}
          {uploadResult.errors && uploadResult.errors.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px', color: 'var(--danger)' }}>
                ⚠️ Failed Files ({uploadResult.errors.length})
              </h3>
              <div style={{
                maxHeight: '200px',
                overflow: 'auto',
                background: 'var(--danger-bg)',
                border: '1px solid var(--danger-light)',
                borderRadius: '6px',
                padding: '12px',
              }}>
                {uploadResult.errors.map((error, idx) => (
                  <div key={idx} style={{
                    marginBottom: '8px',
                    paddingBottom: '8px',
                    borderBottom: idx < uploadResult.errors.length - 1 ? '1px solid var(--danger-border)' : 'none',
                  }}>
                    <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--danger-text)' }}>
                      {error.filename}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--danger-text)', marginTop: '2px' }}>
                      {error.error}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Success message */}
          {uploadResult.successful_uploads > 0 && (
            <div style={{
              padding: '12px 16px',
              background: 'var(--primary-bg)',
              border: '1px solid var(--success-border)',
              borderRadius: '6px',
              color: 'var(--primary-text)',
              fontSize: '14px',
              marginBottom: '16px',
            }}>
              ✅ Successfully uploaded {uploadResult.successful_uploads} artifact{uploadResult.successful_uploads !== 1 ? 's' : ''} to collection "{uploadResult.collection_name}"
            </div>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button
              onClick={onClose}
              style={{
                padding: '10px 24px',
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '20px',
    }}>
      <div style={{
        background: 'var(--panel-bg)',
        borderRadius: '8px',
        width: '100%',
        maxWidth: '600px',
        maxHeight: '90vh',
        overflow: 'auto',
        padding: '24px',
        border: '1px solid var(--border)',
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
        }}>
          <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 600 }}>
            📦 Bulk Upload Artifacts
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              padding: '4px 8px',
            }}
          >
            ×
          </button>
        </div>

        {/* ZIP File Upload Area */}
        <div
          onDrop={handleFileDrop}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
          onDragLeave={() => setDragActive(false)}
          style={{
            border: dragActive ? '2px dashed var(--primary)' : '2px dashed var(--disabled-bg)',
            borderRadius: '8px',
            padding: '32px',
            textAlign: 'center',
            background: dragActive ? 'var(--primary-bg)' : 'var(--bg)',
            marginBottom: '24px',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onClick={() => document.getElementById('zipFileInput')?.click()}
        >
          <input
            id="zipFileInput"
            type="file"
            accept=".zip"
            onChange={(e) => handleFilePick(e.target.files)}
            style={{ display: 'none' }}
          />

          {file ? (
            <>
              <div style={{ fontSize: '48px', marginBottom: '12px' }}>📦</div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text)', marginBottom: '4px' }}>
                {file.name}
              </div>
              <div style={{ fontSize: '14px', color: 'var(--muted)' }}>
                {formatFileSize(file.size)}
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); setFile(null) }}
                style={{
                  marginTop: '12px',
                  padding: '6px 12px',
                  background: 'var(--danger)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Remove
              </button>
            </>
          ) : (
            <>
              <div style={{ fontSize: '48px', marginBottom: '12px' }}>📦</div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text)', marginBottom: '8px' }}>
                Drop ZIP file here or click to browse
              </div>
              <div style={{ fontSize: '14px', color: 'var(--muted)' }}>
                Supports ZIP files up to 500MB
              </div>
            </>
          )}
        </div>

        {/* Collection Options */}
        {!existingCollectionId && (
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-secondary)' }}>
              Collection Name *
            </label>
            <input
              type="text"
              value={collectionName}
              onChange={(e) => setCollectionName(e.target.value)}
              placeholder="e.g., Java Readability Study Q4 2024"
              style={{
                width: '100%',
                padding: '10px 12px',
                border: '1px solid var(--disabled-bg)',
                borderRadius: '6px',
                fontSize: '14px',
                boxSizing: 'border-box',
              }}
            />
          </div>
        )}

        {!existingCollectionId && (
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '14px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-secondary)' }}>
              Collection Description (Optional)
            </label>
            <textarea
              value={collectionDescription}
              onChange={(e) => setCollectionDescription(e.target.value)}
              placeholder="Describe this collection..."
              rows={3}
              style={{
                width: '100%',
                padding: '10px 12px',
                border: '1px solid var(--disabled-bg)',
                borderRadius: '6px',
                fontSize: '14px',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
          </div>
        )}

        {/* Advanced Options */}
        <details style={{ marginBottom: '20px' }}>
          <summary style={{ cursor: 'pointer', fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '12px' }}>
            ⚙️ Advanced Options
          </summary>
          <div style={{ paddingLeft: '12px', marginTop: '12px' }}>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoDetectTypes}
                  onChange={(e) => setAutoDetectTypes(e.target.checked)}
                  style={{ marginRight: '8px' }}
                />
                <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
                  Auto-detect artifact types from file extensions
                </span>
              </label>
            </div>

            {!autoDetectTypes && (
              <>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '14px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-secondary)' }}>
                    Default Artifact Type
                  </label>
                  <select
                    value={defaultArtifactType}
                    onChange={(e) => setDefaultArtifactType(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      border: '1px solid var(--disabled-bg)',
                      borderRadius: '6px',
                      fontSize: '14px',
                    }}
                  >
                    <option value="source_code">Source Code</option>
                    <option value="test_case">Test Case</option>
                    <option value="uml_diagram">UML Diagram</option>
                    <option value="requirements_doc">Requirements Document</option>
                    <option value="design_diagram">Design Diagram</option>
                    <option value="documentation">Documentation</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </>
            )}

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-secondary)' }}>
                Generation Method
              </label>
              <select
                value={defaultGenerationMethod}
                onChange={(e) => setDefaultGenerationMethod(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  border: '1px solid var(--disabled-bg)',
                  borderRadius: '6px',
                  fontSize: '14px',
                }}
              >
                <option value="human">Human Generated</option>
                <option value="ai_generated">AI Generated</option>
                <option value="hybrid">Hybrid</option>
                <option value="external_tool">External Tool</option>
              </select>
            </div>
          </div>
        </details>

        {/* Error Message */}
        {error && (
          <div style={{
            padding: '12px',
            background: 'var(--danger-bg)',
            border: '1px solid var(--danger-light)',
            borderRadius: '6px',
            color: 'var(--danger-text)',
            fontSize: '14px',
            marginBottom: '16px',
          }}>
            {error}
          </div>
        )}

        {/* Upload Progress */}
        {uploading && (
          <div style={{ marginBottom: '16px' }}>
            <div style={{ fontSize: '14px', color: 'var(--muted)', marginBottom: '8px' }}>
              Uploading... {uploadProgress}%
            </div>
            <div style={{ height: '8px', background: 'var(--border)', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  background: 'var(--primary)',
                  width: `${uploadProgress}%`,
                  transition: 'width 0.3s',
                }}
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={uploading}
            style={{
              padding: '10px 24px',
              background: 'var(--hover-bg)',
              color: 'var(--text-secondary)',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: 600,
              cursor: uploading ? 'not-allowed' : 'pointer',
              opacity: uploading ? 0.5 : 1,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={uploading || !file || (!existingCollectionId && !collectionName.trim())}
            style={{
              padding: '10px 24px',
              background: (uploading || !file || (!existingCollectionId && !collectionName.trim())) ? 'var(--muted)' : 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: 600,
              cursor: (uploading || !file || (!existingCollectionId && !collectionName.trim())) ? 'not-allowed' : 'pointer',
            }}
          >
            {uploading ? 'Uploading...' : '📦 Upload & Create Collection'}
          </button>
        </div>
      </div>
    </div>
  )
}
