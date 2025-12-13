import React, { useState } from 'react';

export type CreateQuizPanelProps = {
  studyId?: number | string;
  onClose: () => void;
  onCreateQuiz: (quizData: { title: string; description: string; passing_threshold?: number; time_limit_minutes?: number }) => void;
  onCreateQuizWithAI?: (quizData: { title: string; description: string; passing_threshold?: number; time_limit_minutes?: number }) => void;
};

const CreateQuizPanel: React.FC<CreateQuizPanelProps> = ({
  studyId,
  onClose,
  onCreateQuiz,
  onCreateQuizWithAI
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [passingThreshold, setPassingThreshold] = useState(70);
  const [timeLimit, setTimeLimit] = useState(30);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);

  const spinKeyframes = `
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
  `;

  const handleSubmit = () => {
    if (!title.trim()) {
      alert('Please enter a quiz title');
      return;
    }
    onCreateQuiz({ title, description, passing_threshold: passingThreshold, time_limit_minutes: timeLimit });
  };

  const handleAISubmit = async () => {
    if (!title.trim()) {
      alert('Please enter a quiz title');
      return;
    }
    if (!description.trim()) {
      alert('Please enter a description to help AI generate better questions');
      return;
    }
    
    setIsGeneratingAI(true);
    try {
      if (onCreateQuizWithAI) {
        await onCreateQuizWithAI({ title, description, passing_threshold: passingThreshold, time_limit_minutes: timeLimit });
      }
    } finally {
      setIsGeneratingAI(false);
    }
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin-animation {
          animation: spin 1s linear infinite;
          display: inline-block;
        }
      ` }} />
      <div style={{ background: 'var(--panel-bg)', padding: 24, borderRadius: 12, boxShadow: 'var(--card-shadow)', maxWidth: 500, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h2 style={{ margin: 0, color: 'var(--text)' }}>Create New Quiz</h2>
          <button 
            style={{ background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 6, padding: '6px 12px', cursor: 'pointer' }} 
            onClick={onClose}
          >
            Cancel
          </button>
        </div>

      <div style={{ marginBottom: 16 }}>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
          Quiz Title <span style={{ color: 'var(--danger)' }}>*</span>
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter quiz title"
          style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, background: 'var(--panel-bg)', color: 'var(--text)' }}
        />
      </div>

      <div style={{ marginBottom: 24 }}>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
          Description
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Enter quiz description (optional)"
          rows={4}
          style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, resize: 'vertical', background: 'var(--panel-bg)', color: 'var(--text)' }}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 24 }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
            Minimum Passing Grade (%)
          </label>
          <input
            type="number"
            min="0"
            max="100"
            value={passingThreshold}
            onChange={(e) => setPassingThreshold(Math.max(0, Math.min(100, Number(e.target.value))))}
            style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, background: 'var(--panel-bg)', color: 'var(--text)' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
            Time Limit (minutes)
          </label>
          <input
            type="number"
            min="1"
            max="300"
            value={timeLimit}
            onChange={(e) => setTimeLimit(Math.max(1, Number(e.target.value)))}
            style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, background: 'var(--panel-bg)', color: 'var(--text)' }}
          />
        </div>
      </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <button
            onClick={handleSubmit}
            style={{ flex: 1, background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, padding: '12px', cursor: 'pointer', fontWeight: 600, fontSize: 15 }}
          >
            Create Quiz
          </button>
          <button
            onClick={handleAISubmit}
            disabled={isGeneratingAI}
            style={{ 
              flex: 1, 
              background: isGeneratingAI ? 'var(--muted)' : 'linear-gradient(135deg, var(--indigo) 0%, var(--purple) 100%)', 
              color: 'white', 
              border: 'none', 
              borderRadius: 6, 
              padding: '12px', 
              cursor: isGeneratingAI ? 'not-allowed' : 'pointer', 
              fontWeight: 600, 
              fontSize: 15,
              opacity: isGeneratingAI ? 0.7 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8
            }}
          >
            {isGeneratingAI ? (
              <>
                <span className="spin-animation">⚙️</span>
                <span>Generating...</span>
              </>
            ) : (
              <>
                <span>✨</span>
                <span>Create with AI</span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
};

export default CreateQuizPanel;
