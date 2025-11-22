import Head from 'next/head'
import NextImage from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../../contexts/AuthContext'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function StudyInvitation() {
  const router = useRouter()
  const { user } = useAuth()
  const { study_id } = router.query

  const [study, setStudy] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [participantStatus, setParticipantStatus] = useState<string | null>(null)

  useEffect(() => {
    if (!study_id) {
      // Router query not ready yet
      return
    }

    fetchStudyDetails()
  }, [study_id])

  const fetchStudyDetails = async () => {
    try {
      const token = localStorage.getItem('authToken')

      if (!token) {
        setError('Please log in to view this invitation')
        setLoading(false)
        return
      }

      // Fetch study details
      const res = await fetch(`${API}/api/projects/${study_id}/`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ detail: 'Study not found' }))
        setError(errorData.detail || 'Study not found or access denied')
        setLoading(false)
        return
      }

      const data = await res.json()
      setStudy(data)

      // Check participant status (optional - don't fail if this doesn't work)
      try {
        const statusRes = await fetch(`${API}/api/projects/${study_id}/participant-status/`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })
        if (statusRes.ok) {
          const statusData = await statusRes.json()
          setParticipantStatus(statusData.enrollment_status)
        }
      } catch (e) {
        console.log('Could not fetch participant status:', e)
        // Continue anyway - status check is optional
      }
    } catch (e) {
      console.error('Failed to load study details:', e)
      setError('Failed to load study details. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleAccept = async () => {
    setProcessing(true)
    try {
  const token = localStorage.getItem('authToken')
      const res = await fetch(`${API}/api/projects/${study_id}/accept-invitation/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        // If backend returned a linked quiz_id, redirect participant to take the quiz first
        if (data && data.quiz_id) {
          router.push(`/participant/take-quiz?quiz_id=${data.quiz_id}&study_id=${study_id}`)
          return
        }
        alert('Successfully joined the study!')
        router.push('/participant/home')
      } else {
        const errorData = await res.json()
        setError(errorData.detail || 'Failed to accept invitation')
      }
    } catch (e) {
      setError('Failed to accept invitation')
    } finally {
      setProcessing(false)
    }
  }

  const handleDecline = async () => {
    setProcessing(true)
    try {
  const token = localStorage.getItem('authToken')
      const res = await fetch(`${API}/api/projects/${study_id}/decline-invitation/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (res.ok) {
        alert('Invitation declined')
        router.push('/participant/home')
      } else {
        const errorData = await res.json()
        setError(errorData.detail || 'Failed to decline invitation')
      }
    } catch (e) {
      setError('Failed to decline invitation')
    } finally {
      setProcessing(false)
    }
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div>Loading...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ padding: 20, maxWidth: 600, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <NextImage src={logo} alt="Evalify" width={120} height={60} />
        </div>
        <div style={{
          background: 'var(--error-bg, #fee)',
          color: 'var(--error-text, #c33)',
          padding: 20,
          borderRadius: 8,
          textAlign: 'center'
        }}>
          {error}
        </div>
        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <button
            onClick={() => router.push('/participant/home')}
            style={{
              padding: '10px 20px',
              background: 'var(--primary, #3b82f6)',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer'
            }}
          >
            Back to Home
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <Head>
        <title>Study Invitation - Evalify</title>
      </Head>

      <div style={{ padding: 20, maxWidth: 600, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <NextImage src={logo} alt="Evalify" width={120} height={60} />
        </div>

        <div style={{
          background: 'var(--panel-bg, white)',
          border: '1px solid var(--border, #ddd)',
          borderRadius: 12,
          padding: 30,
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
        }}>
          <h1 style={{
            fontSize: 24,
            fontWeight: 600,
            color: 'var(--text, #333)',
            textAlign: 'center',
            marginBottom: 20
          }}>
            Study Invitation
          </h1>

          {study && (
            <div style={{ marginBottom: 30 }}>
              <h2 style={{
                fontSize: 20,
                fontWeight: 500,
                color: 'var(--text, #333)',
                marginBottom: 10
              }}>
                {study.title}
              </h2>
              <p style={{
                color: 'var(--muted, #666)',
                lineHeight: 1.6,
                marginBottom: 20
              }}>
                {study.description}
              </p>

              <div style={{
                background: 'var(--bg, #f9f9f9)',
                padding: 15,
                borderRadius: 8,
                marginBottom: 20
              }}>
                <div style={{ fontWeight: 500, marginBottom: 8 }}>Study Details:</div>
                <div style={{ fontSize: 14, color: 'var(--muted, #666)' }}>
                  <div>Status: {study.status}</div>
                  <div>Created: {new Date(study.created_at).toLocaleDateString()}</div>
                  {study.researcher_name && <div>Researcher: {study.researcher_name}</div>}
                </div>
              </div>
            </div>
          )}

          <div style={{
            display: 'flex',
            gap: 15,
            justifyContent: 'center'
          }}>
            {participantStatus === 'active' ? (
              <div style={{
                textAlign: 'center',
                padding: 20,
                background: 'var(--success-bg, #f0fdf4)',
                color: 'var(--success-text, #166534)',
                borderRadius: 8,
                border: '1px solid var(--success-border, #bbf7d0)'
              }}>
                You are already participating in this study.
              </div>
            ) : participantStatus === 'quiz_completed' ? (
              <div style={{
                textAlign: 'center',
                padding: 20,
                background: '#fffbeb',
                color: '#92400e',
                borderRadius: 8,
                border: '1px solid #fcd34d'
              }}>
                <strong>Quiz Completed</strong>
                <p style={{ margin: '8px 0 0 0', fontSize: 14 }}>
                  Your quiz responses have been submitted and are pending researcher approval. 
                  You will be notified once your participation is approved.
                </p>
              </div>
            ) : participantStatus === 'rejected' ? (
              <div style={{
                textAlign: 'center',
                padding: 20,
                background: '#fef2f2',
                color: '#991b1b',
                borderRadius: 8,
                border: '1px solid #fecaca'
              }}>
                <strong>Application Rejected</strong>
                <p style={{ margin: '8px 0 0 0', fontSize: 14 }}>
                  Unfortunately, your application to participate in this study was not accepted.
                </p>
              </div>
            ) : (
              <>
                <button
                  onClick={handleAccept}
                  disabled={processing}
                  style={{
                    padding: '12px 24px',
                    background: 'var(--success, #10b981)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    fontSize: 16,
                    fontWeight: 500,
                    cursor: processing ? 'not-allowed' : 'pointer',
                    opacity: processing ? 0.6 : 1,
                    transition: 'all 0.2s'
                  }}
                >
                  {processing ? 'Processing...' : (participantStatus === 'approved' ? 'Join Study' : 'Accept Invitation')}
                </button>

                <button
                  onClick={handleDecline}
                  disabled={processing}
                  style={{
                    padding: '12px 24px',
                    background: 'var(--error, #ef4444)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    fontSize: 16,
                    fontWeight: 500,
                    cursor: processing ? 'not-allowed' : 'pointer',
                    opacity: processing ? 0.6 : 1,
                    transition: 'all 0.2s'
                  }}
                >
                  {processing ? 'Processing...' : 'Decline'}
                </button>
              </>
            )}
          </div>

          <div style={{ textAlign: 'center', marginTop: 20 }}>
            <button
              onClick={() => router.push('/participant/home')}
              style={{
                padding: '8px 16px',
                background: 'transparent',
                color: 'var(--muted, #666)',
                border: '1px solid var(--border, #ddd)',
                borderRadius: 6,
                cursor: 'pointer',
                fontSize: 14
              }}
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </>
  )
}