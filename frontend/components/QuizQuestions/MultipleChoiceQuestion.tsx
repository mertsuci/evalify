import React from 'react';
import { Question } from '../QuizBuilderPanel';

type MultipleChoiceQuestionProps = {
  question: Question;
  onChange: (data: Partial<Question>) => void;
};

const MultipleChoiceQuestion: React.FC<MultipleChoiceQuestionProps> = ({ question, onChange }) => {
  const options = question.options || ['', '', '', ''];
  const correctAnswer = question.correctAnswer as number || 0;

  const updateOption = (index: number, value: string) => {
    const newOptions = [...options];
    newOptions[index] = value;
    onChange({ options: newOptions });
  };

  const addOption = () => {
    onChange({ options: [...options, ''] });
  };

  const removeOption = (index: number) => {
    if (options.length <= 2) {
      alert('At least 2 options are required');
      return;
    }
    const newOptions = options.filter((_, i) => i !== index);
    onChange({ 
      options: newOptions,
      correctAnswer: correctAnswer >= index && correctAnswer > 0 ? correctAnswer - 1 : correctAnswer
    });
  };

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
          Options
        </label>
        {options.map((option, index) => (
          <div key={index} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <input
              type="radio"
              checked={correctAnswer === index}
              onChange={() => onChange({ correctAnswer: index })}
              style={{ cursor: 'pointer' }}
            />
            <input
              type="text"
              value={option}
              onChange={(e) => updateOption(index, e.target.value)}
              placeholder={`Option ${index + 1}`}
              style={{ flex: 1, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 14, background: 'var(--panel-bg)', color: 'var(--text)' }}
            />
            {options.length > 2 && (
              <button
                onClick={() => removeOption(index)}
                style={{ background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 4, padding: '6px 10px', cursor: 'pointer', fontSize: 12 }}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>

      <button
        onClick={addOption}
        style={{ background: 'var(--muted)', color: 'white', border: 'none', borderRadius: 6, padding: '6px 12px', cursor: 'pointer', fontSize: 13 }}
      >
        + Add Option
      </button>

      <div style={{ marginTop: 12, fontSize: 13, color: 'var(--muted)' }}>
        💡 Click the radio button next to an option to mark it as correct
      </div>
    </div>
  );
};

export default MultipleChoiceQuestion;
