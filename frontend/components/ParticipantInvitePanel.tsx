import React, { useState, useEffect } from 'react'
import { useNotification } from '../contexts/NotificationContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

type BackgroundInfo = {
  education_level?: string
  field_of_study?: string
  programming_languages?: Array<{ language: string; level: string; years: number }>
  expertise_areas?: string[]
  spoken_languages?: string[]
  professional_experience_years?: number
  industry_experience?: string
  research_experience?: string
  questionnaire_completed?: boolean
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
  background_info?: BackgroundInfo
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
  
  // Advanced background filter states
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [selectedProgrammingLanguages, setSelectedProgrammingLanguages] = useState<string[]>([])
  const [minProgrammingYears, setMinProgrammingYears] = useState<number | ''>('')
  const [selectedExpertiseAreas, setSelectedExpertiseAreas] = useState<string[]>([])
  const [selectedEducationLevels, setSelectedEducationLevels] = useState<string[]>([])
  const [selectedSpokenLanguages, setSelectedSpokenLanguages] = useState<string[]>([])
  const [onlyWithQuestionnaire, setOnlyWithQuestionnaire] = useState(false)

  // Available options for filters
  const programmingLanguageOptions = [
    'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'C#', 'Go', 'Rust', 'Ruby', 'PHP', 
    'Swift', 'Kotlin', 'Scala', 'R', 'MATLAB', 'SQL', 'HTML/CSS', 'Shell/Bash', 'Perl', 'Haskell'
  ]
  
  const expertiseAreaOptions = [
    'Web Development', 'Mobile Development', 'Data Science', 'Machine Learning', 'AI/Deep Learning',
    'Cloud Computing', 'DevOps', 'System Administration', 'Database Management', 'Cybersecurity',
    'Game Development', 'Embedded Systems', 'IoT', 'Blockchain', 'UI/UX Design', 'Testing/QA'
  ]
  
  const educationLevelOptions = [
    'high_school', 'associate', 'bachelor', 'master', 'doctorate', 'other'
  ]
  const educationLevelLabels: Record<string, string> = {
    'high_school': 'High School',
    'associate': 'Associate Degree',
    'bachelor': 'Bachelor\'s Degree',
    'master': 'Master\'s Degree',
    'doctorate': 'Doctorate (PhD)',
    'other': 'Other'
  }
  
  const spokenLanguageOptions = [
    'English', 'Spanish', 'Mandarin', 'Hindi', 'French', 'German', 'Japanese', 'Korean',
    'Portuguese', 'Russian', 'Arabic', 'Turkish', 'Italian', 'Dutch', 'Polish', 'Other'
  ]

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
        
        // Advanced background filters
        if (selectedProgrammingLanguages.length > 0) {
          params.append('programming_languages', selectedProgrammingLanguages.join(','))
        }
        if (minProgrammingYears !== '' && minProgrammingYears > 0) {
          params.append('min_programming_years', String(minProgrammingYears))
        }
        if (selectedExpertiseAreas.length > 0) {
          params.append('expertise_areas', selectedExpertiseAreas.join(','))
        }
        if (selectedEducationLevels.length > 0) {
          params.append('education_level', selectedEducationLevels.join(','))
        }
        if (selectedSpokenLanguages.length > 0) {
          params.append('spoken_languages', selectedSpokenLanguages.join(','))
        }
        if (onlyWithQuestionnaire) {
          params.append('questionnaire_completed', 'true')
        }

        const res = await fetch(`${API}/api/studies/${studyId}/potential-participants/?${params.toString()}`, {
          headers: { 'X-User-Id': token }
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
  }, [studyId, searchQuery, excludeEnrolled, excludeInvited, showTop10, inviteMode, 
      selectedProgrammingLanguages, minProgrammingYears, selectedExpertiseAreas, 
      selectedEducationLevels, selectedSpokenLanguages, onlyWithQuestionnaire])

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
          'X-User-Id': token,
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
          headers: { 'X-User-Id': token }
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
              border: inviteMode === 'list' ? '2px solid var(--primary)' : '1px solid var(--border)',
              background: inviteMode === 'list' ? 'var(--primary-bg)' : 'var(--panel-bg)',
              color: inviteMode === 'list' ? 'var(--primary)' : 'var(--text)',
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
              border: inviteMode === 'manual' ? '2px solid var(--primary)' : '1px solid var(--border)',
              background: inviteMode === 'manual' ? 'var(--primary-bg)' : 'var(--panel-bg)',
              color: inviteMode === 'manual' ? 'var(--primary)' : 'var(--text)',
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
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              fontFamily: 'monospace',
              fontSize: 14
            }}
          />
          <div style={{ marginTop: 8, fontSize: 13, color: 'var(--muted)' }}>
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
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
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
          
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              id="only-questionnaire"
              checked={onlyWithQuestionnaire}
              onChange={(e) => setOnlyWithQuestionnaire(e.target.checked)}
              style={{ width: 16, height: 16, cursor: 'pointer' }}
            />
            <label htmlFor="only-questionnaire" style={{ fontSize: 14, cursor: 'pointer' }}>
              Only with completed questionnaire
            </label>
          </div>
        </div>
        
        {/* Advanced Filters Toggle */}
        <div style={{ marginTop: 16 }}>
          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 16px',
              background: showAdvancedFilters ? 'var(--primary-bg)' : 'var(--panel-bg)',
              border: showAdvancedFilters ? '2px solid var(--primary)' : '1px solid var(--border)',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14,
              color: showAdvancedFilters ? 'var(--primary)' : 'var(--text)'
            }}
          >
            🎯 {showAdvancedFilters ? 'Hide' : 'Show'} Advanced Filters (Background Info)
            <span style={{ fontSize: 12 }}>{showAdvancedFilters ? '▲' : '▼'}</span>
          </button>
        </div>
        
        {/* Advanced Filters Panel */}
        {showAdvancedFilters && (
          <div style={{ 
            marginTop: 16, 
            padding: 16, 
            background: 'var(--bg)', 
            borderRadius: 8,
            border: '1px solid var(--border)'
          }}>
            <h4 style={{ margin: '0 0 16px 0', fontSize: 15, fontWeight: 600, color: 'var(--primary)' }}>
              🎓 Filter by Background Information
            </h4>
            
            {/* Programming Languages Filter */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
                💻 Programming Languages
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {programmingLanguageOptions.map(lang => (
                  <button
                    key={lang}
                    onClick={() => {
                      setSelectedProgrammingLanguages(prev => 
                        prev.includes(lang) ? prev.filter(l => l !== lang) : [...prev, lang]
                      )
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: selectedProgrammingLanguages.includes(lang) ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: selectedProgrammingLanguages.includes(lang) ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                      color: selectedProgrammingLanguages.includes(lang) ? 'var(--primary)' : 'inherit',
                      fontSize: 13,
                      cursor: 'pointer',
                      fontWeight: selectedProgrammingLanguages.includes(lang) ? 600 : 400
                    }}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
            
            {/* Min Years Experience */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
                📅 Minimum Years of Programming Experience
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={minProgrammingYears}
                onChange={(e) => setMinProgrammingYears(e.target.value ? parseInt(e.target.value) : '')}
                placeholder="Any experience level"
                style={{
                  width: 200,
                  padding: 10,
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--panel-bg)'
                }}
              />
            </div>
            
            {/* Expertise Areas Filter */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
                🎯 Expertise Areas
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {expertiseAreaOptions.map(area => (
                  <button
                    key={area}
                    onClick={() => {
                      setSelectedExpertiseAreas(prev => 
                        prev.includes(area) ? prev.filter(a => a !== area) : [...prev, area]
                      )
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: selectedExpertiseAreas.includes(area) ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: selectedExpertiseAreas.includes(area) ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                      color: selectedExpertiseAreas.includes(area) ? 'var(--primary)' : 'inherit',
                      fontSize: 13,
                      cursor: 'pointer',
                      fontWeight: selectedExpertiseAreas.includes(area) ? 600 : 400
                    }}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>
            
            {/* Education Level Filter */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
                🎓 Education Level
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {educationLevelOptions.map(level => (
                  <button
                    key={level}
                    onClick={() => {
                      setSelectedEducationLevels(prev => 
                        prev.includes(level) ? prev.filter(l => l !== level) : [...prev, level]
                      )
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: selectedEducationLevels.includes(level) ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: selectedEducationLevels.includes(level) ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                      color: selectedEducationLevels.includes(level) ? 'var(--primary)' : 'inherit',
                      fontSize: 13,
                      cursor: 'pointer',
                      fontWeight: selectedEducationLevels.includes(level) ? 600 : 400
                    }}
                  >
                    {educationLevelLabels[level]}
                  </button>
                ))}
              </div>
            </div>
            
            {/* Spoken Languages Filter */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, fontSize: 14 }}>
                🌍 Spoken Languages
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {spokenLanguageOptions.map(lang => (
                  <button
                    key={lang}
                    onClick={() => {
                      setSelectedSpokenLanguages(prev => 
                        prev.includes(lang) ? prev.filter(l => l !== lang) : [...prev, lang]
                      )
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: selectedSpokenLanguages.includes(lang) ? '2px solid var(--warning)' : '1px solid var(--border)',
                      background: selectedSpokenLanguages.includes(lang) ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                      color: selectedSpokenLanguages.includes(lang) ? 'var(--warning)' : 'inherit',
                      fontSize: 13,
                      cursor: 'pointer',
                      fontWeight: selectedSpokenLanguages.includes(lang) ? 600 : 400
                    }}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
            
            {/* Clear Filters Button */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button
                onClick={() => {
                  setSelectedProgrammingLanguages([])
                  setMinProgrammingYears('')
                  setSelectedExpertiseAreas([])
                  setSelectedEducationLevels([])
                  setSelectedSpokenLanguages([])
                  setOnlyWithQuestionnaire(false)
                }}
                style={{
                  padding: '8px 16px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: 13
                }}
              >
                Clear All Filters
              </button>
            </div>
            
            {/* Active Filters Summary */}
            {(selectedProgrammingLanguages.length > 0 || minProgrammingYears !== '' || 
              selectedExpertiseAreas.length > 0 || selectedEducationLevels.length > 0 || 
              selectedSpokenLanguages.length > 0) && (
              <div style={{ 
                marginTop: 12, 
                padding: 12, 
                background: 'var(--primary-bg)', 
                borderRadius: 6,
                fontSize: 13,
                color: 'var(--text)'
              }}>
                <strong>Active Filters:</strong>
                {selectedProgrammingLanguages.length > 0 && (
                  <span style={{ marginLeft: 8 }}>Languages: {selectedProgrammingLanguages.join(', ')}</span>
                )}
                {minProgrammingYears !== '' && (
                  <span style={{ marginLeft: 8 }}>Min {minProgrammingYears}+ years exp</span>
                )}
                {selectedExpertiseAreas.length > 0 && (
                  <span style={{ marginLeft: 8 }}>• Expertise: {selectedExpertiseAreas.join(', ')}</span>
                )}
                {selectedEducationLevels.length > 0 && (
                  <span style={{ marginLeft: 8 }}>• Education: {selectedEducationLevels.map(l => educationLevelLabels[l]).join(', ')}</span>
                )}
                {selectedSpokenLanguages.length > 0 && (
                  <span style={{ marginLeft: 8 }}>• Languages: {selectedSpokenLanguages.join(', ')}</span>
                )}
              </div>
            )}
          </div>
        )}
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
                border: '1px solid var(--border)',
                background: 'var(--panel-bg)',
                color: 'var(--text)',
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
                border: '1px solid var(--border)',
                background: 'var(--panel-bg)',
                color: 'var(--text)',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading || selectedEmails.length === 0 ? 0.5 : 1
              }}
            >
              Deselect All
            </button>
          </div>
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
            Loading participants...
          </div>
        )}

        {!loading && participants.length === 0 && (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
            No participants found matching the criteria
          </div>
        )}

        {!loading && participants.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {participants.map(participant => {
              const isSelected = selectedEmails.includes(participant.email)
              const statusColor = participant.invitation_status === 'enrolled' ? 'var(--success)' :
                                  participant.invitation_status === 'invited' ? 'var(--warning)' : 'var(--muted)'

              return (
                <div
                  key={participant.user_id}
                  onClick={() => handleToggleParticipant(participant.email)}
                  style={{
                    padding: 12,
                    border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: isSelected ? 'var(--primary-bg)' : 'var(--panel-bg)',
                    transition: 'all 0.2s',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 12
                  }}
                >
                  {/* Checkbox */}
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    style={{ width: 18, height: 18, cursor: 'pointer', marginTop: 4 }}
                  />

                  {/* Participant Info */}
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontWeight: 600 }}>{participant.full_name}</span>
                      {participant.background_info?.questionnaire_completed && (
                        <span title="Questionnaire completed" style={{ fontSize: 12 }}>✅</span>
                      )}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 6 }}>
                      {participant.email}
                    </div>
                    
                    {/* Background Info Tags */}
                    {participant.background_info && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                        {/* Education */}
                        {participant.background_info.education_level && (
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: 10,
                            fontSize: 11,
                            background: 'rgba(59, 130, 246, 0.15)',
                            color: 'var(--primary)',
                            fontWeight: 500
                          }}>
                            🎓 {educationLevelLabels[participant.background_info.education_level] || participant.background_info.education_level}
                          </span>
                        )}
                        
                        {/* Programming Languages (top 3) */}
                        {participant.background_info.programming_languages && 
                         participant.background_info.programming_languages.length > 0 && (
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: 10,
                            fontSize: 11,
                            background: 'rgba(59, 130, 246, 0.15)',
                            color: 'var(--primary)',
                            fontWeight: 500
                          }}>
                            💻 {participant.background_info.programming_languages
                              .slice(0, 3)
                              .map(p => p.language)
                              .join(', ')}
                            {participant.background_info.programming_languages.length > 3 && 
                              ` +${participant.background_info.programming_languages.length - 3}`}
                          </span>
                        )}
                        
                        {/* Years Experience */}
                        {participant.background_info.programming_languages && 
                         participant.background_info.programming_languages.length > 0 && (
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: 10,
                            fontSize: 11,
                            background: 'rgba(245, 158, 11, 0.15)',
                            color: 'var(--warning)',
                            fontWeight: 500
                          }}>
                            📅 {Math.max(...participant.background_info.programming_languages.map(p => p.years || 0))}+ yrs
                          </span>
                        )}
                        
                        {/* Expertise Areas (top 2) */}
                        {participant.background_info.expertise_areas && 
                         participant.background_info.expertise_areas.length > 0 && (
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: 10,
                            fontSize: 11,
                            background: 'rgba(59, 130, 246, 0.15)',
                            color: 'var(--primary)',
                            fontWeight: 500
                          }}>
                            🎯 {participant.background_info.expertise_areas.slice(0, 2).join(', ')}
                            {participant.background_info.expertise_areas.length > 2 && 
                              ` +${participant.background_info.expertise_areas.length - 2}`}
                          </span>
                        )}
                      </div>
                    )}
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
        <div style={{ padding: 12, background: 'var(--primary-bg)', borderRadius: 8, border: '1px solid var(--primary)' }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            {emailCount} {inviteMode === 'manual' ? 'email(s) entered' : 'participant(s) selected'}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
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
            background: 'var(--primary)',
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
            border: '1px solid var(--border)',
            background: 'var(--panel-bg)',
            color: 'var(--text)',
            cursor: sending ? 'not-allowed' : 'pointer'
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
