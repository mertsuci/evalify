import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNotification } from '../contexts/NotificationContext';
import { useRouter } from 'next/router';
import { saveAs } from 'file-saver';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

interface StudyResultsPanelProps {
  apiBase?: string;
  getAuthToken: () => string;
}

interface EvaluationResult {
  review_id: number;
  status: string;
  quality_score?: number | null;
  consistency_score?: number | null;
  completeness_score?: number | null;
  average_score?: number | null;
  review_notes?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
  evaluation: {
    id: number;
    status: string;
    completed_at?: string | null;
    started_at?: string | null;
    time_spent_seconds?: number | null;
  };
  study: {
    id: number;
    title: string;
    status: string;
  };
  task: {
    id: number;
    title: string;
    task_type: string;
    evaluation_method: string;
  };
  participant: {
    id: number | null;
    email?: string | null;
    name?: string | null;
  };
  reviewer: {
    id: number | null;
    email?: string | null;
    name?: string | null;
  };
}

interface EvaluationSummary {
  total_results: number;
  completed_reviews: number;
  average_quality_score?: number | null;
  average_consistency_score?: number | null;
  average_completeness_score?: number | null;
  overall_average_score?: number | null;
}

interface StudySummary {
  id: number;
  title: string;
  status: string;
  result_count: number;
  last_reviewed_at?: string | null;
}

const statusColors: Record<string, string> = {
  completed: 'var(--success)',
  approved: 'var(--success)',
  rejected: 'var(--danger)',
  flagged: 'var(--warning)',
  in_review: 'var(--primary)',
  pending: 'var(--muted)',
};

const formatDateTime = (value?: string | null) => {
  if (!value) return '—';
  try {
    const date = new Date(value);
    return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    return value;
  }
};

const formatDuration = (seconds?: number | null) => {
  if (!seconds) return '—';
  const mins = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${mins}m ${sec.toString().padStart(2, '0')}s`;
};

const getScoreAccent = (score?: number | null) => {
  if (score == null) return { bg: 'var(--hover-bg)', color: 'var(--muted)' };
  if (score >= 8) return { bg: 'rgba(34,197,94,0.15)', color: '#22c55e' };
  if (score >= 6) return { bg: 'rgba(234,179,8,0.15)', color: '#eab308' };
  return { bg: 'rgba(239,68,68,0.15)', color: '#ef4444' };
};

const formatScore = (val?: number | null) => {
  if (val == null) return '—';
  return Number(val).toFixed(1);
};

const scoreMetricOptions = [
  { value: 'average', label: 'Overall Avg' },
  { value: 'quality', label: 'Quality' },
  { value: 'consistency', label: 'Consistency' },
  { value: 'completeness', label: 'Completeness' },
];

// Apple-style button component for consistent styling
const AppleButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ onClick, disabled, variant = 'secondary', children, style }) => {
  const baseStyle: React.CSSProperties = {
    padding: '10px 18px',
    borderRadius: 10,
    fontWeight: 600,
    fontSize: 13,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'all 0.2s ease',
    border: 'none',
    ...style,
  };

  const variants: Record<string, React.CSSProperties> = {
    primary: {
      background: 'linear-gradient(180deg, #60a5fa 0%, #3b82f6 100%)',
      color: 'white',
      boxShadow: '0 2px 8px rgba(59, 130, 246, 0.35)',
    },
    secondary: {
      background: 'var(--panel-bg)',
      color: disabled ? 'var(--muted)' : 'var(--text)',
      border: '1px solid var(--border)',
      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
    },
    ghost: {
      background: 'transparent',
      color: '#3b82f6',
      border: '1px solid #3b82f6',
    },
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{ ...baseStyle, ...variants[variant] }}
      onMouseEnter={(e) => {
        if (!disabled) {
          e.currentTarget.style.transform = 'translateY(-1px)';
          e.currentTarget.style.boxShadow = variant === 'primary' 
            ? '0 4px 12px rgba(59, 130, 246, 0.45)' 
            : '0 2px 6px rgba(0, 0, 0, 0.12)';
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = variants[variant].boxShadow as string;
      }}
    >
      {children}
    </button>
  );
};

const StudyResultsPanel: React.FC<StudyResultsPanelProps> = ({ apiBase = API, getAuthToken }) => {
  const router = useRouter();
  const { addNotification } = useNotification();
  const [loading, setLoading] = useState<boolean>(false);
  const [results, setResults] = useState<EvaluationResult[]>([]);
  const [summary, setSummary] = useState<EvaluationSummary | null>(null);
  const [studies, setStudies] = useState<StudySummary[]>([]);
  const [studyFilter, setStudyFilter] = useState<string>('');
  const [scoreMetric, setScoreMetric] = useState<string>('average');
  const [minScore, setMinScore] = useState<string>('');
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const handleMinScoreChange = (value: string) => {
    if (value === '') {
      setMinScore('');
      return;
    }
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.min(10, Math.max(0, parsed));
    setMinScore(clamped.toString());
  };

  const fetchResults = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (studyFilter) params.append('study_id', studyFilter);
      if (scoreMetric) params.append('score_metric', scoreMetric);
      if (minScore) params.append('min_score', minScore);
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/api/researcher/evaluation-results/${params.toString() ? `?${params.toString()}` : ''}`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.detail || 'Failed to load evaluation results');
      }
      const data = await res.json();
      setResults(data.results || []);
      setSummary(data.summary || null);
      setStudies(data.studies || []);
      setLastUpdated(new Date().toISOString());
    } catch (err: any) {
      console.error('Failed to fetch evaluation results:', err);
      addNotification(err.message || 'Failed to load evaluation results', 'error');
      setResults([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [apiBase, getAuthToken, studyFilter, scoreMetric, minScore, addNotification]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const summaryCards = useMemo(() => [
    {
      label: 'Total Reviews',
      value: summary?.total_results ?? 0,
      accent: 'var(--primary)',
      description: 'All evaluations with reviewer feedback',
    },
    {
      label: 'Completed',
      value: summary?.completed_reviews ?? 0,
      accent: 'var(--success)',
      description: 'Reviews marked as completed',
    },
    {
      label: 'Avg Quality',
      value: formatScore(summary?.average_quality_score),
      accent: 'var(--accent)',
      description: 'Mean of reviewer quality scores',
    },
    {
      label: 'Avg Consistency',
      value: formatScore(summary?.average_consistency_score),
      accent: 'var(--warning)',
      description: 'Mean of reviewer consistency scores',
    },
    {
      label: 'Avg Completeness',
      value: formatScore(summary?.average_completeness_score),
      accent: 'var(--primary)',
      description: 'Mean of reviewer completeness scores',
    },
    {
      label: 'Overall Avg',
      value: formatScore(summary?.overall_average_score),
      accent: 'var(--info)',
      description: 'Average of all available reviewer scores',
    },
  ], [summary]);

  const exportCsv = () => {
    if (!results.length) return;
    const header = ['Study', 'Task', 'Reviewer', 'Participant', 'Avg Score', 'Quality', 'Consistency', 'Completeness', 'Eval Status', 'Review Status', 'Completed At', 'Reviewed At'];
    const rows = results.map(r => [
      `"${r.study.title.replace(/"/g, '""')}"`,
      `"${r.task.title.replace(/"/g, '""')}"`,
      `"${(r.reviewer.name || r.reviewer.email || '').replace(/"/g, '""')}"`,
      `"${(r.participant.name || r.participant.email || '').replace(/"/g, '""')}"`,
      formatScore(r.average_score),
      formatScore(r.quality_score),
      formatScore(r.consistency_score),
      formatScore(r.completeness_score),
      r.evaluation.status,
      r.status,
      r.evaluation.completed_at || '',
      r.reviewed_at || '',
    ]);
    const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, `study_results_${new Date().toISOString().slice(0,10)}.csv`);
  };

  const exportPdf = async () => {
    if (!results.length) return;
    const jsPDF = (await import('jspdf')).default;
    const { default: autoTable } = await import('jspdf-autotable');
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Study Results', 14, 18);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 24);
    autoTable(doc, {
      startY: 30,
      head: [['Study', 'Task', 'Reviewer', 'Participant', 'Avg', 'Q', 'C', 'Comp', 'Eval', 'Review']],
      body: results.map(r => [
        r.study.title,
        r.task.title,
        r.reviewer.name || r.reviewer.email || '',
        r.participant.name || r.participant.email || '',
        formatScore(r.average_score),
        formatScore(r.quality_score),
        formatScore(r.consistency_score),
        formatScore(r.completeness_score),
        r.evaluation.status,
        r.status,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [59, 130, 246] },
    });
    doc.save(`study_results_${new Date().toISOString().slice(0,10)}.pdf`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header Section - Apple Style */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        flexWrap: 'wrap', 
        gap: 16, 
        alignItems: 'center',
        paddingBottom: 20,
        borderBottom: '1px solid var(--border)'
      }}>
        <div>
          <h3 style={{ 
            margin: '0 0 6px 0', 
            fontSize: 26, 
            fontWeight: 700, 
            display: 'flex', 
            alignItems: 'center', 
            gap: 10,
            color: 'var(--text)'
          }}>
            <span style={{ 
              fontSize: 28,
              background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent'
            }}>📊</span> 
            Study Results
          </h3>
          {lastUpdated && (
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--muted)' }}>
              Last updated {formatDateTime(lastUpdated)}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <AppleButton onClick={fetchResults} disabled={loading} variant="secondary">
            {loading ? (
              <>
                <span style={{ 
                  display: 'inline-block', 
                  width: 14, 
                  height: 14, 
                  border: '2px solid var(--muted)', 
                  borderTopColor: 'transparent', 
                  borderRadius: '50%', 
                  animation: 'spin 1s linear infinite' 
                }} />
                Refreshing…
              </>
            ) : (
              <>🔄 Refresh</>
            )}
          </AppleButton>
          <AppleButton onClick={exportCsv} disabled={!results.length} variant="secondary">
            📄 Export CSV
          </AppleButton>
          <AppleButton onClick={exportPdf} disabled={!results.length} variant="secondary">
            📕 Export PDF
          </AppleButton>
          <AppleButton
            onClick={() => {
              if (typeof window !== 'undefined') {
                const params = new URLSearchParams();
                if (studyFilter) params.set('studyId', studyFilter);
                const url = `${window.location.origin}/researcher/evaluation-results${params.toString() ? `?${params.toString()}` : ''}`;
                window.open(url, '_blank', 'noopener,noreferrer');
              }
            }}
            variant="primary"
          >
            Open Full Page ↗
          </AppleButton>
        </div>
      </div>

      {/* Summary Cards - Clean Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        {summaryCards.map(card => (
          <div key={card.label} style={{
            background: 'var(--panel-bg)',
            borderRadius: 14,
            padding: '18px 16px',
            border: '1px solid var(--border)',
            transition: 'all 0.2s ease'
          }}>
            <div style={{ 
              fontSize: 11, 
              textTransform: 'uppercase', 
              color: 'var(--muted)', 
              marginBottom: 8,
              fontWeight: 600,
              letterSpacing: '0.5px'
            }}>
              {card.label}
            </div>
            <div style={{ 
              fontSize: 28, 
              fontWeight: 700, 
              color: '#3b82f6',
              lineHeight: 1
            }}>
              {card.value}
            </div>
            <div style={{ 
              fontSize: 11, 
              color: 'var(--muted)', 
              marginTop: 8,
              lineHeight: 1.4
            }}>
              {card.description}
            </div>
          </div>
        ))}
      </div>

      {/* Filters Section */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
        gap: 16, 
        alignItems: 'flex-end',
        background: 'var(--panel-bg)', 
        padding: 20, 
        borderRadius: 14, 
        border: '1px solid var(--border)' 
      }}>
        <div>
          <label style={{ 
            display: 'block', 
            fontSize: 11, 
            fontWeight: 600, 
            marginBottom: 8, 
            textTransform: 'uppercase', 
            letterSpacing: '0.5px', 
            color: 'var(--muted)' 
          }}>
            Study
          </label>
          <select
            value={studyFilter}
            onChange={(e) => setStudyFilter(e.target.value)}
            style={{ 
              width: '100%', 
              padding: '11px 14px', 
              borderRadius: 10, 
              border: '1px solid var(--border)', 
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: 14,
              cursor: 'pointer',
              transition: 'border-color 0.2s'
            }}
          >
            <option value="">All studies</option>
            {studies.map(study => (
              <option key={study.id} value={study.id}>{study.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ 
            display: 'block', 
            fontSize: 11, 
            fontWeight: 600, 
            marginBottom: 8, 
            textTransform: 'uppercase', 
            letterSpacing: '0.5px', 
            color: 'var(--muted)' 
          }}>
            Score Metric
          </label>
          <select
            value={scoreMetric}
            onChange={(e) => setScoreMetric(e.target.value)}
            style={{ 
              width: '100%', 
              padding: '11px 14px', 
              borderRadius: 10, 
              border: '1px solid var(--border)', 
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: 14,
              cursor: 'pointer'
            }}
          >
            {scoreMetricOptions.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ 
            display: 'block', 
            fontSize: 11, 
            fontWeight: 600, 
            marginBottom: 8, 
            textTransform: 'uppercase', 
            letterSpacing: '0.5px', 
            color: 'var(--muted)' 
          }}>
            Min Score
          </label>
          <input
            type="number"
            min={0}
            max={10}
            step={0.1}
            value={minScore}
            placeholder="e.g. 7.5"
            onChange={(e) => handleMinScoreChange(e.target.value)}
            style={{ 
              width: '100%', 
              padding: '11px 14px', 
              borderRadius: 10, 
              border: '1px solid var(--border)', 
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: 14,
              boxSizing: 'border-box'
            }}
          />
          <small style={{ display: 'block', marginTop: 4, color: 'var(--muted)', fontSize: 11 }}>
            Leave empty to see all
          </small>
        </div>
        <div>
          <AppleButton
            onClick={() => { setStudyFilter(''); setScoreMetric('average'); setMinScore(''); }}
            variant="ghost"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Reset Filters
          </AppleButton>
        </div>
      </div>

      {/* Study Quick Filters */}
      {studies.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {studies.map((study) => (
            <button
              key={study.id}
              onClick={() => setStudyFilter(String(study.id) === studyFilter ? '' : String(study.id))}
              style={{
                padding: '8px 14px',
                borderRadius: 20,
                border: String(study.id) === studyFilter ? 'none' : '1px solid var(--border)',
                background: String(study.id) === studyFilter 
                  ? 'linear-gradient(180deg, #60a5fa 0%, #3b82f6 100%)' 
                  : 'var(--panel-bg)',
                color: String(study.id) === studyFilter ? '#fff' : 'var(--text)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                fontWeight: 500,
                transition: 'all 0.2s ease',
                boxShadow: String(study.id) === studyFilter 
                  ? '0 2px 8px rgba(59, 130, 246, 0.35)' 
                  : 'none'
              }}
            >
              <span>{study.title}</span>
              <span style={{ 
                fontSize: 11, 
                opacity: 0.8,
                background: String(study.id) === studyFilter ? 'rgba(255,255,255,0.2)' : 'var(--hover-bg)',
                padding: '2px 6px',
                borderRadius: 10
              }}>
                {study.result_count}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Results List */}
      {loading ? (
        <div style={{ 
          textAlign: 'center', 
          padding: 60, 
          color: 'var(--muted)',
          background: 'var(--panel-bg)',
          borderRadius: 14,
          border: '1px solid var(--border)'
        }}>
          <div style={{ 
            display: 'inline-block', 
            width: 32, 
            height: 32, 
            border: '3px solid var(--border)', 
            borderTopColor: '#3b82f6', 
            borderRadius: '50%', 
            animation: 'spin 1s linear infinite',
            marginBottom: 12
          }} />
          <div>Loading evaluation results…</div>
        </div>
      ) : results.length === 0 ? (
        <div style={{ 
          textAlign: 'center', 
          padding: 60, 
          color: 'var(--muted)', 
          background: 'var(--panel-bg)', 
          borderRadius: 14, 
          border: '1px solid var(--border)' 
        }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>📭</div>
          <div style={{ fontSize: 16, fontWeight: 500 }}>No evaluation results found</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>Try adjusting your filters or check back later</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {results.map(result => {
            const scoreAccent = getScoreAccent(result.average_score);
            return (
            <div key={result.review_id} style={{
              background: 'var(--panel-bg)',
              borderRadius: 14,
              border: '1px solid var(--border)',
              padding: 0,
              overflow: 'hidden',
              transition: 'all 0.2s ease'
            }}>
              {/* Card Header */}
              <div style={{ 
                padding: '16px 20px',
                borderBottom: '1px solid var(--border)',
                display: 'flex', 
                justifyContent: 'space-between', 
                gap: 12, 
                flexWrap: 'wrap',
                alignItems: 'center'
              }}>
                <div>
                  <div style={{ 
                    fontSize: 17, 
                    fontWeight: 600,
                    color: 'var(--text)',
                    marginBottom: 4
                  }}>
                    {result.study.title}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                    Task: {result.task.title}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    background: scoreAccent.bg,
                    color: scoreAccent.color,
                    fontWeight: 600,
                    fontSize: 13
                  }}>
                    Score: {formatScore(result.average_score)}
                  </span>
                  <span style={{
                    padding: '5px 10px',
                    borderRadius: 6,
                    background: result.evaluation.status === 'completed' ? '#dbeafe' : 'var(--hover-bg)',
                    color: result.evaluation.status === 'completed' ? '#1e40af' : 'var(--muted)',
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: 'uppercase'
                  }}>
                    {result.evaluation.status}
                  </span>
                  <span style={{
                    padding: '5px 10px',
                    borderRadius: 6,
                    background: result.status === 'completed' ? '#dcfce7' : result.status === 'rejected' ? '#fee2e2' : 'var(--hover-bg)',
                    color: result.status === 'completed' ? '#166534' : result.status === 'rejected' ? '#991b1b' : 'var(--muted)',
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: 'uppercase'
                  }}>
                    {result.status}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div style={{ padding: '16px 20px' }}>
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', 
                  gap: 20 
                }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase', fontWeight: 600 }}>Participant</div>
                    <div style={{ fontWeight: 500, color: 'var(--text)' }}>{result.participant.name || result.participant.email || '—'}</div>
                    {result.participant.name && result.participant.email && (
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{result.participant.email}</div>
                    )}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase', fontWeight: 600 }}>Reviewer</div>
                    <div style={{ fontWeight: 500, color: 'var(--text)' }}>{result.reviewer.name || result.reviewer.email || '—'}</div>
                    {result.reviewer.name && result.reviewer.email && (
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{result.reviewer.email}</div>
                    )}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase', fontWeight: 600 }}>Scores</div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13 }}>
                        <span style={{ color: 'var(--muted)' }}>Q:</span> <strong>{formatScore(result.quality_score)}</strong>
                      </span>
                      <span style={{ fontSize: 13 }}>
                        <span style={{ color: 'var(--muted)' }}>C:</span> <strong>{formatScore(result.consistency_score)}</strong>
                      </span>
                      <span style={{ fontSize: 13 }}>
                        <span style={{ color: 'var(--muted)' }}>Comp:</span> <strong>{formatScore(result.completeness_score)}</strong>
                      </span>
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase', fontWeight: 600 }}>Timeline</div>
                    <div style={{ fontSize: 12, color: 'var(--text)' }}>
                      Completed: {formatDateTime(result.evaluation.completed_at)}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Time: {formatDuration(result.evaluation.time_spent_seconds)}
                    </div>
                  </div>
                </div>

                {result.review_notes && (
                  <div style={{ 
                    marginTop: 16, 
                    padding: 14, 
                    borderRadius: 10, 
                    background: 'var(--bg)', 
                    border: '1px solid var(--border)',
                    fontSize: 13 
                  }}>
                    <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--text)' }}>📝 Reviewer Notes</div>
                    <div style={{ color: 'var(--text)', lineHeight: 1.5 }}>{result.review_notes}</div>
                  </div>
                )}
              </div>

              {/* Card Footer */}
              <div style={{ 
                padding: '12px 20px', 
                borderTop: '1px solid var(--border)',
                background: 'var(--bg)',
                display: 'flex', 
                gap: 10, 
                flexWrap: 'wrap' 
              }}>
                <AppleButton
                  onClick={() => router.push(`/evaluation-result?studyId=${result.study.id}&evaluationId=${result.evaluation.id}`)}
                  variant="primary"
                >
                  View Evaluation
                </AppleButton>
                <AppleButton
                  onClick={() => router.push(`/researcher/home?studyId=${result.study.id}`)}
                  variant="secondary"
                >
                  Open Study
                </AppleButton>
              </div>
            </div>
          );
          })}
        </div>
      )}
    </div>
  );
};

export default StudyResultsPanel;
