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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: '0 0 6px 0', fontSize: 24, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>📈</span> Study Results
          </h3>
          {lastUpdated && (
            <div style={{ marginTop: 6, fontSize: 12, color: 'var(--muted)' }}>
              Last updated {formatDateTime(lastUpdated)}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={fetchResults}
            disabled={loading}
            style={{
              padding: '10px 18px',
              borderRadius: 999,
              border: '1px solid var(--border)',
              background: 'var(--panel-bg)',
              cursor: loading ? 'wait' : 'pointer',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              color: 'var(--text)',
              boxShadow: '0 8px 20px rgba(15, 23, 42, 0.08)'
            }}
            >
              {loading ? 'Refreshing…' : '↻ Refresh'}
          </button>
          <button
            onClick={exportCsv}
            disabled={!results.length}
            style={{
              padding: '10px 18px',
              borderRadius: 999,
              border: '1px solid var(--border)',
              background: 'var(--panel-bg)',
              cursor: results.length ? 'pointer' : 'not-allowed',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              color: results.length ? 'var(--text)' : 'var(--muted)'
            }}
          >
            ⬇️ Export CSV
          </button>
          <button
            onClick={exportPdf}
            disabled={!results.length}
            style={{
              padding: '10px 18px',
              borderRadius: 999,
              border: '1px solid var(--border)',
              background: 'var(--panel-bg)',
              cursor: results.length ? 'pointer' : 'not-allowed',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              color: results.length ? 'var(--text)' : 'var(--muted)'
            }}
          >
            📄 Export PDF
          </button>
          <button
            onClick={() => {
              if (typeof window !== 'undefined') {
                const params = new URLSearchParams();
                if (studyFilter) params.set('studyId', studyFilter);
                const url = `${window.location.origin}/researcher/evaluation-results${params.toString() ? `?${params.toString()}` : ''}`;
                window.open(url, '_blank', 'noopener,noreferrer');
              }
            }}
            style={{
              padding: '10px 20px',
              borderRadius: 999,
              border: 'none',
              background: 'linear-gradient(135deg, var(--accent) 0%, var(--purple-dark) 100%)',
              color: '#fff',
              cursor: 'pointer',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 14px 30px rgba(139, 92, 246, 0.3)'
            }}
          >
            Open Full Page ↗
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {summaryCards.map(card => (
          <div key={card.label} style={{
            background: 'var(--panel-bg)',
            borderRadius: 12,
            padding: 16,
            boxShadow: 'var(--card-shadow)',
            border: '1px solid var(--border)'
          }}>
            <div style={{ fontSize: 12, textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 6 }}>{card.label}</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: card.accent }}>{card.value}</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>{card.description}</div>
          </div>
        ))}
      </div>

      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', 
        gap: 16, 
        alignItems: 'flex-end',
        background: 'var(--panel-bg)', 
        padding: 20, 
        borderRadius: 16, 
        border: '1px solid var(--border)' 
      }}>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)' }}>
            Study
          </label>
          <select
            value={studyFilter}
            onChange={(e) => setStudyFilter(e.target.value)}
            style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}
          >
            <option value="">All studies</option>
            {studies.map(study => (
              <option key={study.id} value={study.id}>{study.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)' }}>
            Score Metric
          </label>
          <select
            value={scoreMetric}
            onChange={(e) => setScoreMetric(e.target.value)}
            style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}
          >
            {scoreMetricOptions.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)' }}>
            Min Score
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={minScore}
              placeholder="e.g. 7.5"
              onChange={(e) => handleMinScoreChange(e.target.value)}
              style={{ flex: 1, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}
            />
          </div>
          <small style={{ display: 'block', marginTop: 4, color: 'var(--muted)' }}>
            Leave empty to see all reviews.
          </small>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={() => { setStudyFilter(''); setScoreMetric('average'); setMinScore(''); }}
            style={{
              padding: '12px 18px',
              borderRadius: 12,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              cursor: 'pointer',
              fontWeight: 600,
              width: '100%',
              boxShadow: '0 6px 16px rgba(15, 23, 42, 0.08)'
            }}
          >
            Reset Filters
          </button>
        </div>
      </div>

      {studies.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {studies.map((study) => (
            <button
              key={study.id}
              onClick={() => setStudyFilter(String(study.id) === studyFilter ? '' : String(study.id))}
              style={{
                padding: '8px 12px',
                borderRadius: 999,
                border: '1px solid var(--border)',
                background: String(study.id) === studyFilter ? 'var(--accent)' : 'var(--panel-bg)',
                color: String(study.id) === studyFilter ? '#fff' : 'var(--text)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span>{study.title}</span>
              <span style={{ fontSize: 12, opacity: 0.8 }}>({study.result_count})</span>
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>Loading evaluation results…</div>
      ) : results.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', background: 'var(--panel-bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
          No evaluation results found for the selected filters.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {results.map(result => {
            const scoreAccent = getScoreAccent(result.average_score);
            return (
            <div key={result.review_id} style={{
              background: 'var(--panel-bg)',
              borderRadius: 16,
              border: '1px solid var(--border)',
              padding: 20,
              boxShadow: 'var(--card-shadow)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>Study</div>
                  <div style={{ fontSize: 18, fontWeight: 600 }}>{result.study.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>Task: {result.task.title}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{
                    padding: '6px 14px',
                    borderRadius: 999,
                    background: scoreAccent.bg,
                    color: scoreAccent.color,
                    fontWeight: 600,
                    fontSize: 14
                  }}>
                    Avg Score: {formatScore(result.average_score)}
                  </span>
                  <span style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: '1px solid var(--border)',
                    color: 'var(--muted)',
                    fontSize: 12,
                    textTransform: 'uppercase'
                  }}>
                    Eval {result.evaluation.status}
                  </span>
                  <span style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: '1px solid var(--border)',
                    color: statusColors[result.status] || 'var(--text)',
                    fontSize: 12,
                    textTransform: 'uppercase'
                  }}>
                    Review {result.status}
                  </span>
                </div>
              </div>

              <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16 }}>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Participant</div>
                  <div style={{ fontWeight: 600 }}>{result.participant.name || result.participant.email || '—'}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{result.participant.email || ''}</div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Reviewer</div>
                  <div style={{ fontWeight: 600 }}>{result.reviewer.name || result.reviewer.email || '—'}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{result.reviewer.email || ''}</div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Scores</div>
                  <div style={{ fontSize: 14 }}>
                    Quality: {formatScore(result.quality_score)}
                  </div>
                  <div style={{ fontSize: 14 }}>
                    Consistency: {formatScore(result.consistency_score)}
                  </div>
                  <div style={{ fontSize: 14 }}>
                    Completeness: {formatScore(result.completeness_score)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Timeline</div>
                  <div style={{ fontSize: 14 }}>Completed: {formatDateTime(result.evaluation.completed_at)}</div>
                  <div style={{ fontSize: 14 }}>Reviewed: {formatDateTime(result.reviewed_at)}</div>
                  <div style={{ fontSize: 14 }}>Time spent: {formatDuration(result.evaluation.time_spent_seconds)}</div>
                </div>
              </div>

              {result.review_notes && (
                <div style={{ marginTop: 12, padding: 12, borderRadius: 8, background: 'var(--hover-bg)', fontSize: 14 }}>
                  <strong>Reviewer Notes:</strong>
                  <div style={{ marginTop: 4 }}>{result.review_notes}</div>
                </div>
              )}

              <div style={{ marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  onClick={() => router.push(`/evaluation-result?studyId=${result.study.id}&evaluationId=${result.evaluation.id}`)}
                  style={{
                    padding: '12px 20px',
                    borderRadius: 999,
                    border: 'none',
                    background: 'var(--accent)',
                    color: '#fff',
                    cursor: 'pointer',
                    fontWeight: 600,
                    boxShadow: '0 12px 24px rgba(59, 130, 246, 0.35)'
                  }}
                >
                  View Evaluation
                </button>
                <button
                  onClick={() => router.push(`/researcher/home?studyId=${result.study.id}`)}
                  style={{
                    padding: '12px 20px',
                    borderRadius: 999,
                    border: '1px solid var(--border)',
                    background: 'var(--panel-bg)',
                    cursor: 'pointer',
                    fontWeight: 600,
                    color: 'var(--text)',
                    boxShadow: '0 6px 16px rgba(15, 23, 42, 0.08)'
                  }}
                >
                  Open Study
                </button>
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
