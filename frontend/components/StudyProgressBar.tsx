import React from 'react';

export interface ProgressSegment {
  label: string;
  value: number;
  color: string;
}

export interface StudyProgressBarProps {
  /** Overall completion percentage (0-100) */
  percentage: number;
  /** Optional segments for multi-part progress (completed, in-progress, not-started) */
  segments?: ProgressSegment[];
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Show percentage label */
  showLabel?: boolean;
  /** Custom label text */
  label?: string;
  /** Animate on mount */
  animate?: boolean;
}

/**
 * Reusable progress bar component for study monitoring.
 * Supports single percentage or multi-segment display.
 * Role-agnostic: can be used by researchers or participants.
 */
const StudyProgressBar: React.FC<StudyProgressBarProps> = ({
  percentage,
  segments,
  size = 'md',
  showLabel = true,
  label,
  animate = true,
}) => {
  const heights = { sm: 6, md: 10, lg: 16 };
  const height = heights[size];
  
  // Clamp percentage between 0-100
  const clampedPct = Math.max(0, Math.min(100, percentage));
  
  // Default color based on percentage
  const getDefaultColor = (pct: number) => {
    if (pct >= 80) return '#10b981'; // green
    if (pct >= 50) return '#f59e0b'; // amber
    if (pct >= 25) return '#f97316'; // orange
    return '#ef4444'; // red
  };

  const barColor = getDefaultColor(clampedPct);

  return (
    <div style={{ width: '100%' }}>
      {/* Label row */}
      {showLabel && (
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 4,
          fontSize: size === 'sm' ? 11 : size === 'lg' ? 14 : 12,
        }}>
          <span style={{ color: 'var(--muted)', fontWeight: 500 }}>
            {label || 'Progress'}
          </span>
          <span style={{ fontWeight: 600, color: barColor }}>
            {clampedPct.toFixed(1)}%
          </span>
        </div>
      )}

      {/* Progress bar container */}
      <div
        style={{
          width: '100%',
          height,
          background: 'var(--menu-bg, #e5e7eb)',
          borderRadius: height / 2,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {segments ? (
          // Multi-segment display
          <div style={{ display: 'flex', height: '100%' }}>
            {segments.map((seg, idx) => (
              <div
                key={idx}
                title={`${seg.label}: ${seg.value}%`}
                style={{
                  width: `${seg.value}%`,
                  height: '100%',
                  background: seg.color,
                  transition: animate ? 'width 0.5s ease-out' : 'none',
                }}
              />
            ))}
          </div>
        ) : (
          // Single progress bar
          <div
            style={{
              width: `${clampedPct}%`,
              height: '100%',
              background: barColor,
              borderRadius: height / 2,
              transition: animate ? 'width 0.5s ease-out' : 'none',
            }}
          />
        )}
      </div>
    </div>
  );
};

export default StudyProgressBar;

/**
 * Circular progress indicator for compact displays
 */
export interface CircularProgressProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  showLabel?: boolean;
}

export const CircularProgress: React.FC<CircularProgressProps> = ({
  percentage,
  size = 48,
  strokeWidth = 4,
  showLabel = true,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const clampedPct = Math.max(0, Math.min(100, percentage));
  const offset = circumference - (clampedPct / 100) * circumference;

  const getColor = (pct: number) => {
    if (pct >= 80) return '#10b981';
    if (pct >= 50) return '#f59e0b';
    if (pct >= 25) return '#f97316';
    return '#ef4444';
  };

  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--menu-bg, #e5e7eb)"
          strokeWidth={strokeWidth}
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={getColor(clampedPct)}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.5s ease-out' }}
        />
      </svg>
      {showLabel && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            fontSize: size * 0.22,
            fontWeight: 700,
            color: getColor(clampedPct),
          }}
        >
          {Math.round(clampedPct)}%
        </div>
      )}
    </div>
  );
};

/**
 * Mini stats card with icon and value
 */
export interface StatCardProps {
  icon: string;
  label: string;
  value: number | string;
  subValue?: string;
  color?: string;
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  icon,
  label,
  value,
  subValue,
  color = 'var(--accent)',
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      style={{
        background: 'var(--panel-bg)',
        borderRadius: 10,
        padding: '16px 20px',
        border: '1px solid var(--border)',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.2s',
        minWidth: 140,
      }}
      onMouseEnter={(e) => {
        if (onClick) {
          e.currentTarget.style.borderColor = color;
          e.currentTarget.style.transform = 'translateY(-2px)';
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--border)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 20 }}>{icon}</span>
        <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500, textTransform: 'uppercase' }}>
          {label}
        </span>
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color }}>{value}</div>
      {subValue && (
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{subValue}</div>
      )}
    </div>
  );
};
