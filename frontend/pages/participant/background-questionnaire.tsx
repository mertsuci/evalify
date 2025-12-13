import Head from 'next/head'
import NextImage from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

// Common programming languages
const PROGRAMMING_LANGUAGES = [
  'Python', 'JavaScript', 'TypeScript', 'Java', 'C', 'C++', 'C#', 'Go', 'Rust',
  'Ruby', 'PHP', 'Swift', 'Kotlin', 'Scala', 'R', 'MATLAB', 'SQL', 'HTML/CSS',
  'Shell/Bash', 'Perl', 'Haskell', 'Lua', 'Dart', 'Objective-C', 'Assembly'
]

// Experience levels
const EXPERIENCE_LEVELS = [
  { value: 'beginner', label: 'Beginner (< 1 year)' },
  { value: 'intermediate', label: 'Intermediate (1-3 years)' },
  { value: 'advanced', label: 'Advanced (3-5 years)' },
  { value: 'expert', label: 'Expert (5+ years)' }
]

// Education levels
const EDUCATION_LEVELS = [
  { value: 'high_school', label: 'High School' },
  { value: 'associate_degree', label: 'Associate Degree' },
  { value: 'bachelor_degree', label: "Bachelor's Degree" },
  { value: 'master_degree', label: "Master's Degree" },
  { value: 'doctorate', label: 'Doctorate (PhD)' },
  { value: 'postdoctoral', label: 'Postdoctoral' },
  { value: 'other', label: 'Other' }
]

// Language proficiency levels
const LANGUAGE_PROFICIENCY = [
  { value: 'native', label: 'Native' },
  { value: 'fluent', label: 'Fluent' },
  { value: 'advanced', label: 'Advanced' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'basic', label: 'Basic' }
]

// Common spoken languages
const SPOKEN_LANGUAGES = [
  'English', 'Turkish', 'German', 'French', 'Spanish', 'Chinese', 'Japanese',
  'Korean', 'Arabic', 'Russian', 'Portuguese', 'Italian', 'Hindi', 'Dutch'
]

// Areas of expertise
const EXPERTISE_AREAS = [
  'Web Development', 'Mobile Development', 'Backend Development', 'Frontend Development',
  'Full Stack Development', 'Data Science', 'Machine Learning', 'Artificial Intelligence',
  'DevOps', 'Cloud Computing', 'Cybersecurity', 'Database Administration',
  'System Administration', 'Game Development', 'Embedded Systems', 'IoT',
  'Blockchain', 'Computer Vision', 'Natural Language Processing', 'Robotics',
  'Software Testing/QA', 'UI/UX Design', 'Project Management', 'Technical Writing'
]

// Frameworks and tools
const FRAMEWORKS_TOOLS = [
  'React', 'Vue.js', 'Angular', 'Next.js', 'Node.js', 'Express.js', 'Django',
  'Flask', 'Spring Boot', 'Laravel', '.NET', 'Ruby on Rails', 'FastAPI',
  'TensorFlow', 'PyTorch', 'Scikit-learn', 'Pandas', 'NumPy', 'Docker',
  'Kubernetes', 'AWS', 'Azure', 'Google Cloud', 'Git', 'Jenkins', 'Terraform'
]

// Study types
const STUDY_TYPES = [
  { value: 'annotation', label: 'Code Annotation' },
  { value: 'comparison', label: 'Code Comparison' },
  { value: 'rating', label: 'Code Rating' },
  { value: 'review', label: 'Code Review' },
  { value: 'survey', label: 'Survey' },
  { value: 'experiment', label: 'Experiment' }
]

interface ProgrammingLanguage {
  language: string
  level: string
  years: number
}

interface SpokenLanguage {
  language: string
  proficiency: string
}

interface FrameworkTool {
  name: string
  level: string
}

interface BackgroundInfo {
  education_level: string
  field_of_study: string
  institution: string
  graduation_year: number | null
  programming_languages: ProgrammingLanguage[]
  frameworks_tools: FrameworkTool[]
  years_of_programming_experience: number | null
  expertise_areas: string[]
  spoken_languages: SpokenLanguage[]
  current_occupation: string
  industry: string
  years_of_professional_experience: number | null
  has_research_experience: boolean
  research_areas: string[]
  publications_count: number
  interests: string[]
  bio: string
  availability_hours_per_week: number | null
  preferred_study_types: string[]
}

export default function BackgroundQuestionnaire() {
  const router = useRouter()
  const { user } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { edit } = router.query
  const [step, setStep] = useState(0) // Start at step 0 (CV upload option)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // CV Upload states
  const [cvFile, setCvFile] = useState<File | null>(null)
  const [cvParsing, setCvParsing] = useState(false)
  const [cvError, setCvError] = useState<string | null>(null)
  const [cvSuccess, setCvSuccess] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  
  const [formData, setFormData] = useState<BackgroundInfo>({
    education_level: '',
    field_of_study: '',
    institution: '',
    graduation_year: null,
    programming_languages: [],
    frameworks_tools: [],
    years_of_programming_experience: null,
    expertise_areas: [],
    spoken_languages: [],
    current_occupation: '',
    industry: '',
    years_of_professional_experience: null,
    has_research_experience: false,
    research_areas: [],
    publications_count: 0,
    interests: [],
    bio: '',
    availability_hours_per_week: null,
    preferred_study_types: []
  })

  // New programming language entry
  const [newProgLang, setNewProgLang] = useState({ language: '', level: 'intermediate', years: 1 })
  const [newSpokenLang, setNewSpokenLang] = useState({ language: '', proficiency: 'intermediate' })
  const [newFramework, setNewFramework] = useState({ name: '', level: 'intermediate' })

  const getAuthToken = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  }

  // Load existing data
  useEffect(() => {
    const loadExistingData = async () => {
      setLoading(true)
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/participant/background-info/`, {
          headers: token ? { 'X-User-Id': token } : {}
        })
        if (res.ok) {
          const data = await res.json()
          if (data.questionnaire_completed && !edit) {
            // Already completed, redirect to home
            router.push('/participant/home')
            return
          }
          setFormData({
            education_level: data.education_level || '',
            field_of_study: data.field_of_study || '',
            institution: data.institution || '',
            graduation_year: data.graduation_year || null,
            programming_languages: data.programming_languages || [],
            frameworks_tools: data.frameworks_tools || [],
            years_of_programming_experience: data.years_of_programming_experience || null,
            expertise_areas: data.expertise_areas || [],
            spoken_languages: data.spoken_languages || [],
            current_occupation: data.current_occupation || '',
            industry: data.industry || '',
            years_of_professional_experience: data.years_of_professional_experience || null,
            has_research_experience: data.has_research_experience || false,
            research_areas: data.research_areas || [],
            publications_count: data.publications_count || 0,
            interests: data.interests || [],
            bio: data.bio || '',
            availability_hours_per_week: data.availability_hours_per_week || null,
            preferred_study_types: data.preferred_study_types || []
          })
        }
      } catch (e) {
        console.error('Failed to load background info:', e)
      } finally {
        setLoading(false)
      }
    }
    loadExistingData()
  }, [])

  const addProgrammingLanguage = () => {
    if (newProgLang.language && !formData.programming_languages.find(pl => pl.language === newProgLang.language)) {
      setFormData({
        ...formData,
        programming_languages: [...formData.programming_languages, { ...newProgLang }]
      })
      setNewProgLang({ language: '', level: 'intermediate', years: 1 })
    }
  }

  const removeProgrammingLanguage = (lang: string) => {
    setFormData({
      ...formData,
      programming_languages: formData.programming_languages.filter(pl => pl.language !== lang)
    })
  }

  const addSpokenLanguage = () => {
    if (newSpokenLang.language && !formData.spoken_languages.find(sl => sl.language === newSpokenLang.language)) {
      setFormData({
        ...formData,
        spoken_languages: [...formData.spoken_languages, { ...newSpokenLang }]
      })
      setNewSpokenLang({ language: '', proficiency: 'intermediate' })
    }
  }

  const removeSpokenLanguage = (lang: string) => {
    setFormData({
      ...formData,
      spoken_languages: formData.spoken_languages.filter(sl => sl.language !== lang)
    })
  }

  const addFramework = () => {
    if (newFramework.name && !formData.frameworks_tools.find(ft => ft.name === newFramework.name)) {
      setFormData({
        ...formData,
        frameworks_tools: [...formData.frameworks_tools, { ...newFramework }]
      })
      setNewFramework({ name: '', level: 'intermediate' })
    }
  }

  const removeFramework = (name: string) => {
    setFormData({
      ...formData,
      frameworks_tools: formData.frameworks_tools.filter(ft => ft.name !== name)
    })
  }

  const toggleExpertiseArea = (area: string) => {
    if (formData.expertise_areas.includes(area)) {
      setFormData({
        ...formData,
        expertise_areas: formData.expertise_areas.filter(a => a !== area)
      })
    } else {
      setFormData({
        ...formData,
        expertise_areas: [...formData.expertise_areas, area]
      })
    }
  }

  const toggleStudyType = (type: string) => {
    if (formData.preferred_study_types.includes(type)) {
      setFormData({
        ...formData,
        preferred_study_types: formData.preferred_study_types.filter(t => t !== type)
      })
    } else {
      setFormData({
        ...formData,
        preferred_study_types: [...formData.preferred_study_types, type]
      })
    }
  }

  // CV Upload handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0])
    }
  }

  const handleFileSelect = (file: File) => {
    const allowedTypes = ['.pdf', '.txt', '.doc', '.docx']
    const fileName = file.name.toLowerCase()
    if (!allowedTypes.some(ext => fileName.endsWith(ext))) {
      setCvError('Invalid file type. Supported: PDF, TXT, DOC, DOCX')
      return
    }
    if (file.size > 10 * 1024 * 1024) { // 10MB limit
      setCvError('File size too large. Maximum: 10MB')
      return
    }
    setCvFile(file)
    setCvError(null)
    setCvSuccess(false)
  }

  const handleCvUpload = async () => {
    if (!cvFile) return
    
    setCvParsing(true)
    setCvError(null)
    setCvSuccess(false)
    
    try {
      const token = getAuthToken()
      const formDataUpload = new FormData()
      formDataUpload.append('cv_file', cvFile)
      
      const res = await fetch(`${API}/api/participant/parse-cv/`, {
        method: 'POST',
        headers: token ? { 'X-User-Id': token } : {},
        body: formDataUpload
      })
      
      const data = await res.json()
      
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to parse CV')
      }
      
      // Merge parsed data with existing form data
      const parsed = data.parsed_data
      setFormData(prev => ({
        ...prev,
        education_level: parsed.education_level || prev.education_level,
        field_of_study: parsed.field_of_study || prev.field_of_study,
        institution: parsed.institution || prev.institution,
        graduation_year: parsed.graduation_year || prev.graduation_year,
        programming_languages: parsed.programming_languages?.length > 0 
          ? parsed.programming_languages 
          : prev.programming_languages,
        frameworks_tools: parsed.frameworks_tools?.length > 0 
          ? parsed.frameworks_tools 
          : prev.frameworks_tools,
        years_of_programming_experience: parsed.years_of_programming_experience || prev.years_of_programming_experience,
        expertise_areas: parsed.expertise_areas?.length > 0 
          ? parsed.expertise_areas 
          : prev.expertise_areas,
        spoken_languages: parsed.spoken_languages?.length > 0 
          ? parsed.spoken_languages 
          : prev.spoken_languages,
        current_occupation: parsed.current_occupation || prev.current_occupation,
        industry: parsed.industry || prev.industry,
        years_of_professional_experience: parsed.years_of_professional_experience || prev.years_of_professional_experience,
        has_research_experience: parsed.has_research_experience ?? prev.has_research_experience,
        research_areas: parsed.research_areas?.length > 0 
          ? parsed.research_areas 
          : prev.research_areas,
        publications_count: parsed.publications_count || prev.publications_count,
        interests: parsed.interests?.length > 0 
          ? parsed.interests 
          : prev.interests,
        bio: parsed.bio || prev.bio
      }))
      
      setCvSuccess(true)
      // Move to step 1 after successful parsing
      setTimeout(() => {
        setStep(1)
      }, 1500)
      
    } catch (e: any) {
      console.error('CV parse error:', e)
      setCvError(e.message || 'Failed to parse CV. Please fill the form manually.')
    } finally {
      setCvParsing(false)
    }
  }

  const skipCvUpload = () => {
    setStep(1)
  }

  const saveProgress = async (complete: boolean = false) => {
    setSaving(true)
    setError(null)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/participant/background-info/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {})
        },
        body: JSON.stringify({
          ...formData,
          complete_questionnaire: complete
        })
      })
      
      if (!res.ok) {
        throw new Error('Failed to save')
      }
      
      if (complete) {
        router.push('/participant/home')
      }
    } catch (e) {
      setError('Failed to save your information. Please try again.')
      console.error('Save error:', e)
    } finally {
      setSaving(false)
    }
  }

  const handleNext = () => {
    saveProgress(false)
    setStep(s => Math.min(s + 1, 5))
  }

  const handleBack = () => {
    setStep(s => Math.max(s - 1, 0)) // Can go back to step 0 (CV upload)
  }

  const handleSubmit = () => {
    saveProgress(true)
  }

  if (loading) {
    return (
      <div style={{ 
        minHeight: '100vh', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        background: 'var(--bg)'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
          <div>Loading...</div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Complete Your Profile</title>
        <style>{`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>
      </Head>

      {/* Header */}
      <header style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '12px 24px',
        borderBottom: '1px solid var(--border)',
        background: 'var(--panel-bg)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <NextImage src={logo} alt="Evalify" width={90} height={45} />
        </div>
        <button
          onClick={toggleTheme}
          style={{
            padding: '8px 12px',
            borderRadius: 8,
            border: 'none',
            background: 'var(--panel-bg)',
            color: 'var(--text)',
            cursor: 'pointer',
            transition: 'all 0.3s ease',
            transform: 'scale(1)',
            boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'scale(1.05)';
            e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.15)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'scale(1)';
            e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
          }}
          onMouseDown={(e) => {
            e.currentTarget.style.transform = 'scale(0.95)';
          }}
          onMouseUp={(e) => {
            e.currentTarget.style.transform = 'scale(1.05)';
          }}
          aria-label="Toggle theme"
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          <span style={{
            fontSize: 18,
            display: 'inline-block',
            transition: 'transform 0.3s ease',
            transform: theme === 'light' ? 'rotate(0deg)' : 'rotate(180deg)',
          }}>
            {theme === 'light' ? '🌙' : '☀️'}
          </span>
        </button>
      </header>

      {/* Main Content */}
      <main style={{ maxWidth: 800, margin: '0 auto', padding: '40px 20px' }}>
        {/* Progress Indicator - Only show when step > 0 */}
        {step > 0 && (
        <div style={{ marginBottom: 40 }}>
          <h1 style={{ 
            fontSize: 28, 
            fontWeight: 700, 
            marginBottom: 8,
            background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent'
          }}>
            Complete Your Background Profile
          </h1>
          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>
            Help us match you with the right studies by telling us about your skills and experience.
          </p>
          
          {/* Step Progress */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            {[1, 2, 3, 4, 5].map(s => (
              <div key={s} style={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                background: s <= step ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)' : 'var(--border)',
                transition: 'background 0.3s ease'
              }} />
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}>
            <span>Education</span>
            <span>Programming</span>
            <span>Expertise</span>
            <span>Languages</span>
            <span>Preferences</span>
          </div>
        </div>
        )}

        {/* Step 0: CV Upload Option */}
        {step === 0 && (
          <div style={{ marginBottom: 40 }}>
            <h1 style={{ 
              fontSize: 32, 
              fontWeight: 700, 
              marginBottom: 12,
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              textAlign: 'center'
            }}>
              🎯 Quick Profile Setup
            </h1>
            <p style={{ color: 'var(--muted)', marginBottom: 32, textAlign: 'center', fontSize: 16 }}>
              Upload your CV/Resume and let AI automatically extract your information. You can review and edit afterwards.
            </p>

            {/* CV Upload Card */}
            <div style={{
              background: 'var(--panel-bg)',
              borderRadius: 16,
              padding: 32,
              boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08)',
              marginBottom: 24
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
                <span style={{ fontSize: 32 }}>📄</span>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Upload CV/Resume</h2>
                  <p style={{ color: 'var(--muted)', margin: '4px 0 0', fontSize: 14 }}>
                    PDF, DOC, DOCX or TXT format
                  </p>
                </div>
              </div>

              {/* Drag and Drop Zone */}
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => document.getElementById('cv-file-input')?.click()}
                style={{
                  border: `2px dashed ${dragActive ? 'var(--primary)' : cvFile ? 'var(--primary)' : 'var(--border)'}`,
                  borderRadius: 12,
                  padding: 40,
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: dragActive ? 'rgba(59, 130, 246, 0.05)' : cvFile ? 'rgba(59, 130, 246, 0.03)' : 'var(--bg)',
                  transition: 'all 0.2s ease'
                }}
              >
                <input
                  id="cv-file-input"
                  type="file"
                  accept=".pdf,.txt,.doc,.docx"
                  onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                  style={{ display: 'none' }}
                />
                
                {cvFile ? (
                  <div>
                    <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
                    <p style={{ fontWeight: 600, color: 'var(--primary)', marginBottom: 4 }}>{cvFile.name}</p>
                    <p style={{ color: 'var(--muted)', fontSize: 14 }}>
                      {(cvFile.size / 1024).toFixed(1)} KB • Click to change file
                    </p>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 48, marginBottom: 12 }}>📤</div>
                    <p style={{ fontWeight: 600, marginBottom: 4 }}>
                      Drag and drop your CV here
                    </p>
                    <p style={{ color: 'var(--muted)', fontSize: 14 }}>
                      or click to select a file
                    </p>
                  </div>
                )}
              </div>

              {/* Error Message */}
              {cvError && (
                <div style={{
                  marginTop: 16,
                  padding: 12,
                  background: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  borderRadius: 8,
                  color: 'var(--danger-text)',
                  fontSize: 14
                }}>
                  ⚠️ {cvError}
                </div>
              )}

              {/* Success Message */}
              {cvSuccess && (
                <div style={{
                  marginTop: 16,
                  padding: 12,
                  background: 'var(--info-bg)',
                  border: '1px solid var(--info-border)',
                  borderRadius: 8,
                  color: 'var(--info-text)',
                  fontSize: 14
                }}>
                  ✅ CV successfully parsed! Your information has been filled. Redirecting...
                </div>
              )}

              {/* Parse Button */}
              {cvFile && !cvSuccess && (
                <button
                  onClick={handleCvUpload}
                  disabled={cvParsing}
                  style={{
                    marginTop: 20,
                    width: '100%',
                    padding: '14px 24px',
                    borderRadius: 10,
                    border: 'none',
                    background: cvParsing 
                      ? 'var(--border)' 
                      : 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                    color: cvParsing ? 'var(--muted)' : 'white',
                    cursor: cvParsing ? 'not-allowed' : 'pointer',
                    fontWeight: 600,
                    fontSize: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    boxShadow: cvParsing ? 'none' : '0 4px 12px rgba(59, 130, 246, 0.3)'
                  }}
                >
                  {cvParsing ? (
                    <>
                      <span style={{ 
                        display: 'inline-block',
                        width: 20,
                        height: 20,
                        border: '2px solid var(--muted)',
                        borderTopColor: 'transparent',
                        borderRadius: '50%',
                        animation: 'spin 1s linear infinite'
                      }} />
                      AI is analyzing...
                    </>
                  ) : (
                    <>
                      🤖 Parse CV with AI
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Or Divider */}
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: 16, 
              marginBottom: 24 
            }}>
              <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              <span style={{ color: 'var(--muted)', fontSize: 14 }}>or</span>
              <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            </div>

            {/* Skip Button */}
            <button
              onClick={skipCvUpload}
              style={{
                width: '100%',
                padding: '14px 24px',
                borderRadius: 10,
                border: '2px solid var(--border)',
                background: 'transparent',
                color: 'var(--text)',
                cursor: 'pointer',
                fontWeight: 500,
                fontSize: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8
              }}
            >
              ✍️ Fill Manually
            </button>

            <p style={{ 
              textAlign: 'center', 
              color: 'var(--muted)', 
              fontSize: 13, 
              marginTop: 16 
            }}>
              CV upload is optional. You can also fill the form manually.
            </p>
          </div>
        )}

        {error && (
          <div style={{
            padding: 16,
            background: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            borderRadius: 8,
            color: 'var(--danger-text)',
            marginBottom: 24
          }}>
            {error}
          </div>
        )}

        {/* Form Card */}
        <div style={{
          background: 'var(--panel-bg)',
          borderRadius: 16,
          border: '1px solid var(--border)',
          padding: 32,
          boxShadow: '0 4px 24px rgba(0,0,0,0.06)'
        }}>
          
          {/* Step 1: Education */}
          {step === 1 && (
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>🎓</span> Education Background
              </h2>
              
              <div style={{ display: 'grid', gap: 20 }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Education Level *</label>
                  <select
                    value={formData.education_level}
                    onChange={e => setFormData({ ...formData, education_level: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      fontSize: 14
                    }}
                  >
                    <option value="">Select education level...</option>
                    {EDUCATION_LEVELS.map(l => (
                      <option key={l.value} value={l.value}>{l.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Field of Study</label>
                  <input
                    type="text"
                    value={formData.field_of_study}
                    onChange={e => setFormData({ ...formData, field_of_study: e.target.value })}
                    placeholder="e.g., Computer Science, Software Engineering"
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      fontSize: 14
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Institution</label>
                  <input
                    type="text"
                    value={formData.institution}
                    onChange={e => setFormData({ ...formData, institution: e.target.value })}
                    placeholder="University or school name"
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      fontSize: 14
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Graduation Year</label>
                  <input
                    type="number"
                    value={formData.graduation_year || ''}
                    onChange={e => setFormData({ ...formData, graduation_year: e.target.value ? parseInt(e.target.value) : null })}
                    placeholder="e.g., 2023"
                    min={1950}
                    max={2030}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      fontSize: 14
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Programming Skills */}
          {step === 2 && (
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>💻</span> Programming Skills
              </h2>
              
              <div style={{ display: 'grid', gap: 20 }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Years of Programming Experience</label>
                  <input
                    type="number"
                    value={formData.years_of_programming_experience || ''}
                    onChange={e => setFormData({ ...formData, years_of_programming_experience: e.target.value ? parseInt(e.target.value) : null })}
                    placeholder="e.g., 5"
                    min={0}
                    max={50}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      fontSize: 14
                    }}
                  />
                </div>

                {/* Programming Languages */}
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Programming Languages *</label>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                    <select
                      value={newProgLang.language}
                      onChange={e => setNewProgLang({ ...newProgLang, language: e.target.value })}
                      style={{
                        flex: '1 1 200px',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    >
                      <option value="">Select language...</option>
                      {PROGRAMMING_LANGUAGES.filter(l => !formData.programming_languages.find(pl => pl.language === l)).map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                    <select
                      value={newProgLang.level}
                      onChange={e => setNewProgLang({ ...newProgLang, level: e.target.value })}
                      style={{
                        width: 150,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    >
                      {EXPERIENCE_LEVELS.map(l => (
                        <option key={l.value} value={l.value}>{l.label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={newProgLang.years}
                      onChange={e => setNewProgLang({ ...newProgLang, years: parseInt(e.target.value) || 0 })}
                      placeholder="Years"
                      min={0}
                      max={50}
                      style={{
                        width: 80,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    />
                    <button
                      onClick={addProgrammingLanguage}
                      disabled={!newProgLang.language}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: 'none',
                        background: newProgLang.language ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)' : 'var(--border)',
                        color: newProgLang.language ? 'white' : 'var(--muted)',
                        cursor: newProgLang.language ? 'pointer' : 'not-allowed',
                        fontWeight: 500
                      }}
                    >
                      + Add
                    </button>
                  </div>
                  
                  {/* Added languages */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {formData.programming_languages.map(pl => (
                      <div key={pl.language} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 12px',
                        background: 'var(--primary-bg)',
                        border: '1px solid var(--primary-border)',
                        borderRadius: 8
                      }}>
                        <span style={{ fontWeight: 500 }}>{pl.language}</span>
                        <span style={{ fontSize: 12, color: 'var(--primary-text)' }}>({pl.level}, {pl.years}yr)</span>
                        <button
                          onClick={() => removeProgrammingLanguage(pl.language)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--danger)',
                            fontSize: 16,
                            padding: 0,
                            lineHeight: 1
                          }}
                        >×</button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Frameworks and Tools */}
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Frameworks & Tools</label>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                    <select
                      value={newFramework.name}
                      onChange={e => setNewFramework({ ...newFramework, name: e.target.value })}
                      style={{
                        flex: '1 1 200px',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    >
                      <option value="">Select framework/tool...</option>
                      {FRAMEWORKS_TOOLS.filter(f => !formData.frameworks_tools.find(ft => ft.name === f)).map(f => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                    <select
                      value={newFramework.level}
                      onChange={e => setNewFramework({ ...newFramework, level: e.target.value })}
                      style={{
                        width: 150,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    >
                      {EXPERIENCE_LEVELS.map(l => (
                        <option key={l.value} value={l.value}>{l.label}</option>
                      ))}
                    </select>
                    <button
                      onClick={addFramework}
                      disabled={!newFramework.name}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: 'none',
                        background: newFramework.name ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)' : 'var(--border)',
                        color: newFramework.name ? 'white' : 'var(--muted)',
                        cursor: newFramework.name ? 'pointer' : 'not-allowed',
                        fontWeight: 500
                      }}
                    >
                      + Add
                    </button>
                  </div>
                  
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {formData.frameworks_tools.map(ft => (
                      <div key={ft.name} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 12px',
                        background: 'var(--primary-bg)',
                        border: '1px solid var(--primary-border)',
                        borderRadius: 8
                      }}>
                        <span style={{ fontWeight: 500 }}>{ft.name}</span>
                        <span style={{ fontSize: 12, color: 'var(--primary-text)' }}>({ft.level})</span>
                        <button
                          onClick={() => removeFramework(ft.name)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--danger)',
                            fontSize: 16,
                            padding: 0,
                            lineHeight: 1
                          }}
                        >×</button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Expertise Areas */}
          {step === 3 && (
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>🎯</span> Areas of Expertise
              </h2>
              
              <p style={{ color: 'var(--muted)', marginBottom: 20 }}>
                Select all areas where you have experience or interest:
              </p>
              
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {EXPERTISE_AREAS.map(area => (
                  <button
                    key={area}
                    onClick={() => toggleExpertiseArea(area)}
                    style={{
                      padding: '10px 16px',
                      borderRadius: 20,
                      border: formData.expertise_areas.includes(area) ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: formData.expertise_areas.includes(area) ? 'var(--primary-bg)' : 'var(--bg)',
                      color: formData.expertise_areas.includes(area) ? 'var(--primary-text)' : 'var(--text)',
                      cursor: 'pointer',
                      fontWeight: formData.expertise_areas.includes(area) ? 600 : 400,
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {formData.expertise_areas.includes(area) && '✓ '}{area}
                  </button>
                ))}
              </div>

              {/* Professional Background */}
              <div style={{ marginTop: 32 }}>
                <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Professional Background</h3>
                <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 500, marginBottom: 8, fontSize: 14 }}>Current Occupation</label>
                    <input
                      type="text"
                      value={formData.current_occupation}
                      onChange={e => setFormData({ ...formData, current_occupation: e.target.value })}
                      placeholder="e.g., Software Developer"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 500, marginBottom: 8, fontSize: 14 }}>Industry</label>
                    <input
                      type="text"
                      value={formData.industry}
                      onChange={e => setFormData({ ...formData, industry: e.target.value })}
                      placeholder="e.g., Technology"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 500, marginBottom: 8, fontSize: 14 }}>Years of Professional Experience</label>
                    <input
                      type="number"
                      value={formData.years_of_professional_experience || ''}
                      onChange={e => setFormData({ ...formData, years_of_professional_experience: e.target.value ? parseInt(e.target.value) : null })}
                      placeholder="e.g., 3"
                      min={0}
                      max={50}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Languages */}
          {step === 4 && (
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>🌍</span> Spoken Languages
              </h2>
              
              <div style={{ display: 'grid', gap: 20 }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Languages You Speak *</label>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                    <select
                      value={newSpokenLang.language}
                      onChange={e => setNewSpokenLang({ ...newSpokenLang, language: e.target.value })}
                      style={{
                        flex: '1 1 200px',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    >
                      <option value="">Select language...</option>
                      {SPOKEN_LANGUAGES.filter(l => !formData.spoken_languages.find(sl => sl.language === l)).map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                    <select
                      value={newSpokenLang.proficiency}
                      onChange={e => setNewSpokenLang({ ...newSpokenLang, proficiency: e.target.value })}
                      style={{
                        width: 150,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                        fontSize: 14
                      }}
                    >
                      {LANGUAGE_PROFICIENCY.map(l => (
                        <option key={l.value} value={l.value}>{l.label}</option>
                      ))}
                    </select>
                    <button
                      onClick={addSpokenLanguage}
                      disabled={!newSpokenLang.language}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: 'none',
                        background: newSpokenLang.language ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)' : 'var(--border)',
                        color: newSpokenLang.language ? 'white' : 'var(--muted)',
                        cursor: newSpokenLang.language ? 'pointer' : 'not-allowed',
                        fontWeight: 500
                      }}
                    >
                      + Add
                    </button>
                  </div>
                  
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {formData.spoken_languages.map(sl => (
                      <div key={sl.language} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 12px',
                        background: 'var(--primary-bg)',
                        border: '1px solid var(--primary-border)',
                        borderRadius: 8
                      }}>
                        <span style={{ fontWeight: 500 }}>{sl.language}</span>
                        <span style={{ fontSize: 12, color: 'var(--primary)' }}>({sl.proficiency})</span>
                        <button
                          onClick={() => removeSpokenLanguage(sl.language)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--danger)',
                            fontSize: 16,
                            padding: 0,
                            lineHeight: 1
                          }}
                        >×</button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Research Experience */}
                <div style={{ marginTop: 16, padding: 20, background: 'var(--bg)', borderRadius: 12 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.has_research_experience}
                      onChange={e => setFormData({ ...formData, has_research_experience: e.target.checked })}
                      style={{ width: 20, height: 20, cursor: 'pointer' }}
                    />
                    <span style={{ fontWeight: 500 }}>I have research/academic experience</span>
                  </label>
                  
                  {formData.has_research_experience && (
                    <div style={{ marginTop: 16, marginLeft: 32 }}>
                      <div>
                        <label style={{ display: 'block', fontWeight: 500, marginBottom: 8, fontSize: 14 }}>Number of Publications</label>
                        <input
                          type="number"
                          value={formData.publications_count}
                          onChange={e => setFormData({ ...formData, publications_count: parseInt(e.target.value) || 0 })}
                          min={0}
                          style={{
                            width: 120,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1px solid var(--border)',
                            background: 'var(--panel-bg)',
                            color: 'var(--text)',
                            fontSize: 14
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Step 5: Preferences */}
          {step === 5 && (
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>⚙️</span> Study Preferences
              </h2>
              
              <div style={{ display: 'grid', gap: 24 }}>
                {/* Preferred Study Types */}
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 12 }}>Preferred Study Types</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {STUDY_TYPES.map(type => (
                      <button
                        key={type.value}
                        onClick={() => toggleStudyType(type.value)}
                        style={{
                          padding: '10px 16px',
                          borderRadius: 20,
                          border: formData.preferred_study_types.includes(type.value) ? '2px solid var(--primary)' : '1px solid var(--border)',
                          background: formData.preferred_study_types.includes(type.value) ? 'var(--primary-bg)' : 'var(--bg)',
                          color: formData.preferred_study_types.includes(type.value) ? 'var(--primary-text)' : 'var(--text)',
                          cursor: 'pointer',
                          fontWeight: formData.preferred_study_types.includes(type.value) ? 600 : 400,
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {formData.preferred_study_types.includes(type.value) && '✓ '}{type.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Availability */}
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Hours Available Per Week</label>
                  <input
                    type="number"
                    value={formData.availability_hours_per_week || ''}
                    onChange={e => setFormData({ ...formData, availability_hours_per_week: e.target.value ? parseInt(e.target.value) : null })}
                    placeholder="e.g., 10"
                    min={1}
                    max={40}
                    style={{
                      width: 150,
                      padding: '12px 16px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      fontSize: 14
                    }}
                  />
                </div>

                {/* Bio */}
                <div>
                  <label style={{ display: 'block', fontWeight: 500, marginBottom: 8 }}>Short Bio</label>
                  <textarea
                    value={formData.bio}
                    onChange={e => setFormData({ ...formData, bio: e.target.value })}
                    placeholder="Tell us a bit about yourself, your interests, and what you're looking to gain from participating in studies..."
                    rows={4}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--text)',
                      fontSize: 14,
                      resize: 'vertical'
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Navigation Buttons */}
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            marginTop: 32, 
            paddingTop: 24, 
            borderTop: '1px solid var(--border)' 
          }}>
            <button
              onClick={handleBack}
              disabled={step === 1}
              style={{
                padding: '12px 24px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: step === 1 ? 'var(--muted)' : 'var(--text)',
                cursor: step === 1 ? 'not-allowed' : 'pointer',
                fontWeight: 500
              }}
            >
              ← Back
            </button>
            
            <div style={{ display: 'flex', gap: 12 }}>
              {step < 5 ? (
                <button
                  onClick={handleNext}
                  style={{
                    padding: '12px 32px',
                    borderRadius: 8,
                    border: 'none',
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                    color: 'white',
                    cursor: 'pointer',
                    fontWeight: 600,
                    boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
                  }}
                >
                  Next →
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  disabled={saving || formData.programming_languages.length === 0 || formData.spoken_languages.length === 0 || !formData.education_level}
                  style={{
                    padding: '12px 32px',
                    borderRadius: 8,
                    border: 'none',
                    background: (saving || formData.programming_languages.length === 0 || formData.spoken_languages.length === 0 || !formData.education_level) 
                      ? 'var(--border)' 
                      : 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                    color: (saving || formData.programming_languages.length === 0 || formData.spoken_languages.length === 0 || !formData.education_level) 
                      ? 'var(--muted)' 
                      : 'white',
                    cursor: (saving || formData.programming_languages.length === 0 || formData.spoken_languages.length === 0 || !formData.education_level) 
                      ? 'not-allowed' 
                      : 'pointer',
                    fontWeight: 600,
                    boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
                  }}
                >
                  {saving ? 'Saving...' : '✓ Complete Profile'}
                </button>
              )}
            </div>
          </div>
          
          {step === 5 && (formData.programming_languages.length === 0 || formData.spoken_languages.length === 0 || !formData.education_level) && (
            <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 12, textAlign: 'right' }}>
              Please complete required fields: Education Level, at least one Programming Language, and at least one Spoken Language
            </p>
          )}
        </div>
      </main>
    </div>
  )
}
