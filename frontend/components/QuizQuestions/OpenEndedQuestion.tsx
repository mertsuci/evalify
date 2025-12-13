import React from 'react';
import { Question } from '../QuizBuilderPanel';

type OpenEndedQuestionProps = {
  question: Question;
  onChange: (data: Partial<Question>) => void;
};

const OpenEndedQuestion: React.FC<OpenEndedQuestionProps> = ({ question, onChange }) => {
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

      <div style={{ marginBottom: 16 }}>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text)' }}>
          Expected Answer (Model Answer) <span style={{ color: 'var(--danger)' }}>*</span>
        </label>
        <textarea
          value={question.correctAnswer as string || ''}
          onChange={(e) => onChange({ correctAnswer: e.target.value })}
          placeholder="Enter the expected/correct answer that AI will compare against..."
          rows={3}
          style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, resize: 'vertical', background: 'var(--panel-bg)', color: 'var(--text)' }}
        />
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
          💡 AI will compare participant answers against this model answer to determine if they are correct
        </div>
      </div>

      <div style={{ padding: 16, background: 'var(--bg)', borderRadius: 6, border: '1px solid var(--border)' }}>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
          📝 Participants will answer this question in writing
        </div>
        <textarea
          placeholder="Participant will write their answer here..."
          disabled
          rows={4}
          style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, resize: 'none', background: 'var(--panel-bg)', cursor: 'not-allowed', opacity: 0.7, color: 'var(--muted)' }}
        />
      </div>
    </div>
  );
};

export default OpenEndedQuestion;
