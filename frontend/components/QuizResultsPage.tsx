import React, { useState, useEffect } from 'react'
import QuizAttemptDetailsModal from './QuizAttemptDetailsModal'
import { saveAs } from 'file-saver'

interface Participant {
  id: number
  user_id: number
  name: string
  email: string
  score?: number
  total_possible_score?: number
  percentage_score?: number
  passed: boolean
  completed_at?: string
  time_taken_seconds?: number
}

interface QuizResultsPageProps {
  quizId: number
  quizTitle: string
  quizDescription?: string
  studyTitle?: string
  passingThreshold?: number
  onClose: () => void
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
}

const formatDate = (dateString?: string): string => {
  if (!dateString) return 'N/A'
  try {
    return new Date(dateString).toLocaleDateString()
  } catch {
    return 'N/A'
  }
}

const formatTime = (seconds?: number): string => {
  if (!seconds) return 'N/A'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  
  if (hours > 0) {
    return `${hours}h ${minutes}m ${secs}s`
  }
  return `${minutes}m ${secs}s`
}

const QuizResultsPage: React.FC<QuizResultsPageProps> = ({
  quizId,
  quizTitle,
  quizDescription,
  studyTitle,
  passingThreshold = 70,
  onClose,
}) => {
  console.log('QuizResultsPage render - quizId:', quizId, 'quizTitle:', quizTitle)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedAttempt, setSelectedAttempt] = useState<any>(null)
  const [effectiveThreshold, setEffectiveThreshold] = useState<number>(passingThreshold)

  useEffect(() => {
    console.log('QuizResultsPage useEffect - fetching results for quiz:', quizId)
    fetchResults()
  }, [quizId])

  const fetchResults = async () => {
    try {
      console.log('fetchResults called for quiz:', quizId)
      setLoading(true)
      setError(null)
      const token = getAuthToken()

      const res = await fetch(`${API}/api/quizzes/${quizId}/attempts/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || 'Failed to load results')
      }

      const data = await res.json()
      const attempts = data.attempts || []
      const stats = data.stats || {}
      // Normalize passing threshold from backend (may come as string like "70%")
      const rawThreshold = (stats && (stats.passing_threshold || stats.passing_threshold === 0)) ? stats.passing_threshold : passingThreshold
      const parsedThreshold = (() => {
        if (rawThreshold === null || typeof rawThreshold === 'undefined') return passingThreshold
        const n = parseFloat(String(rawThreshold).replace(/[^0-9.+-]/g, ''))
        return Number.isFinite(n) ? n : passingThreshold
      })()
      setEffectiveThreshold(parsedThreshold)

      // Normalize participants' percentage_score and compute passed flag using numeric comparison
      const updatedAttempts = attempts.map((p: any) => {
        const rawPct = p.percentage_score
        const parsedPct = (rawPct === null || typeof rawPct === 'undefined')
          ? null
          : (() => {
              const n = parseFloat(String(rawPct).replace(/[^0-9.+-]/g, ''))
              return Number.isFinite(n) ? n : null
            })()

        return {
          ...p,
          percentage_score: parsedPct,
          passed: parsedPct !== null && parsedPct >= parsedThreshold
        }
      })

      setParticipants(updatedAttempts)
    } catch (err: any) {
      setError(err.message || 'Failed to load results')
      console.error('Failed to fetch quiz results:', err)
    } finally {
      setLoading(false)
    }
  }

  const passedCount = participants.filter(p => p.passed).length
  const averageScore = participants.length > 0
    ? participants.reduce((sum, p) => sum + (p.percentage_score || 0), 0) / participants.length
    : 0

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      overflow: 'auto'
    }}>
      {selectedAttempt && (
        <QuizAttemptDetailsModal
          quizId={Number(quizId)}
          attemptId={selectedAttempt.id}
          participantName={selectedAttempt.name}
          participantEmail={selectedAttempt.email}
          onClose={() => setSelectedAttempt(null)}
        />
      )}

      <div style={{
        background: 'var(--panel-bg)',
        borderRadius: 12,
        padding: 24,
        maxWidth: 1200,
        width: '95%',
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        color: 'var(--text)'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, marginBottom: 8, color: 'var(--text)' }}>📊 Quiz Results</h2>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--muted)', marginBottom: 4 }}>{quizTitle}</h3>
            {quizDescription && (
              <p style={{ margin: '8px 0 0 0', fontSize: 14, color: 'var(--muted)' }}>{quizDescription}</p>
            )}
            {studyTitle && (
              <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--muted)' }}>📚 Study: {studyTitle}</p>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            {/* Export Buttons */}
            {participants.length > 0 && (
              <>
                <button
                  onClick={() => {
                    // Export to CSV
                    const csvContent = [
                      ['Participant', 'Email', 'Score', 'Total', 'Percentage', 'Status', 'Completed At', 'Time Taken'].join(','),
                      ...participants.map(p => [
                        `"${p.name}"`,
                        `"${p.email}"`,
                        p.score ?? 'N/A',
                        p.total_possible_score ?? 'N/A',
                        p.percentage_score !== undefined ? `${Math.round(p.percentage_score)}%` : 'N/A',
                        p.passed ? 'Passed' : 'Failed',
                        p.completed_at ? formatDate(p.completed_at) : 'N/A',
                        p.time_taken_seconds ? formatTime(p.time_taken_seconds) : 'N/A'
                      ].join(','))
                    ].join('\n');
                    const blob = new Blob([csvContent], { type: 'text/csv' });
                    saveAs(blob, `quiz_results_${quizTitle.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.csv`);
                  }}
                  style={{
                    padding: '8px 14px',
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    color: 'var(--text)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  📄 CSV
                </button>
                <button
                  onClick={async () => {
                    // Export to PDF - dynamic import for client-side only
                    const jsPDF = (await import('jspdf')).default;
                    const { default: autoTable } = await import('jspdf-autotable');
                    
                    const doc = new jsPDF();
                    const pageWidth = doc.internal.pageSize.getWidth();
                    
                    // Title
                    doc.setFontSize(18);
                    doc.setTextColor(59, 130, 246);
                    doc.text('Quiz Results Report', pageWidth / 2, 20, { align: 'center' });
                    
                    // Quiz info
                    doc.setFontSize(12);
                    doc.setTextColor(0);
                    doc.text(quizTitle, pageWidth / 2, 30, { align: 'center' });
                    
                    if (studyTitle) {
                      doc.setFontSize(10);
                      doc.setTextColor(100);
                      doc.text(`Study: ${studyTitle}`, pageWidth / 2, 37, { align: 'center' });
                    }
                    
                    // Export date
                    doc.setFontSize(9);
                    doc.text(`Exported: ${new Date().toLocaleString()}`, pageWidth / 2, 44, { align: 'center' });
                    
                    // Summary
                    doc.setFontSize(12);
                    doc.setTextColor(0);
                    doc.text('Summary', 14, 56);
                    
                    doc.setFontSize(10);
                    doc.text(`Total Participants: ${participants.length}`, 14, 64);
                    doc.text(`Passed: ${passedCount} (${Math.round((passedCount / participants.length) * 100)}%)`, 14, 71);
                    doc.text(`Average Score: ${Math.round(averageScore)}%`, 14, 78);
                    doc.text(`Passing Threshold: ${effectiveThreshold}%`, 14, 85);
                    
                    // Results table
                    autoTable(doc, {
                      startY: 95,
                      head: [['Participant', 'Email', 'Score', 'Percentage', 'Status', 'Date']],
                      body: participants.map(p => [
                        p.name,
                        p.email,
                        `${p.score ?? 'N/A'}/${p.total_possible_score ?? 'N/A'}`,
                        p.percentage_score !== undefined ? `${Math.round(p.percentage_score)}%` : 'N/A',
                        p.passed ? 'Passed' : 'Failed',
                        p.completed_at ? formatDate(p.completed_at) : 'N/A'
                      ]),
                      styles: { fontSize: 8 },
                      headStyles: { fillColor: [59, 130, 246] }
                    });
                    
                    doc.save(`quiz_results_${quizTitle.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
                  }}
                  style={{
                    padding: '8px 14px',
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                    border: 'none',
                    borderRadius: 8,
                    color: 'white',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  📕 PDF
                </button>
              </>
            )}
            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                fontSize: 24,
                cursor: 'pointer',
                color: 'var(--muted)',
                padding: 0,
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Statistics Cards */}
        {participants.length > 0 && (
          <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
            <div style={{
              flex: 1,
              minWidth: 150,
              padding: '16px',
              background: 'var(--bg)',
              borderRadius: 8,
              borderLeft: '4px solid var(--accent)'
            }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)' }}>{participants.length}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Total Participants</div>
            </div>

            <div style={{
              flex: 1,
              minWidth: 150,
              padding: '16px',
              background: 'var(--bg)',
              borderRadius: 8,
              borderLeft: '4px solid var(--primary)'
            }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary)' }}>
                {passedCount} ({Math.round((passedCount / participants.length) * 100)}%)
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Passed</div>
            </div>

            <div style={{
              flex: 1,
              minWidth: 150,
              padding: '16px',
              background: 'var(--bg)',
              borderRadius: 8,
              borderLeft: '4px solid var(--primary-dark)'
            }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary-dark)' }}>
                {Math.round(averageScore)}%
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Average Score</div>
            </div>

            <div style={{
              flex: 1,
              minWidth: 150,
              padding: '16px',
              background: 'var(--bg)',
              borderRadius: 8,
              borderLeft: '4px solid var(--warning)'
            }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--warning)' }}>
                {effectiveThreshold}%
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Passing Grade</div>
            </div>
          </div>
        )}

        {error && (
          <div style={{
            background: 'var(--danger-bg)',
            color: 'var(--danger)',
            padding: 16,
            borderRadius: 8,
            marginBottom: 20,
            border: '1px solid var(--danger-border)'
          }}>
            Error: {error}
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
            <div style={{ fontSize: 18 }}>Loading results...</div>
          </div>
        ) : participants.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>📋</div>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>No Results Yet</div>
            <div style={{ fontSize: 14 }}>No participants have completed this quiz yet.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text)'
                  }}>
                    Participant
                  </th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text)'
                  }}>
                    Score
                  </th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text)'
                  }}>
                    Percentage
                  </th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text)'
                  }}>
                    Status
                  </th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text)'
                  }}>
                    Time Taken
                  </th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text)'
                  }}>
                    Completed
                  </th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text)'
                  }}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {participants.map((participant) => (
                  <tr key={participant.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>
                        {participant.name || 'Unknown Participant'}
                      </div>
                      {participant.email && (
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{participant.email}</div>
                      )}
                    </td>
                    <td style={{
                      padding: '12px 16px',
                      textAlign: 'center',
                      fontSize: 14,
                      fontWeight: 600,
                      color: 'var(--text)'
                    }}>
                      {participant.score} / {participant.total_possible_score || 0}
                    </td>
                    <td style={{
                      padding: '12px 16px',
                      textAlign: 'center',
                      fontSize: 14,
                      fontWeight: 600,
                      color: participant.percentage_score && participant.percentage_score >= effectiveThreshold ? 'var(--primary)' : 'var(--danger)'
                    }}>
                      {Math.round(participant.percentage_score || 0)}%
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <span style={{
                        display: 'inline-block',
                        padding: '4px 8px',
                        borderRadius: 4,
                        fontSize: 12,
                        fontWeight: 600,
                        background: participant.passed ? 'rgba(59, 130, 246, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        color: participant.passed ? 'var(--primary)' : 'var(--danger)'
                      }}>
                        {participant.passed ? '✅ Passed' : '❌ Failed'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center', fontSize: 14, color: 'var(--muted)' }}>
                      {formatTime(participant.time_taken_seconds)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center', fontSize: 14, color: 'var(--muted)' }}>
                      {formatDate(participant.completed_at)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <button
                        onClick={() => setSelectedAttempt(participant)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: 6,
                          border: 'none',
                          background: 'var(--primary)',
                          color: 'white',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          transition: 'background 0.2s ease',
                        }}
                        onMouseEnter={(e) => {
                          (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary-dark)'
                        }}
                        onMouseLeave={(e) => {
                          (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary)'
                        }}
                      >
                        View Answers
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <button
            onClick={onClose}
            style={{
              padding: '10px 20px',
              background: 'var(--accent)',
              color: 'var(--panel-bg)',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default QuizResultsPage
