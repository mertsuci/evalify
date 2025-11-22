import React, { useState } from 'react'
import { useStudies } from '../contexts/StudiesContext'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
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
          Authorization: `Bearer ${token}`,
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '70vh', overflowY: 'auto', padding: '4px' }}>
      {/* Basic Information Section */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>Basic Information</h3>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
            Title <span style={{ color: '#B0003A' }}>*</span>
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter study title"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Brief overview of the study"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Objectives</label>
          <textarea
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            rows={3}
            placeholder="Research objectives and goals"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>
      </div>

      {/* Schedule Section */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>Schedule</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
            />
          </div>
        </div>
      </div>

      {/* Participant Configuration Section */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>Participant Configuration</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Minimum Participants</label>
            <input
              type="number"
              min="1"
              value={minParticipants}
              onChange={(e) => setMinParticipants(e.target.value === '' ? '' : parseInt(e.target.value))}
              placeholder="e.g., 10"
              style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Maximum Participants</label>
            <input
              type="number"
              min="1"
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(e.target.value === '' ? '' : parseInt(e.target.value))}
              placeholder="e.g., 50"
              style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, background: 'var(--menu-bg)', borderRadius: 6 }}>
          <input
            type="checkbox"
            id="blind-eval"
            checked={blindEvaluation}
            onChange={(e) => setBlindEvaluation(e.target.checked)}
            style={{ width: 18, height: 18, cursor: 'pointer' }}
          />
          <label htmlFor="blind-eval" style={{ fontWeight: 600, cursor: 'pointer', flex: 1 }}>
            Blind Evaluation
            <div style={{ fontSize: 13, fontWeight: 400, color: '#666', marginTop: 4 }}>
              Participants will not see artifact authors or metadata
            </div>
          </label>
        </div>
      </div>

      {/* Instructions Section */}
      <div style={{ paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>Participant Instructions</h3>

        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Instructions</label>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={4}
            placeholder="Detailed instructions for participants on how to complete the evaluation"
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--menu-bg)', position: 'sticky', bottom: 0, background: 'var(--bg-color)', paddingBottom: 8 }}>
        <button
          type="button"
          onClick={() => handleCreate('add-tasks')}
          disabled={saving}
          style={{
            padding: '10px 20px',
            background: '#B0003A',
            color: 'white',
            border: 'none',
            borderRadius: 8,
            fontWeight: 600,
            cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.6 : 1
          }}
        >
          {saving ? 'Creating…' : 'Create & Add Tasks'}
        </button>
        <button
          type="button"
          onClick={() => handleCreate('manage')}
          disabled={saving}
          style={{
            padding: '10px 20px',
            background: 'transparent',
            color: '#B0003A',
            border: '1px solid #B0003A',
            borderRadius: 8,
            fontWeight: 600,
            cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.6 : 1
          }}
        >
          Create Only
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
