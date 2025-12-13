import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { useNotification } from '../contexts/NotificationContext';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

interface EvaluationResultData {
  evaluation: {
    id: number;
    task_id: number;
    study_id: number;
    participant_id: number;
    status: string;
    started_at?: string;
    completed_at?: string;
    time_spent_seconds?: number;
  };
  task: {
    title: string;
    description: string;
    task_type: string;
    evaluation_method: string;
    instructions?: string;
    rating_criteria?: any[];
  };
  participant: {
    email: string;
    name: string;
  };
  participant_work: {
    annotations: any[];
    question_responses: { [key: string]: { type: string; value: any; created_at?: string } };
  };
  review?: {
    id: number;
    quality_score?: number;
    consistency_score?: number;
    completeness_score?: number;
    review_notes?: string;
    reviewed_at?: string;
    reviewer_email: string;
    reviewer_name: string;
  };
}

export default function EvaluationResultPage() {
  const router = useRouter();
  const { studyId, evaluationId } = router.query;
  const { addNotification } = useNotification();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<EvaluationResultData | null>(null);

  const getAuthToken = () => {
    try {
      if (typeof window !== 'undefined') {
        return localStorage.getItem('userId') || '';
      }
      return '';
    } catch {
      return '';
    }
  };

  useEffect(() => {
    if (!studyId || !evaluationId) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        const token = getAuthToken();
        const res = await fetch(
          `${API}/api/studies/${studyId}/evaluations/${evaluationId}/details/`,
          {
            headers: token ? { 'X-User-Id': token } : {},
          }
        );

        if (res.ok) {
          const result = await res.json();
          setData(result);
        } else {
          const error = await res.json();
          addNotification(error.detail || 'Failed to load evaluation details', 'error');
        }
      } catch (e) {
        console.error('Error fetching evaluation details:', e);
        addNotification('Error loading evaluation details', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [studyId, evaluationId, addNotification]);

  const formatTime = (seconds?: number) => {
    if (!seconds) return 'N/A';
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  };

  const getScoreColor = (score?: number) => {
    if (!score) return 'var(--muted)';
    if (score >= 8) return 'var(--success)';
    if (score >= 6) return 'var(--warning)';
    return 'var(--danger)';
  };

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
          <p style={{ color: 'var(--muted)' }}>Loading evaluation details...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg)'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>❌</div>
          <p style={{ color: 'var(--muted)' }}>Failed to load evaluation details</p>
          <button
            onClick={() => router.back()}
            style={{
              marginTop: 16,
              padding: '10px 20px',
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            ← Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg)',
      padding: '24px'
    }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 24
        }}>
          <div>
            <h1 style={{
              margin: 0,
              fontSize: 28,
              fontWeight: 700,
              color: 'var(--text)'
            }}>
              📊 Evaluation Result
            </h1>
            <p style={{ margin: '8px 0 0', color: 'var(--muted)', fontSize: 14 }}>
              Detailed view of participant work and reviewer assessment
            </p>
          </div>
          <button
            onClick={() => router.back()}
            style={{
              padding: '10px 20px',
              background: 'var(--card-bg)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 14
            }}
          >
            ← Back to Study
          </button>
        </div>

        {/* Task & Participant Info */}
        <div style={{
          background: 'var(--card-bg)',
          borderRadius: 12,
          padding: 24,
          border: '1px solid var(--border)',
          marginBottom: 24
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            <div>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                📝 Task
              </h3>
              <div style={{
                background: 'rgba(59, 130, 246, 0.05)',
                padding: 16,
                borderRadius: 8,
                border: '1px solid rgba(59, 130, 246, 0.2)'
              }}>
                <div style={{ fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
                  {data.task.title}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {data.task.description || 'No description'}
                </div>
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                👤 Participant
              </h3>
              <div style={{
                background: 'rgba(139, 92, 246, 0.05)',
                padding: 16,
                borderRadius: 8,
                border: '1px solid rgba(139, 92, 246, 0.2)'
              }}>
                <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text)' }}>
                  {data.participant.name}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {data.participant.email}
                </div>
                <div style={{
                  marginTop: 12,
                  paddingTop: 12,
                  borderTop: '1px solid var(--border)',
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}>
                  <span style={{ color: 'var(--muted)' }}>⏱️ Time Spent:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text)' }}>
                    {formatTime(data.evaluation.time_spent_seconds)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Participant's Work */}
        <div style={{
          background: 'var(--card-bg)',
          borderRadius: 12,
          padding: 24,
          border: '1px solid var(--border)',
          marginBottom: 24
        }}>
          <h2 style={{ margin: '0 0 20px', fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>
            📝 Participant's Responses
          </h2>

          {data.task.rating_criteria && data.task.rating_criteria.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {data.task.rating_criteria.map((q: any, idx: number) => {
                const qId = String(q.id);
                const response = data.participant_work.question_responses[qId];

                return (
                  <div
                    key={q.id}
                    style={{
                      background: 'var(--panel-bg)',
                      padding: 20,
                      borderRadius: 8,
                      border: '1px solid var(--border)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'start', gap: 12, marginBottom: 12 }}>
                      <div style={{
                        background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                        color: 'white',
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 14,
                        fontWeight: 700,
                        flexShrink: 0
                      }}>
                        {idx + 1}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text)', marginBottom: 4 }}>
                          {q.question || q.label || q.text || `Question ${idx + 1}`}
                        </div>
                        {q.description && (
                          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
                            {q.description}
                          </div>
                        )}
                      </div>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 600,
                        background: 'var(--primary-bg)',
                        color: 'var(--primary)'
                      }}>
                        {q.type}
                      </span>
                    </div>

                    <div style={{
                      background: 'var(--bg)',
                      padding: 16,
                      borderRadius: 6,
                      marginTop: 8
                    }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 8 }}>
                        PARTICIPANT ANSWER:
                      </div>
                      <div style={{ fontSize: 14, color: 'var(--text)' }}>
                        {response && response.value !== null
                          ? (typeof response.value === 'object'
                            ? JSON.stringify(response.value, null, 2)
                            : String(response.value))
                          : '(No answer provided)'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{
              textAlign: 'center',
              padding: 40,
              background: 'var(--panel-bg)',
              borderRadius: 8,
              border: '1px solid var(--border)'
            }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>❓</div>
              <p style={{ margin: 0, color: 'var(--muted)' }}>No questions in this task</p>
            </div>
          )}

          {/* Annotations */}
          {data.participant_work.annotations.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
                ✏️ Annotations ({data.participant_work.annotations.length})
              </h3>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 16,
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: 14,
                color: 'var(--text)'
              }}>
                Participant made {data.participant_work.annotations.length} annotation(s) on the artifacts
              </div>
            </div>
          )}
        </div>

        {/* Reviewer's Assessment */}
        {data.review ? (
          <div style={{
            background: 'var(--card-bg)',
            borderRadius: 12,
            padding: 24,
            border: '1px solid var(--border)'
          }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>
              ⭐ Reviewer's Assessment
            </h2>

            <div style={{
              background: 'rgba(245, 158, 11, 0.05)',
              padding: 20,
              borderRadius: 8,
              border: '1px solid rgba(245, 158, 11, 0.2)',
              marginBottom: 20
            }}>
              <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text)' }}>
                {data.review.reviewer_name}
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                {data.review.reviewer_email}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>
                Reviewed on {data.review.reviewed_at ? new Date(data.review.reviewed_at).toLocaleString() : 'N/A'}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 20 }}>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 20,
                borderRadius: 8,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Quality</div>
                <div style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: getScoreColor(data.review.quality_score)
                }}>
                  {data.review.quality_score || '-'}/10
                </div>
              </div>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 20,
                borderRadius: 8,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Consistency</div>
                <div style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: getScoreColor(data.review.consistency_score)
                }}>
                  {data.review.consistency_score || '-'}/10
                </div>
              </div>
              <div style={{
                background: 'var(--panel-bg)',
                padding: 20,
                borderRadius: 8,
                textAlign: 'center',
                border: '1px solid var(--border)'
              }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Completeness</div>
                <div style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: getScoreColor(data.review.completeness_score)
                }}>
                  {data.review.completeness_score || '-'}/10
                </div>
              </div>
            </div>

            {data.review.review_notes && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 8 }}>
                  REVIEWER NOTES:
                </div>
                <div style={{
                  background: 'var(--panel-bg)',
                  padding: 16,
                  borderRadius: 8,
                  fontSize: 14,
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  whiteSpace: 'pre-wrap'
                }}>
                  {data.review.review_notes}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{
            background: 'var(--card-bg)',
            borderRadius: 12,
            padding: 40,
            border: '1px solid var(--border)',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
            <h3 style={{ margin: '0 0 8px', fontSize: 18, color: 'var(--text)' }}>No Review Yet</h3>
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              This evaluation hasn't been reviewed yet
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
