import React, { useState, useEffect } from 'react'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
}

type Participant = {
  user_id: number
  email: string
  first_name: string
  last_name: string
  full_name: string
  role: string
  avg_quiz_score: number
  is_enrolled: boolean
  is_invited: boolean
  invitation_status: 'enrolled' | 'invited' | 'not_invited'
  created_at: string | null
}

type Props = {
  studyId: number
  onCancel?: () => void
  onInvited?: (count: number) => void
}

export default function ParticipantInvitePanel({ studyId, onCancel, onInvited }: Props) {
  const { addNotification } = useNotification()

  // Mode state: 'manual' or 'list'
  const [inviteMode, setInviteMode] = useState<'manual' | 'list'>('list')

  // Manual email mode states
  const [manualEmails, setManualEmails] = useState('')

  // List mode states
  const [participants, setParticipants] = useState<Participant[]>([])
  const [selectedEmails, setSelectedEmails] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)

  // Filter states
  const [searchQuery, setSearchQuery] = useState('')
  const [excludeEnrolled, setExcludeEnrolled] = useState(true)
  const [excludeInvited, setExcludeInvited] = useState(false)
  const [showTop10, setShowTop10] = useState(true)

  // Fetch participants with debounce for search (only in list mode)
  useEffect(() => {
    if (inviteMode !== 'list') return

    const fetchParticipants = async () => {
      const token = getAuthToken()
      if (!token || !studyId) return

      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (searchQuery) params.append('search', searchQuery)
        if (excludeEnrolled) params.append('exclude_enrolled', 'true')
        if (excludeInvited) params.append('exclude_invited', 'true')
        if (showTop10) params.append('limit', '10')
        else params.append('limit', '0')

        const res = await fetch(`${API}/api/studies/${studyId}/potential-participants/?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        })

        if (res.ok) {
          const data = await res.json()
          setParticipants(data.participants || [])
        } else {
          const error = await res.json().catch(() => ({ detail: 'Failed to load participants' }))
          addNotification(error.detail || 'Failed to load participants', 'error')
        }
      } catch (e) {
        console.error('Failed to load participants:', e)
        addNotification('Network error while loading participants', 'error')
      } finally {
        setLoading(false)
      }
    }

    // Debounce search
    const timer = setTimeout(() => {
      fetchParticipants()
    }, 300)

    return () => clearTimeout(timer)
  }, [studyId, searchQuery, excludeEnrolled, excludeInvited, showTop10, inviteMode])

  const handleToggleParticipant = (email: string) => {
    setSelectedEmails(prev => {
      if (prev.includes(email)) {
        return prev.filter(e => e !== email)
      } else {
        return [...prev, email]
      }
    })
  }

  const handleSelectAll = () => {
    setSelectedEmails(participants.map(p => p.email))
  }

  const handleDeselectAll = () => {
    setSelectedEmails([])
  }

  const handleSendInvitations = async () => {
    if (sending) return

    let emailsToSend: string[] = []

    // Get emails based on mode
    if (inviteMode === 'manual') {
      // Parse manual emails (comma, semicolon, or newline separated)
      const parsed = manualEmails
        .split(/[\n,;]+/)
        .map(e => e.trim())
        .filter(e => e.length > 0)

      if (parsed.length === 0) {
        addNotification('Please enter at least one email address', 'error')
        return
      }

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      const invalid = parsed.filter(e => !emailRegex.test(e))
      if (invalid.length > 0) {
        addNotification(`Invalid email addresses: ${invalid.join(', ')}`, 'error')
        return
      }

      emailsToSend = parsed
    } else {
      // List mode
      if (selectedEmails.length === 0) {
        addNotification('Please select at least one participant', 'error')
        return
      }
      emailsToSend = selectedEmails
    }

    const token = getAuthToken()
    if (!token) {
      addNotification('You must be logged in', 'error')
      return
    }

    setSending(true)

    try {
      const res = await fetch(`${API}/api/studies/${studyId}/invite/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ participant_emails: emailsToSend })
      })

      if (!res.ok) {
        let m = `Invitation failed (${res.status})`
        try {
          const d = await res.json()
          m = d.detail || JSON.stringify(d)
        } catch {}
        addNotification(m, 'error')
        setSending(false)
        return
      }

      const result = await res.json()

      // Show detailed results
      const invitedCount = result.invited_count || 0
      const alreadyInvited = result.already_invited || []
      const notFound = result.not_found || []

      let message = `Successfully invited ${invitedCount} participant(s). Emails and notifications sent!`
      if (alreadyInvited.length > 0) {
        message += `\n${alreadyInvited.length} already invited`
      }
      if (notFound.length > 0) {
        message += `\n${notFound.length} not found`
      }

      addNotification(message, 'success')
      onInvited?.(invitedCount)

      // Clear selection/input
      if (inviteMode === 'manual') {
        setManualEmails('')
      } else {
        setSelectedEmails([])

        // Refresh participant list
        const params = new URLSearchParams()
        if (searchQuery) params.append('search', searchQuery)
        if (excludeEnrolled) params.append('exclude_enrolled', 'true')
        if (excludeInvited) params.append('exclude_invited', 'true')
        if (showTop10) params.append('limit', '10')
        else params.append('limit', '0')

        const refreshRes = await fetch(`${API}/api/studies/${studyId}/potential-participants/?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        })

        if (refreshRes.ok) {
          const data = await refreshRes.json()
          setParticipants(data.participants || [])
        }
      }
    } catch (e: any) {
      addNotification('Network error while sending invitations', 'error')
    } finally {
      setSending(false)
    }
  }

  const emailCount = inviteMode === 'manual'
    ? manualEmails.split(/[\n,;]+/).filter(e => e.trim()).length
    : selectedEmails.length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '70vh', overflowY: 'auto', padding: '4px' }}>
      {/* Mode Selection */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 16, fontWeight: 700 }}>Invitation Method</h3>
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            onClick={() => setInviteMode('list')}
            style={{
              flex: 1,
              padding: '12px 20px',
              borderRadius: 8,
              border: inviteMode === 'list' ? '2px solid #B0003A' : '1px solid var(--menu-bg)',
              background: inviteMode === 'list' ? 'rgba(176, 0, 58, 0.1)' : 'var(--menu-bg)',
              color: inviteMode === 'list' ? '#B0003A' : 'inherit',
              fontWeight: inviteMode === 'list' ? 600 : 400,
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            📋 Select from Participant List
          </button>
          <button
            onClick={() => setInviteMode('manual')}
            style={{
              flex: 1,
              padding: '12px 20px',
              borderRadius: 8,
              border: inviteMode === 'manual' ? '2px solid #B0003A' : '1px solid var(--menu-bg)',
              background: inviteMode === 'manual' ? 'rgba(176, 0, 58, 0.1)' : 'var(--menu-bg)',
              color: inviteMode === 'manual' ? '#B0003A' : 'inherit',
              fontWeight: inviteMode === 'manual' ? 600 : 400,
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            ✉️ Enter Email Addresses Manually
          </button>
        </div>
      </div>

      {/* Manual Email Mode */}
      {inviteMode === 'manual' && (
        <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
          <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 16, fontWeight: 700 }}>Enter Email Addresses</h3>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 14 }}>
            Participant Emails (one per line, or separated by commas/semicolons)
          </label>
          <textarea
            value={manualEmails}
            onChange={(e) => setManualEmails(e.target.value)}
            rows={8}
            placeholder={"participant1@example.com\nparticipant2@example.com\nparticipant3@example.com"}
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 6,
              border: '1px solid var(--menu-bg)',
              background: 'var(--menu-bg)',
              fontFamily: 'monospace',
              fontSize: 14
            }}
          />
          <div style={{ marginTop: 8, fontSize: 13, color: '#666' }}>
            {emailCount > 0 ? `${emailCount} email(s) entered` : 'No emails entered yet'}
          </div>
        </div>
      )}

      {/* Participant List Mode */}
      {inviteMode === 'list' && (
        <>
          {/* Search and Filter Section */}
          <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
            <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 700 }}>
              {showTop10 && !searchQuery ? 'Top 10 Best Participants' : 'Search Participants'}
            </h3>

        {/* Search Input */}
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
            Search by Name or Email
          </label>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type to search participants..."
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--menu-bg)', background: 'var(--menu-bg)' }}
          />
        </div>

        {/* Filter Options */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              id="show-top-10"
              checked={showTop10}
              onChange={(e) => setShowTop10(e.target.checked)}
              style={{ width: 16, height: 16, cursor: 'pointer' }}
            />
            <label htmlFor="show-top-10" style={{ fontSize: 14, cursor: 'pointer', fontWeight: 500 }}>
              Show top 10 only
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              id="exclude-enrolled"
              checked={excludeEnrolled}
              onChange={(e) => setExcludeEnrolled(e.target.checked)}
              style={{ width: 16, height: 16, cursor: 'pointer' }}
            />
            <label htmlFor="exclude-enrolled" style={{ fontSize: 14, cursor: 'pointer' }}>
              Exclude enrolled
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              id="exclude-invited"
              checked={excludeInvited}
              onChange={(e) => setExcludeInvited(e.target.checked)}
              style={{ width: 16, height: 16, cursor: 'pointer' }}
            />
            <label htmlFor="exclude-invited" style={{ fontSize: 14, cursor: 'pointer' }}>
              Exclude invited
            </label>
          </div>
        </div>
      </div>

      {/* Participant List Section */}
      <div style={{ borderBottom: '1px solid var(--menu-bg)', paddingBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Available Participants ({participants.length})
          </h3>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleSelectAll}
              disabled={loading || participants.length === 0}
              style={{
                padding: '6px 12px',
                fontSize: 13,
                borderRadius: 6,
                border: '1px solid var(--menu-bg)',
                background: 'transparent',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading || participants.length === 0 ? 0.5 : 1
              }}
            >
              Select All
            </button>
            <button
              onClick={handleDeselectAll}
              disabled={loading || selectedEmails.length === 0}
              style={{
                padding: '6px 12px',
                fontSize: 13,
                borderRadius: 6,
                border: '1px solid var(--menu-bg)',
                background: 'transparent',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading || selectedEmails.length === 0 ? 0.5 : 1
              }}
            >
              Deselect All
            </button>
          </div>
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: 40, color: '#666' }}>
            Loading participants...
          </div>
        )}

        {!loading && participants.length === 0 && (
          <div style={{ textAlign: 'center', padding: 40, color: '#666' }}>
            No participants found matching the criteria
          </div>
        )}

        {!loading && participants.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {participants.map(participant => {
              const isSelected = selectedEmails.includes(participant.email)
              const statusColor = participant.invitation_status === 'enrolled' ? '#28a745' :
                                  participant.invitation_status === 'invited' ? '#ffc107' : '#6c757d'

              return (
                <div
                  key={participant.user_id}
                  onClick={() => handleToggleParticipant(participant.email)}
                  style={{
                    padding: 12,
                    border: `2px solid ${isSelected ? '#B0003A' : 'var(--menu-bg)'}`,
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: isSelected ? 'rgba(176, 0, 58, 0.05)' : 'var(--menu-bg)',
                    transition: 'all 0.2s',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12
                  }}
                >
                  {/* Checkbox */}
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    style={{ width: 18, height: 18, cursor: 'pointer' }}
                  />

                  {/* Participant Info */}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>
                      {participant.full_name}
                    </div>
                    <div style={{ fontSize: 13, color: '#666' }}>
                      {participant.email}
                    </div>
                  </div>

                  {/* Quiz Score */}
                  <div style={{ textAlign: 'center', minWidth: 80 }}>
                    <div style={{ fontSize: 12, color: '#888', marginBottom: 2 }}>Quiz Score</div>
                    <div style={{ fontWeight: 600, fontSize: 16 }}>
                      {participant.avg_quiz_score.toFixed(1)}%
                    </div>
                  </div>

                  {/* Status Badge */}
                  <div
                    style={{
                      padding: '4px 12px',
                      borderRadius: 12,
                      fontSize: 12,
                      fontWeight: 600,
                      background: statusColor,
                      color: 'white',
                      minWidth: 80,
                      textAlign: 'center'
                    }}
                  >
                    {participant.invitation_status === 'enrolled' ? 'Enrolled' :
                     participant.invitation_status === 'invited' ? 'Invited' : 'Not Invited'}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
        </>
      )}

      {/* Selection Summary */}
      {emailCount > 0 && (
        <div style={{ padding: 12, background: 'rgba(176, 0, 58, 0.1)', borderRadius: 8, border: '1px solid #B0003A' }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            {emailCount} {inviteMode === 'manual' ? 'email(s) entered' : 'participant(s) selected'}
          </div>
          <div style={{ fontSize: 13, color: '#666' }}>
            Ready to send invitations (both email and in-app notifications will be sent)
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--menu-bg)', position: 'sticky', bottom: 0, background: 'var(--bg-color)', paddingBottom: 8 }}>
        <button
          type="button"
          onClick={handleSendInvitations}
          disabled={sending || emailCount === 0}
          style={{
            padding: '10px 20px',
            background: '#B0003A',
            color: 'white',
            border: 'none',
            borderRadius: 8,
            fontWeight: 600,
            cursor: sending || emailCount === 0 ? 'not-allowed' : 'pointer',
            opacity: sending || emailCount === 0 ? 0.6 : 1
          }}
        >
          {sending ? 'Sending Invitations...' : `Send Invitation${emailCount !== 1 ? 's' : ''} (${emailCount})`}
        </button>
        <button
          type="button"
          onClick={() => onCancel?.()}
          disabled={sending}
          style={{
            padding: '10px 20px',
            borderRadius: 8,
            border: '1px solid var(--menu-bg)',
            background: 'transparent',
            cursor: sending ? 'not-allowed' : 'pointer'
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
