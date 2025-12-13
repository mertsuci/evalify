import React from 'react';
import { Question } from '../QuizBuilderPanel';

type TrueFalseQuestionProps = {
  question: Question;
  onChange: (data: Partial<Question>) => void;
};

const TrueFalseQuestion: React.FC<TrueFalseQuestionProps> = ({ question, onChange }) => {
  const correctAnswer = question.correctAnswer as string || 'true';

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
          Question <span style={{ color: 'var(--danger)' }}>*</span>
        </label>
        <textarea
          value={question.question}
          onChange={(e) => onChange({ question: e.target.value })}
          placeholder="Enter your question..."
          rows={3}
          style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, resize: 'vertical', background: 'var(--panel-bg)', color: 'var(--text)' }}
        />
      </div>

      <div style={{ marginBottom: 12 }}>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
          Correct Answer
        </label>
        <div style={{ display: 'flex', gap: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', border: `2px solid ${correctAnswer === 'true' ? 'var(--primary)' : 'var(--border)'}`, borderRadius: 6, cursor: 'pointer', flex: 1, justifyContent: 'center', background: correctAnswer === 'true' ? 'var(--primary-bg)' : 'var(--panel-bg)' }}>
            <input
              type="radio"
              checked={correctAnswer === 'true'}
              onChange={() => onChange({ correctAnswer: 'true' })}
              style={{ cursor: 'pointer' }}
            />
            <span style={{ fontWeight: 600, color: correctAnswer === 'true' ? 'var(--primary)' : 'var(--text)' }}>✓ True</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', border: `2px solid ${correctAnswer === 'false' ? 'var(--danger)' : 'var(--border)'}`, borderRadius: 6, cursor: 'pointer', flex: 1, justifyContent: 'center', background: correctAnswer === 'false' ? 'var(--danger-bg)' : 'var(--panel-bg)' }}>
            <input
              type="radio"
              checked={correctAnswer === 'false'}
              onChange={() => onChange({ correctAnswer: 'false' })}
              style={{ cursor: 'pointer' }}
            />
            <span style={{ fontWeight: 600, color: correctAnswer === 'false' ? 'var(--danger)' : 'var(--text)' }}>✗ False</span>
          </label>
        </div>
      </div>

      <div style={{ marginTop: 12, fontSize: 13, color: 'var(--muted)' }}>
        💡 Select the correct answer
      </div>
    </div>
  );
};

export default TrueFalseQuestion;
