import React, { useState } from 'react';
import MultipleChoiceQuestion from './QuizQuestions/MultipleChoiceQuestion';
import OpenEndedQuestion from './QuizQuestions/OpenEndedQuestion';
import TrueFalseQuestion from './QuizQuestions/TrueFalseQuestion';

export type QuestionType = 'multiple-choice' | 'open-ended' | 'true-false';

export type Question = {
  id: string;
  type: QuestionType;
  question: string;
  options?: string[];
  correctAnswer?: string | number;
};

export type QuizBuilderPanelProps = {
  quizTitle: string;
  quizDescription: string;
  initialQuestions?: Question[];
  onClose: () => void;
  onSaveQuiz?: (questions: Question[]) => void;
};

const QuizBuilderPanel: React.FC<QuizBuilderPanelProps> = ({
  quizTitle,
  quizDescription,
  initialQuestions = [],
  onClose,
  onSaveQuiz
}) => {
  const [questions, setQuestions] = useState<Question[]>(initialQuestions);
  const [showMenu, setShowMenu] = useState(false);

  const addQuestion = (type: QuestionType) => {
    const newQuestion: Question = {
      id: `q-${Date.now()}-${Math.random()}`,
      type,
      question: '',
      ...(type === 'multiple-choice' && { options: ['', '', '', ''], correctAnswer: 0 }),
      ...(type === 'true-false' && { correctAnswer: 'true' }),
      ...(type === 'open-ended' && { correctAnswer: '' })
    };
    setQuestions([...questions, newQuestion]);
    setShowMenu(false);
  };

  const updateQuestion = (id: string, updatedData: Partial<Question>) => {
    setQuestions(questions.map(q => q.id === id ? { ...q, ...updatedData } : q));
  };

  const deleteQuestion = (id: string) => {
    if (window.confirm('Are you sure you want to delete this question?')) {
      setQuestions(questions.filter(q => q.id !== id));
    }
  };

  const handleSave = () => {
    // Validate questions
    const hasEmptyQuestions = questions.some(q => !q.question.trim());
    if (hasEmptyQuestions) {
      alert('Please fill in all question texts');
      return;
    }

    if (questions.length === 0) {
      alert('Please add at least one question');
      return;
    }

    onSaveQuiz?.(questions);
    alert('Quiz saved successfully!');
  };

  return (
    <div style={{ background: 'var(--bg)', padding: 24 }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, borderBottom: '2px solid var(--border)', paddingBottom: 16 }}>
          <div>
            <h2 style={{ margin: '0 0 8px 0', color: 'var(--text)' }}>{quizTitle}</h2>
            {quizDescription && <p style={{ margin: 0, color: 'var(--muted)' }}>{quizDescription}</p>}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleSave}
              style={{ background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 6, padding: '10px 20px', cursor: 'pointer', fontWeight: 600 }}
            >
              Save Quiz
            </button>
            <button
              onClick={onClose}
              style={{ background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 6, padding: '10px 20px', cursor: 'pointer', fontWeight: 600 }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Questions List */}
        <div style={{ marginBottom: 24 }}>
          {questions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: 'var(--muted)', border: '2px dashed var(--border)', borderRadius: 8, background: 'var(--panel-bg)' }}>
              <p style={{ fontSize: 18, marginBottom: 8 }}>No questions yet</p>
              <p style={{ fontSize: 14 }}>Click the + button to add your first question</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {questions.map((question, index) => (
                <div key={question.id} style={{ background: 'var(--panel-bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 20, position: 'relative' }}>
                  <div style={{ position: 'absolute', top: 12, right: 12 }}>
                    <button
                      onClick={() => deleteQuestion(question.id)}
                      style={{ background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 4, padding: '4px 8px', cursor: 'pointer', fontSize: 12 }}
                    >
                      Delete
                    </button>
                  </div>
                  <div style={{ fontWeight: 600, marginBottom: 12, color: 'var(--muted)', fontSize: 14 }}>
                    Question {index + 1}
                  </div>
                  {question.type === 'multiple-choice' && (
                    <MultipleChoiceQuestion
                      question={question}
                      onChange={(data) => updateQuestion(question.id, data)}
                    />
                  )}
                  {question.type === 'open-ended' && (
                    <OpenEndedQuestion
                      question={question}
                      onChange={(data) => updateQuestion(question.id, data)}
                    />
                  )}
                  {question.type === 'true-false' && (
                    <TrueFalseQuestion
                      question={question}
                      onChange={(data) => updateQuestion(question.id, data)}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add Question Button with Accordion Menu */}
        <div style={{ position: 'fixed', bottom: 32, right: 32 }}>
          {showMenu && (
            <div style={{ position: 'absolute', bottom: 70, right: 0, background: 'var(--panel-bg)', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,0.15)', minWidth: 200, overflow: 'hidden' }}>
              <button
                onClick={() => addQuestion('multiple-choice')}
                style={{ width: '100%', padding: '12px 16px', background: 'var(--panel-bg)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--hover-bg)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'var(--panel-bg)'}
              >
                <span style={{ fontSize: 18 }}>☑️</span>
                <span>Multiple Choice</span>
              </button>
              <button
                onClick={() => addQuestion('open-ended')}
                style={{ width: '100%', padding: '12px 16px', background: 'var(--panel-bg)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--hover-bg)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'var(--panel-bg)'}
              >
                <span style={{ fontSize: 18 }}>✍️</span>
                <span>Open Ended</span>
              </button>
              <button
                onClick={() => addQuestion('true-false')}
                style={{ width: '100%', padding: '12px 16px', background: 'var(--panel-bg)', color: 'var(--text)', border: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--hover-bg)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'var(--panel-bg)'}
              >
                <span style={{ fontSize: 18 }}>✓✗</span>
                <span>True/False</span>
              </button>
            </div>
          )}
          <button
            onClick={() => setShowMenu(!showMenu)}
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'var(--accent)',
              color: 'white',
              border: 'none',
              fontSize: 28,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'transform 0.2s'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
          >
            {showMenu ? '×' : '+'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuizBuilderPanel;
