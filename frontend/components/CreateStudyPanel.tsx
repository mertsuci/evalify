import React, { useState } from 'react'
import { useStudies } from '../contexts/StudiesContext'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

type Props = {
  onCancel?: () => void
  onCreated?: (created: any, action?: 'manage' | 'add-tasks') => void
}

export default function CreateStudyPanel({ onCancel, onCreated }: Props) {
  const { setStudies } = useStudies()
  const { addNotification } = useNotification()

  // Basic fields
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [objectives, setObjectives] = useState('')
  const [instructions, setInstructions] = useState('')

  // Date fields
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // Participant limits
  const [minParticipants, setMinParticipants] = useState<number | ''>('')
  const [maxParticipants, setMaxParticipants] = useState<number | ''>('')

  // Settings
  const [blindEvaluation, setBlindEvaluation] = useState(false)

  const [saving, setSaving] = useState(false)

  const validateForm = () => {
    if (!title.trim()) {
      addNotification('Please provide a title', 'error')
      return false
    }

    // Validate dates
    if (startDate && endDate) {
      const start = new Date(startDate)
      const end = new Date(endDate)
      if (start >= end) {
        addNotification('Start date must be before end date', 'error')
        return false
      }
    }

    // Validate participant limits
    if (minParticipants !== '' && minParticipants < 1) {
      addNotification('Minimum participants must be at least 1', 'error')
      return false
    }
    if (maxParticipants !== '' && maxParticipants < 1) {
      addNotification('Maximum participants must be at least 1', 'error')
      return false
    }
    if (minParticipants !== '' && maxParticipants !== '' && minParticipants > maxParticipants) {
      addNotification('Minimum participants cannot exceed maximum participants', 'error')
      return false
    }

    return true
  }

  const handleCreate = async (action: 'manage' | 'add-tasks' = 'manage') => {
    if (saving) return
    if (!validateForm()) return

    const token = getAuthToken()
    if (!token) { addNotification('You must be logged in', 'error'); return }
    setSaving(true)

    try {
      const payload: any = {
        title: title.trim(),
        description: description.trim(),
        blind_evaluation: blindEvaluation
      }

      // Add optional fields only if they have values
      if (objectives.trim()) payload.objectives = objectives.trim()
      if (instructions.trim()) payload.instructions = instructions.trim()
      if (startDate) payload.start_date = startDate
      if (endDate) payload.end_date = endDate
      if (minParticipants !== '') payload.min_participants = minParticipants
      if (maxParticipants !== '') payload.max_participants = maxParticipants

      const res = await fetch(`${API}/api/projects/`, {
        method: 'POST',
        headers: {
          'X-User-Id': token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        let m = `Create failed (${res.status})`
        try { const d = await res.json(); m = d.detail || JSON.stringify(d) } catch {}
        addNotification(m, 'error')
        setSaving(false)
        return
      }

      const created = await res.json().catch(() => null)

      // Update global studies list
      try {
        setStudies(prev => [created, ...prev])
      } catch {}

      onCreated?.(created, action)

      // Reset form
      setTitle('')
      setDescription('')
      setObjectives('')
      setInstructions('')
      setStartDate('')
      setEndDate('')
      setMinParticipants('')
      setMaxParticipants('')
      setBlindEvaluation(false)

      addNotification('Study created successfully', 'success')
    } catch (e: any) {
      addNotification('Network error while creating study', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      gap: 20, 
      maxHeight: '75vh', 
      overflowY: 'auto', 
      padding: '8px 4px',
      scrollBehavior: 'smooth'
    }}>
      {/* Header */}
      <div style={{ 
        background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary) 100%)', 
        borderRadius: 12, 
        padding: '20px 24px',
        color: 'white',
        marginBottom: 4
      }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
          📋 Create New Study
        </h2>
        <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: 14 }}>
          Fill in the details below to create a new research study
        </p>
      </div>

      {/* Basic Information Section */}
      <div style={{ 
        background: 'var(--panel-bg)', 
        borderRadius: 12, 
        padding: 20,
        border: '1px solid var(--border)'
      }}>
        <h3 style={{ 
          marginTop: 0, 
          marginBottom: 16, 
          fontSize: 16, 
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          color: 'var(--text)'
        }}>
          <span style={{ fontSize: 18 }}>📝</span> Basic Information
        </h3>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
            Title <span style={{ color: 'var(--primary)' }}>*</span>
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter study title"
            style={{ 
              width: '100%', 
              padding: '12px 14px', 
              borderRadius: 8, 
              border: '1px solid var(--border)', 
              background: 'var(--bg)',
              fontSize: 14,
              transition: 'border-color 0.2s, box-shadow 0.2s'
            }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Brief overview of the study"
            style={{ 
              width: '100%', 
              padding: '12px 14px', 
              borderRadius: 8, 
              border: '1px solid var(--border)', 
              background: 'var(--bg)',
              fontSize: 14,
              resize: 'vertical'
            }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Objectives</label>
          <textarea
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            rows={3}
            placeholder="Research objectives and goals"
            style={{ 
              width: '100%', 
              padding: '12px 14px', 
              borderRadius: 8, 
              border: '1px solid var(--border)', 
              background: 'var(--bg)',
              fontSize: 14,
              resize: 'vertical'
            }}
          />
        </div>
      </div>

      {/* Schedule Section */}
      <div style={{ 
        background: 'var(--panel-bg)', 
        borderRadius: 12, 
        padding: 20,
        border: '1px solid var(--border)'
      }}>
        <h3 style={{ 
          marginTop: 0, 
          marginBottom: 16, 
          fontSize: 16, 
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          color: 'var(--text)'
        }}>
          <span style={{ fontSize: 18 }}>📅</span> Schedule
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ 
                width: '100%', 
                padding: '12px 14px', 
                borderRadius: 8, 
                border: '1px solid var(--border)', 
                background: 'var(--bg)',
                fontSize: 14
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ 
                width: '100%', 
                padding: '12px 14px', 
                borderRadius: 8, 
                border: '1px solid var(--border)', 
                background: 'var(--bg)',
                fontSize: 14
              }}
            />
          </div>
        </div>
      </div>

      {/* Participant Configuration Section */}
      <div style={{ 
        background: 'var(--panel-bg)', 
        borderRadius: 12, 
        padding: 20,
        border: '1px solid var(--border)'
      }}>
        <h3 style={{ 
          marginTop: 0, 
          marginBottom: 16, 
          fontSize: 16, 
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          color: 'var(--text)'
        }}>
          <span style={{ fontSize: 18 }}>👥</span> Participant Configuration
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Minimum Participants</label>
            <input
              type="number"
              min="1"
              value={minParticipants}
              onChange={(e) => setMinParticipants(e.target.value === '' ? '' : parseInt(e.target.value))}
              placeholder="e.g., 10"
              style={{ 
                width: '100%', 
                padding: '12px 14px', 
                borderRadius: 8, 
                border: '1px solid var(--border)', 
                background: 'var(--bg)',
                fontSize: 14
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Maximum Participants</label>
            <input
              type="number"
              min="1"
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(e.target.value === '' ? '' : parseInt(e.target.value))}
              placeholder="e.g., 50"
              style={{ 
                width: '100%', 
                padding: '12px 14px', 
                borderRadius: 8, 
                border: '1px solid var(--border)', 
                background: 'var(--bg)',
                fontSize: 14
              }}
            />
          </div>
        </div>

        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: 12, 
          padding: '14px 16px', 
          background: 'var(--bg)', 
          borderRadius: 8,
          border: '1px solid var(--border)'
        }}>
          <input
            type="checkbox"
            id="blind-eval"
            checked={blindEvaluation}
            onChange={(e) => setBlindEvaluation(e.target.checked)}
            style={{ width: 18, height: 18, cursor: 'pointer' }}
          />
          <label htmlFor="blind-eval" style={{ fontWeight: 600, cursor: 'pointer', flex: 1 }}>
            Blind Evaluation
            <div style={{ fontSize: 13, fontWeight: 400, color: 'var(--muted)', marginTop: 4 }}>
              Participants will not see artifact authors or metadata
            </div>
          </label>
        </div>
      </div>

      {/* Instructions Section */}
      <div style={{ 
        background: 'var(--panel-bg)', 
        borderRadius: 12, 
        padding: 20,
        border: '1px solid var(--border)'
      }}>
        <h3 style={{ 
          marginTop: 0, 
          marginBottom: 16, 
          fontSize: 16, 
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          color: 'var(--text)'
        }}>
          <span style={{ fontSize: 18 }}>📖</span> Participant Instructions
        </h3>

        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>Instructions</label>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={4}
            placeholder="Detailed instructions for participants on how to complete the evaluation"
            style={{ 
              width: '100%', 
              padding: '12px 14px', 
              borderRadius: 8, 
              border: '1px solid var(--border)', 
              background: 'var(--bg)',
              fontSize: 14,
              resize: 'vertical'
            }}
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ 
        display: 'flex', 
        flexDirection: 'column',
        gap: 12, 
        padding: '20px',
        background: 'var(--panel-bg)',
        borderRadius: 12,
        border: '1px solid var(--border)',
        marginTop: 4
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: 8, 
          marginBottom: 8,
          paddingBottom: 12,
          borderBottom: '1px solid var(--border)'
        }}>
          <span style={{ fontSize: 18 }}>🚀</span>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Ready to create your study?</span>
        </div>
        
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={() => handleCreate('add-tasks')}
            disabled={saving}
            style={{
              flex: 1,
              minWidth: 180,
              padding: '14px 24px',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--indigo) 100%)',
              color: 'var(--text)',
              border: '2px solid var(--primary)',
              borderRadius: 10,
              fontWeight: 600,
              fontSize: 15,
              cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.6 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              transition: 'all 0.2s ease',
              boxShadow: '0 6px 10px rgba(59, 130, 246, 0.3)'
            }}
            onMouseEnter={(e) => {
              if (!saving) {
                e.currentTarget.style.background = 'linear-gradient(135deg, var(--indigo) 0%, var(--indigo) 100%)'
                e.currentTarget.style.transform = 'translateY(-1px)'
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(59, 130, 246, 0.4)'
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'linear-gradient(135deg, var(--primary) 0%, var(--indigo) 100%)'
              e.currentTarget.style.transform = 'translateY(0)'
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(59, 130, 246, 0.3)'
            }}
          >
            {saving ? '⏳ Creating…' : '➕ Create & Add Tasks'}
          </button>
          <button
            type="button"
            onClick={() => handleCreate('manage')}
            disabled={saving}
            style={{
              padding: '12px 20px',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              fontWeight: 600,
              cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.6 : 1,
              transition: 'all 0.2s ease',
              boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
            }}
            onMouseEnter={(e) => {
              if (!saving) {
                e.currentTarget.style.background = 'linear-gradient(135deg, var(--primary-dark) 0%, var(--primary-text) 100%)'
                e.currentTarget.style.transform = 'translateY(-1px)'
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(59, 130, 246, 0.4)'
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)'
              e.currentTarget.style.transform = 'translateY(0)'
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(59, 130, 246, 0.3)'
            }}
          >
            ✓ Create Only
          </button>
          <button
            type="button"
            onClick={() => onCancel?.()}
            disabled={saving}
            style={{
              padding: '12px 20px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              fontWeight: 500,
              cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.6 : 1,
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              if (!saving) {
                e.currentTarget.style.background = 'var(--menu-bg)'
                e.currentTarget.style.borderColor = 'var(--menu-bg)'
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--bg)'
              e.currentTarget.style.borderColor = 'var(--border)'
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
