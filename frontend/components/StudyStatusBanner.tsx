import React from 'react';

// Import centralized types and utilities
import { StudyStatus } from '../types/study';
import { getStudyStatusConfig, getStudyStatusMessage } from '../utils/studyStatusUtils';

// Re-export for backward compatibility
export type { StudyStatus };

interface StudyStatusBannerProps {
  status: StudyStatus;
  endDate?: string;
  pausedFromStatus?: string;
  approvedCount?: number;
  totalParticipants?: number;
  completionPercentage?: number;
  minParticipants?: number;
}

// Calculate days remaining from end date
const calculateDaysRemaining = (endDate?: string): number | null => {
  if (!endDate) return null;
  const end = new Date(endDate);
  const now = new Date();
  const diffTime = end.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
};

// Get urgency color for days remaining
const getDaysRemainingColor = (days: number | null): { bg: string; color: string } => {
  if (days === null) return { bg: 'var(--hover-bg)', color: 'var(--muted)' };
  if (days < 0) return { bg: 'var(--danger-bg)', color: 'var(--danger)' }; // Overdue - red
  if (days <= 3) return { bg: 'var(--danger-bg)', color: 'var(--danger)' }; // Critical - red
  if (days <= 7) return { bg: 'var(--warning-bg)', color: 'var(--warning-border)' }; // Warning - yellow/orange
  return { bg: 'var(--primary-bg)', color: 'var(--success)' }; // Good - green
};

// Extended status config for banner (adds gradient and icon background)
const getBannerStatusConfig = (status: StudyStatus) => {
  const baseConfig = getStudyStatusConfig(status);
  
  const gradientMap: Record<StudyStatus, { bg: string; iconBg: string }> = {
    draft: {
      bg: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)',
      iconBg: 'var(--warning-bg)',
    },
    active: {
      bg: 'linear-gradient(135deg, var(--info-bg) 0%, var(--primary-border) 100%)',
      iconBg: 'var(--info-bg)',
    },
    in_progress: {
      bg: 'linear-gradient(135deg, var(--info-bg) 0%, var(--info-bg) 100%)',
      iconBg: 'var(--info-bg)',
    },
    paused: {
      bg: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)',
      iconBg: 'var(--warning-bg)',
    },
    completed: {
      bg: 'linear-gradient(135deg, var(--success-bg) 0%, var(--success-light) 100%)',
      iconBg: 'var(--success-bg)',
    },
    archived: {
      bg: 'linear-gradient(135deg, var(--hover-bg) 0%, var(--border) 100%)',
      iconBg: 'var(--hover-bg)',
    },
  };
  
  const gradientConfig = gradientMap[status] || gradientMap.draft;
  
  return {
    ...baseConfig,
    bg: gradientConfig.bg,
    iconBg: gradientConfig.iconBg,
    title: baseConfig.label,
  };
};

// Get contextual message based on status
const getContextualMessage = (
  status: StudyStatus, 
  daysRemaining: number | null,
  pausedFromStatus?: string,
  approvedCount?: number,
  completionPercentage?: number
): string => {
  switch (status) {
    case 'draft':
      return 'Configure your study settings, tasks, and quiz before activation.';
    case 'active':
      if (approvedCount && approvedCount > 0) {
        return `Recruiting participants • ${approvedCount} approved and ready to start`;
      }
      return 'Recruiting participants • Invite and approve participants to begin';
    case 'in_progress':
      if (daysRemaining !== null) {
        if (daysRemaining < 0) {
          return `Evaluation overdue by ${Math.abs(daysRemaining)} days • ${completionPercentage || 0}% complete`;
        }
        if (daysRemaining === 0) {
          return `Ending today • ${completionPercentage || 0}% complete`;
        }
        if (daysRemaining === 1) {
          return `1 day remaining • ${completionPercentage || 0}% complete`;
        }
        return `${daysRemaining} days remaining • ${completionPercentage || 0}% complete`;
      }
      return `Evaluation in progress • ${completionPercentage || 0}% complete`;
    case 'paused':
      const fromStatus = pausedFromStatus === 'in_progress' ? 'In Progress' : 
                        pausedFromStatus === 'active' ? 'Active' : pausedFromStatus;
      return fromStatus ? `Was: ${fromStatus} • Resume to continue or complete the study` : 
                         'Study is paused • Resume to continue or complete the study';
    case 'completed':
      return 'Study has ended • View results and export data';
    case 'archived':
      return 'Historical record • Reopen as draft to modify';
    default:
      return '';
  }
};

const StudyStatusBanner: React.FC<StudyStatusBannerProps> = ({
  status,
  endDate,
  pausedFromStatus,
  approvedCount,
  totalParticipants,
  completionPercentage,
  minParticipants,
}) => {
  const config = getBannerStatusConfig(status);
  const daysRemaining = status === 'in_progress' ? calculateDaysRemaining(endDate) : null;
  const daysColor = getDaysRemainingColor(daysRemaining);
  const message = getContextualMessage(status, daysRemaining, pausedFromStatus, approvedCount, completionPercentage);

  return (
    <div
      style={{
        background: config.bg,
        borderLeft: `4px solid ${config.borderColor}`,
        borderRadius: 8,
        padding: '12px 20px',
        marginBottom: 20,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      {/* Left side - Status info */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: '50%',
            background: config.iconBg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 20,
            border: `2px solid ${config.borderColor}`,
          }}
        >
          {config.icon}
        </div>
        <div>
          <div style={{ 
            fontWeight: 700, 
            fontSize: 16, 
            color: config.color,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}>
            {config.title}
            {status === 'paused' && pausedFromStatus && (
              <span style={{ 
                fontSize: 12, 
                fontWeight: 500,
                padding: '2px 8px',
                borderRadius: 4,
                background: 'rgba(0,0,0,0.1)',
              }}>
                from {pausedFromStatus === 'in_progress' ? 'In Progress' : 
                      pausedFromStatus === 'active' ? 'Active' : pausedFromStatus}
              </span>
            )}
          </div>
          <div style={{ fontSize: 13, color: config.color, opacity: 0.85, marginTop: 2 }}>
            {message}
          </div>
        </div>
      </div>

      {/* Right side - Days remaining (for in_progress) or participant count */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {status === 'in_progress' && daysRemaining !== null && (
          <div
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              background: daysColor.bg,
              border: `1px solid ${daysColor.color}20`,
              textAlign: 'center',
            }}
          >
            <div style={{ 
              fontSize: 20, 
              fontWeight: 700, 
              color: daysColor.color,
              lineHeight: 1,
            }}>
              {daysRemaining < 0 ? `+${Math.abs(daysRemaining)}` : daysRemaining}
            </div>
            <div style={{ fontSize: 11, color: daysColor.color, marginTop: 2 }}>
              {daysRemaining < 0 ? 'days overdue' : daysRemaining === 1 ? 'day left' : 'days left'}
            </div>
          </div>
        )}

        {status === 'active' && totalParticipants !== undefined && (
          <div
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.6)',
              border: '1px solid rgba(0,0,0,0.1)',
              textAlign: 'center',
            }}
          >
            <div style={{ 
              fontSize: 20, 
              fontWeight: 700, 
              color: config.color,
              lineHeight: 1,
            }}>
              {approvedCount || 0}/{totalParticipants}
            </div>
            <div style={{ fontSize: 11, color: config.color, marginTop: 2 }}>
              approved
            </div>
          </div>
        )}

        {status === 'in_progress' && completionPercentage !== undefined && (
          <div
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.6)',
              border: '1px solid rgba(0,0,0,0.1)',
              textAlign: 'center',
              minWidth: 70,
            }}
          >
            <div style={{ 
              fontSize: 20, 
              fontWeight: 700, 
              color: config.color,
              lineHeight: 1,
            }}>
              {completionPercentage}%
            </div>
            <div style={{ fontSize: 11, color: config.color, marginTop: 2 }}>
              complete
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudyStatusBanner;
