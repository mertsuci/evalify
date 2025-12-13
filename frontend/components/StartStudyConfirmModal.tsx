import React, { useState } from 'react';

interface StartStudyConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  studyTitle: string;
  approvedParticipantCount: number;
  taskCount: number;
  isLoading?: boolean;
}

const StartStudyConfirmModal: React.FC<StartStudyConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  studyTitle,
  approvedParticipantCount,
  taskCount,
  isLoading = false,
}) => {
  const [confirmed, setConfirmed] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (confirmed) {
      onConfirm();
    }
  };

  const handleClose = () => {
    setConfirmed(false);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: 20,
      }}
      onClick={handleClose}
    >
      <div
        style={{
          background: 'var(--panel-bg)',
          borderRadius: 16,
          width: '100%',
          maxWidth: 500,
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-text) 100%)',
            padding: '24px 28px',
            color: 'white',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 32 }}>🚀</span>
            <div>
              <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Start Study</h3>
              <p style={{ margin: '4px 0 0', fontSize: 14, opacity: 0.9 }}>
                Begin evaluation phase
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div style={{ padding: '24px 28px' }}>
          {/* Study name */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 4 }}>Study</div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{studyTitle}</div>
          </div>

          {/* Summary stats */}
          <div style={{ 
            display: 'flex', 
            gap: 16, 
            marginBottom: 24,
            padding: 16,
            background: 'var(--bg)',
            borderRadius: 10,
          }}>
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ 
                fontSize: 28, 
                fontWeight: 700, 
                color: 'var(--accent)',
                lineHeight: 1,
              }}>
                {approvedParticipantCount}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                Approved Participants
              </div>
            </div>
            <div style={{ width: 1, background: 'var(--border)' }} />
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ 
                fontSize: 28, 
                fontWeight: 700, 
                color: 'var(--accent)',
                lineHeight: 1,
              }}>
                {taskCount}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                Evaluation Tasks
              </div>
            </div>
          </div>

          {/* Warning box */}
          <div
            style={{
              background: 'var(--warning-bg)',
              border: '1px solid var(--warning)',
              borderRadius: 10,
              padding: 16,
              marginBottom: 24,
            }}
          >
            <div style={{ display: 'flex', gap: 12 }}>
              <span style={{ fontSize: 24 }}>⚠️</span>
              <div>
                <div style={{ fontWeight: 600, color: 'var(--warning-text)', marginBottom: 6 }}>
                  Important: This action cannot be undone
                </div>
                <ul style={{ 
                  margin: 0, 
                  paddingLeft: 20, 
                  color: 'var(--warning-text)',
                  fontSize: 13,
                  lineHeight: 1.6,
                }}>
                  <li>All approved participants will be moved to <strong>active</strong> status</li>
                  <li>You will <strong>not be able to edit</strong> tasks, quiz, or artifacts</li>
                  <li>Participants will be able to begin their evaluations</li>
                  <li>You can still <strong>pause</strong> or <strong>complete</strong> the study later</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Confirmation checkbox */}
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              cursor: 'pointer',
              padding: 12,
              borderRadius: 8,
              border: `2px solid ${confirmed ? 'var(--accent)' : 'var(--border)'}`,
              background: confirmed ? 'var(--accent)10' : 'transparent',
              transition: 'all 0.2s',
            }}
          >
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              style={{
                width: 20,
                height: 20,
                marginTop: 2,
                cursor: 'pointer',
                accentColor: 'var(--accent)',
              }}
            />
            <span style={{ fontSize: 14, lineHeight: 1.5 }}>
              I understand that starting this study will lock editing and begin the evaluation phase 
              for all {approvedParticipantCount} approved participant{approvedParticipantCount !== 1 ? 's' : ''}.
            </span>
          </label>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 28px 24px',
            display: 'flex',
            gap: 12,
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={handleClose}
            disabled={isLoading}
            style={{
              padding: '12px 24px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--panel-bg)',
              color: 'var(--text)',
              fontSize: 14,
              fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              opacity: isLoading ? 0.6 : 1,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!confirmed || isLoading}
            style={{
              padding: '12px 24px',
              borderRadius: 8,
              border: 'none',
              background: confirmed && !isLoading
                ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-text) 100%)'
                : 'var(--disabled-bg)',
              color: confirmed && !isLoading ? 'white' : 'var(--muted)',
              fontSize: 14,
              fontWeight: 600,
              cursor: confirmed && !isLoading ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.2s',
            }}
          >
            {isLoading ? (
              <>
                <span style={{ 
                  display: 'inline-block',
                  width: 16,
                  height: 16,
                  border: '2px solid white',
                  borderTopColor: 'transparent',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite',
                }} />
                Starting...
              </>
            ) : (
              <>
                🚀 Start Study
              </>
            )}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default StartStudyConfirmModal;
