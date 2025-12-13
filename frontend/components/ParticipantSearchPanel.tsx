import React, { useState, useEffect, useCallback } from 'react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

// Common filter options
const PROGRAMMING_LANGUAGES = [
  'Python', 'JavaScript', 'TypeScript', 'Java', 'C', 'C++', 'C#', 'Go', 'Rust',
  'Ruby', 'PHP', 'Swift', 'Kotlin', 'Scala', 'R', 'SQL'
]

const EXPERTISE_AREAS = [
  'Web Development', 'Mobile Development', 'Backend Development', 'Frontend Development',
  'Data Science', 'Machine Learning', 'Artificial Intelligence', 'DevOps',
  'Cloud Computing', 'Cybersecurity', 'Database Administration', 'Game Development'
]

const EDUCATION_LEVELS = [
  { value: 'high_school', label: 'High School' },
  { value: 'associate_degree', label: 'Associate Degree' },
  { value: 'bachelor_degree', label: "Bachelor's Degree" },
  { value: 'master_degree', label: "Master's Degree" },
  { value: 'doctorate', label: 'Doctorate (PhD)' },
  { value: 'postdoctoral', label: 'Postdoctoral' }
]

const SPOKEN_LANGUAGES = [
  'English', 'Turkish', 'German', 'French', 'Spanish', 'Chinese', 'Japanese', 'Korean', 'Arabic', 'Russian'
]

interface Participant {
  user_id: number
  email: string
  first_name: string
  last_name: string
  full_name: string
  role: string
  avg_quiz_score: number
  is_enrolled: boolean
  is_invited: boolean
  invitation_status: string
  background_info?: {
    education_level: string
    field_of_study: string
    programming_languages: Array<{ language: string; level: string; years: number }>
    frameworks_tools: Array<{ name: string; level: string }>
    years_of_programming_experience: number
    expertise_areas: string[]
    spoken_languages: Array<{ language: string; proficiency: string }>
    current_occupation: string
    questionnaire_completed: boolean
  }
}

interface ParticipantSearchPanelProps {
  studyId: number
  onSelect: (participants: Participant[]) => void
  selectedParticipants: number[]
  onInvite: (emails: string[]) => void
}

export default function ParticipantSearchPanel({
  studyId,
  onSelect,
  selectedParticipants,
  onInvite
}: ParticipantSearchPanelProps) {
  const [participants, setParticipants] = useState<Participant[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showFilters, setShowFilters] = useState(false)

  // Filter states
  const [searchQuery, setSearchQuery] = useState('')
  const [programmingLanguages, setProgrammingLanguages] = useState<string[]>([])
  const [minProgrammingYears, setMinProgrammingYears] = useState<number | null>(null)
  const [expertiseAreas, setExpertiseAreas] = useState<string[]>([])
  const [educationLevels, setEducationLevels] = useState<string[]>([])
  const [spokenLanguages, setSpokenLanguages] = useState<string[]>([])
  const [questionnaireCompleted, setQuestionnaireCompleted] = useState(false)
  const [excludeInvited, setExcludeInvited] = useState(true)

  // Selected for invitation
  const [selected, setSelected] = useState<number[]>([])

  const getAuthToken = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  }

  const fetchParticipants = useCallback(async () => {
    setLoading(true)
    setError(null)
    
    try {
      const token = getAuthToken()
      const params = new URLSearchParams()
      
      if (searchQuery) params.append('search', searchQuery)
      params.append('limit', '50')
      params.append('exclude_enrolled', 'true')
      params.append('exclude_invited', excludeInvited.toString())
      
      if (programmingLanguages.length > 0) {
        params.append('programming_languages', programmingLanguages.join(','))
      }
      if (minProgrammingYears !== null && minProgrammingYears > 0) {
        params.append('min_programming_years', minProgrammingYears.toString())
      }
      if (expertiseAreas.length > 0) {
        params.append('expertise_areas', expertiseAreas.join(','))
      }
      if (educationLevels.length > 0) {
        params.append('education_level', educationLevels.join(','))
      }
      if (spokenLanguages.length > 0) {
        params.append('spoken_languages', spokenLanguages.join(','))
      }
      if (questionnaireCompleted) {
        params.append('questionnaire_completed', 'true')
      }

      const res = await fetch(
        `${API}/api/projects/${studyId}/potential-participants/?${params.toString()}`,
        { headers: token ? { 'X-User-Id': token } : {} }
      )

      if (res.ok) {
        const data = await res.json()
        setParticipants(data.participants || [])
      } else {
        setError('Failed to fetch participants')
      }
    } catch (e) {
      setError('Error loading participants')
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [studyId, searchQuery, programmingLanguages, minProgrammingYears, expertiseAreas, educationLevels, spokenLanguages, questionnaireCompleted, excludeInvited])

  useEffect(() => {
    fetchParticipants()
  }, [fetchParticipants])

  const toggleSelection = (userId: number) => {
    setSelected(prev => 
      prev.includes(userId) 
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    )
  }

  const selectAll = () => {
    setSelected(participants.map(p => p.user_id))
  }

  const clearSelection = () => {
    setSelected([])
  }

  const handleInvite = () => {
    const emails = participants
      .filter(p => selected.includes(p.user_id))
      .map(p => p.email)
    onInvite(emails)
  }

  const toggleFilter = (arr: string[], setArr: (v: string[]) => void, value: string) => {
    if (arr.includes(value)) {
      setArr(arr.filter(v => v !== value))
    } else {
      setArr([...arr, value])
    }
  }

  const clearFilters = () => {
    setSearchQuery('')
    setProgrammingLanguages([])
    setMinProgrammingYears(null)
    setExpertiseAreas([])
    setEducationLevels([])
    setSpokenLanguages([])
    setQuestionnaireCompleted(false)
    setExcludeInvited(true)
  }

  const activeFilterCount = [
    programmingLanguages.length > 0,
    minProgrammingYears !== null && minProgrammingYears > 0,
    expertiseAreas.length > 0,
    educationLevels.length > 0,
    spokenLanguages.length > 0,
    questionnaireCompleted
  ].filter(Boolean).length

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ 
        padding: 20, 
        borderBottom: '1px solid var(--border)', 
        background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
        color: 'white'
      }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span>🔍</span> Find Participants
        </h3>
        <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: 14 }}>
          Search and filter participants by their background and skills
        </p>
      </div>

      {/* Search & Filter Bar */}
      <div style={{ padding: 16, borderBottom: '1px solid var(--border)', background: 'var(--bg)' }}>
        <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by name or email..."
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--panel-bg)',
              color: 'var(--text)',
              fontSize: 14
            }}
          />
          <button
            onClick={() => setShowFilters(!showFilters)}
            style={{
              padding: '10px 16px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: showFilters ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)' : 'var(--panel-bg)',
              color: showFilters ? 'white' : 'var(--text)',
              cursor: 'pointer',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            🎛️ Filters
            {activeFilterCount > 0 && (
              <span style={{
                background: showFilters ? 'rgba(255,255,255,0.2)' : 'var(--primary)',
                color: 'white',
                padding: '2px 8px',
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 600
              }}>
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Expanded Filters */}
        {showFilters && (
          <div style={{ 
            padding: 16, 
            background: 'var(--panel-bg)', 
            borderRadius: 12, 
            border: '1px solid var(--border)',
            marginTop: 8
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h4 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Advanced Filters</h4>
              <button
                onClick={clearFilters}
                style={{
                  padding: '4px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: 'var(--danger-bg)',
                  color: 'var(--danger)',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 500
                }}
              >
                Clear All
              </button>
            </div>

            {/* Programming Languages */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                💻 Programming Languages
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {PROGRAMMING_LANGUAGES.map(lang => (
                  <button
                    key={lang}
                    onClick={() => toggleFilter(programmingLanguages, setProgrammingLanguages, lang)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: programmingLanguages.includes(lang) ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: programmingLanguages.includes(lang) ? 'var(--primary-bg)' : 'var(--bg)',
                      color: programmingLanguages.includes(lang) ? 'var(--primary-text)' : 'var(--text)',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: programmingLanguages.includes(lang) ? 600 : 400
                    }}
                  >
                    {programmingLanguages.includes(lang) && '✓ '}{lang}
                  </button>
                ))}
              </div>
            </div>

            {/* Min Programming Experience */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                📅 Minimum Years of Programming Experience
              </label>
              <input
                type="number"
                value={minProgrammingYears || ''}
                onChange={e => setMinProgrammingYears(e.target.value ? parseInt(e.target.value) : null)}
                placeholder="e.g., 2"
                min={0}
                max={50}
                style={{
                  width: 120,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: 14
                }}
              />
            </div>

            {/* Expertise Areas */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                🎯 Expertise Areas
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {EXPERTISE_AREAS.map(area => (
                  <button
                    key={area}
                    onClick={() => toggleFilter(expertiseAreas, setExpertiseAreas, area)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: expertiseAreas.includes(area) ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: expertiseAreas.includes(area) ? 'var(--primary-bg)' : 'var(--bg)',
                      color: expertiseAreas.includes(area) ? 'var(--primary-text)' : 'var(--text)',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: expertiseAreas.includes(area) ? 600 : 400
                    }}
                  >
                    {expertiseAreas.includes(area) && '✓ '}{area}
                  </button>
                ))}
              </div>
            </div>

            {/* Education Level */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                🎓 Education Level
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {EDUCATION_LEVELS.map(level => (
                  <button
                    key={level.value}
                    onClick={() => toggleFilter(educationLevels, setEducationLevels, level.value)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: educationLevels.includes(level.value) ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: educationLevels.includes(level.value) ? 'var(--purple-bg)' : 'var(--bg)',
                      color: educationLevels.includes(level.value) ? 'var(--primary-dark)' : 'var(--text)',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: educationLevels.includes(level.value) ? 600 : 400
                    }}
                  >
                    {educationLevels.includes(level.value) && '✓ '}{level.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Spoken Languages */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                🌍 Spoken Languages
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {SPOKEN_LANGUAGES.map(lang => (
                  <button
                    key={lang}
                    onClick={() => toggleFilter(spokenLanguages, setSpokenLanguages, lang)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 16,
                      border: spokenLanguages.includes(lang) ? '2px solid var(--warning)' : '1px solid var(--border)',
                      background: spokenLanguages.includes(lang) ? 'var(--warning-bg)' : 'var(--bg)',
                      color: spokenLanguages.includes(lang) ? 'var(--warning-text)' : 'var(--text)',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: spokenLanguages.includes(lang) ? 600 : 400
                    }}
                  >
                    {spokenLanguages.includes(lang) && '✓ '}{lang}
                  </button>
                ))}
              </div>
            </div>

            {/* Additional Options */}
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={questionnaireCompleted}
                  onChange={e => setQuestionnaireCompleted(e.target.checked)}
                  style={{ width: 16, height: 16, cursor: 'pointer' }}
                />
                <span>Only completed profiles</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={excludeInvited}
                  onChange={e => setExcludeInvited(e.target.checked)}
                  style={{ width: 16, height: 16, cursor: 'pointer' }}
                />
                <span>Exclude already invited</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
            Searching participants...
          </div>
        ) : error ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--danger)' }}>
            {error}
          </div>
        ) : participants.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🔍</div>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>No participants found</div>
            <div style={{ fontSize: 14 }}>Try adjusting your search criteria or filters</div>
          </div>
        ) : (
          <>
            {/* Selection Controls */}
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              marginBottom: 12,
              padding: '8px 12px',
              background: 'var(--bg)',
              borderRadius: 8
            }}>
              <div style={{ fontSize: 14, color: 'var(--muted)' }}>
                Found <strong>{participants.length}</strong> participants
                {selected.length > 0 && (
                  <span style={{ marginLeft: 8, color: 'var(--primary)' }}>
                    • <strong>{selected.length}</strong> selected
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={selectAll}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--panel-bg)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    fontSize: 12
                  }}
                >
                  Select All
                </button>
                <button
                  onClick={clearSelection}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--panel-bg)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    fontSize: 12
                  }}
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Participant List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {participants.map(p => (
                <div
                  key={p.user_id}
                  onClick={() => toggleSelection(p.user_id)}
                  style={{
                    padding: 16,
                    background: selected.includes(p.user_id) ? 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)' : 'var(--panel-bg)',
                    border: selected.includes(p.user_id) ? '2px solid var(--primary)' : '1px solid var(--border)',
                    borderRadius: 12,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                    <div style={{ display: 'flex', gap: 12 }}>
                      <div style={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        background: selected.includes(p.user_id) 
                          ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)' 
                          : 'linear-gradient(135deg, var(--border) 0%, var(--disabled-bg) 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: selected.includes(p.user_id) ? 'white' : 'var(--muted)',
                        fontWeight: 600,
                        fontSize: 14
                      }}>
                        {selected.includes(p.user_id) ? '✓' : (p.first_name?.[0] || p.email[0]).toUpperCase()}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, marginBottom: 2 }}>{p.full_name}</div>
                        <div style={{ fontSize: 13, color: 'var(--muted)' }}>{p.email}</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      {p.background_info?.questionnaire_completed ? (
                        <span style={{
                          padding: '4px 8px',
                          background: 'var(--info-bg)',
                          color: 'var(--primary-text)',
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 600
                        }}>
                          ✓ Profile Complete
                        </span>
                      ) : (
                        <span style={{
                          padding: '4px 8px',
                          background: 'var(--hover-bg)',
                          color: 'var(--muted)',
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 500
                        }}>
                          No Profile
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Background Info Summary */}
                  {p.background_info && (
                    <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {/* Programming Languages */}
                      {p.background_info.programming_languages?.slice(0, 4).map((pl, i) => (
                        <span key={i} style={{
                          padding: '3px 8px',
                          background: 'var(--primary-bg)',
                          border: '1px solid var(--primary-border)',
                          borderRadius: 12,
                          fontSize: 11,
                          color: 'var(--primary-text)'
                        }}>
                          {pl.language}
                        </span>
                      ))}
                      {(p.background_info.programming_languages?.length || 0) > 4 && (
                        <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                          +{p.background_info.programming_languages.length - 4} more
                        </span>
                      )}
                      
                      {/* Expertise Areas */}
                      {p.background_info.expertise_areas?.slice(0, 2).map((area, i) => (
                        <span key={i} style={{
                          padding: '3px 8px',
                          background: 'var(--primary-bg)',
                          border: '1px solid var(--info-bg)',
                          borderRadius: 12,
                          fontSize: 11,
                          color: 'var(--primary-text)'
                        }}>
                          {area}
                        </span>
                      ))}
                      
                      {/* Experience */}
                      {p.background_info.years_of_programming_experience && (
                        <span style={{
                          padding: '3px 8px',
                          background: 'var(--purple-bg)',
                          border: '1px solid var(--primary-border)',
                          borderRadius: 12,
                          fontSize: 11,
                          color: 'var(--primary)'
                        }}>
                          {p.background_info.years_of_programming_experience}+ yrs exp
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Footer - Invite Button */}
      {selected.length > 0 && (
        <div style={{
          padding: 16,
          borderTop: '1px solid var(--border)',
          background: 'var(--panel-bg)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ fontSize: 14 }}>
            <strong>{selected.length}</strong> participant{selected.length > 1 ? 's' : ''} selected
          </div>
          <button
            onClick={handleInvite}
            style={{
              padding: '12px 24px',
              borderRadius: 8,
              border: 'none',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
              color: 'white',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14,
              boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
            }}
          >
            📧 Send Invitations ({selected.length})
          </button>
        </div>
      )}
    </div>
  )
}
