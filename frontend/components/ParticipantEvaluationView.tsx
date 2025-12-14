import React, { useState, useEffect, useRef, useCallback } from 'react';
import PdfAnnotationViewer from './PdfAnnotationViewer';
import InfoButton from './InfoButton';
import AnnotationQuestionRenderer from './AnnotationQuestionRenderer';
import { AnnotationHQuestion, AnnotationEntry, CodeEditQuestion, CodeEditEntry } from '../types/templateLab';
import dynamic from 'next/dynamic';

// Dynamically import Monaco Editor to avoid SSR issues
const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

// Language detection based on file extension
const getLanguageFromFilename = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const languageMap: { [key: string]: string } = {
    'js': 'javascript',
    'jsx': 'javascript',
    'ts': 'typescript',
    'tsx': 'typescript',
    'py': 'python',
    'java': 'java',
    'c': 'c',
    'cpp': 'cpp',
    'cc': 'cpp',
    'h': 'c',
    'hpp': 'cpp',
    'cs': 'csharp',
    'go': 'go',
    'rs': 'rust',
    'rb': 'ruby',
    'php': 'php',
    'swift': 'swift',
    'kt': 'kotlin',
    'scala': 'scala',
    'r': 'r',
    'sql': 'sql',
    'html': 'html',
    'css': 'css',
    'scss': 'scss',
    'less': 'less',
    'json': 'json',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml',
    'md': 'markdown',
    'sh': 'shell',
    'bash': 'shell',
    'zsh': 'shell',
    'txt': 'plaintext',
  };
  return languageMap[ext] || 'plaintext';
};

// Check if file is a code file (only programming languages, not text files)
// Text files like txt, md should remain as PDF for annotation support
const isCodeFile = (filename: string): boolean => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const codeExtensions = [
    'py', 'js', 'jsx', 'ts', 'tsx', 'java', 'c', 'cpp', 'cc', 'h', 'hpp',
    'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala'
  ];
  return codeExtensions.includes(ext);
};

interface Artifact {
  id: number;
  title: string;
  description?: string;
  filename: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  artifact_type: string;
  display_position?: number;
}

interface EvaluationTask {
  id: number;
  study_id: number;
  study_title: string;
  study_description: string;
  title: string;
  description: string;
  task_type: string;
  evaluation_method: string;
  time_limit_minutes: number;
  instructions: string;
  rating_criteria?: any[]; // Template Lab questions
  evaluation_id?: number;
  evaluation_status?: string;
}

interface CodeEdit {
  artifact_id: number;
  original_content: string;
  edited_content: string;
  edit_summary?: string;
  lines_added?: number;
  lines_removed?: number;
}

interface Annotation {
  id?: number;
  artifact_id: number;
  annotation_text: string;
  highlighted_text?: string;
  start_position?: number;
  end_position?: number;
  line_number?: number;
  annotation_type?: string;
}

interface ParticipantEvaluationViewProps {
  task: EvaluationTask;
  artifacts: Artifact[];
  evaluationId: number;
  onComplete: () => void;
  onClose: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  currentTaskIndex?: number;
  totalTasks?: number;
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const ParticipantEvaluationView: React.FC<ParticipantEvaluationViewProps> = ({
  task,
  artifacts,
  evaluationId,
  onComplete,
  onClose,
  onNext,
  onPrevious,
  currentTaskIndex,
  totalTasks
}) => {
  const [artifactContents, setArtifactContents] = useState<{[key: number]: string}>({});
  const [originalContents, setOriginalContents] = useState<{[key: number]: string}>({});
  const [editedContents, setEditedContents] = useState<{[key: number]: string}>({});
  const [codeEdits, setCodeEdits] = useState<{[key: number]: CodeEdit}>({});
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [newAnnotation, setNewAnnotation] = useState<string>('');
  const [annotationLineNumber, setAnnotationLineNumber] = useState<string>('');
  const [selectedArtifactId, setSelectedArtifactId] = useState<number | null>(artifacts[0]?.id || null);
  const [showAnnotationPanel, setShowAnnotationPanel] = useState(true);
  const [savingEdit, setSavingEdit] = useState<number | null>(null);
  const [editMode, setEditMode] = useState<{[key: number]: boolean}>({});
  const [startTime] = useState<number>(Date.now());
  const [timeSpentSeconds, setTimeSpentSeconds] = useState<number>(0);
  const [questionResponses, setQuestionResponses] = useState<{[key: string]: any}>({});
  
  // NEW: Selected question tracking for dynamic artifact area behavior
  const [selectedQuestionIndex, setSelectedQuestionIndex] = useState<number | null>(null);
  
  // NEW: Per-question code edits tracking (key: questionId, value: {artifactId: editedContent})
  const [questionCodeEdits, setQuestionCodeEdits] = useState<{[questionId: string]: {[artifactId: number]: string}}>({});
  
  // Get currently selected question
  const selectedQuestion = selectedQuestionIndex !== null && task.rating_criteria 
    ? task.rating_criteria[selectedQuestionIndex] 
    : null;
  const selectedQuestionType = selectedQuestion?.type || null;
  const scrollRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Check if task uses annotation_h questions - if so, hide the old annotation panel
  // since AnnotationQuestionRenderer provides a better annotation experience
  const hasAnnotationHQuestions = task.rating_criteria?.some((q: any) => q.type === 'annotation_h') || false;
  const shouldShowOldAnnotationPanel = !hasAnnotationHQuestions;

  // Track time spent on task
  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setTimeSpentSeconds(elapsed);
    }, 1000);

    return () => clearInterval(interval);
  }, [startTime]);

  // Keyboard navigation for tasks
  useEffect(() => {
    if (!onNext && !onPrevious) return; // No navigation available

    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if user is typing in an input/textarea/editor
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || 
          target.tagName === 'TEXTAREA' || 
          target.isContentEditable ||
          target.closest('.monaco-editor')) {
        return; // Don't interfere with text input
      }
      
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowUp') && onPrevious) {
        e.preventDefault();
        onPrevious();
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowDown') && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNext, onPrevious]);

  // Format time for display
  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    return `${minutes}m ${secs}s`;
  };

  const getAuthToken = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  };

  // Load artifact content
  const loadArtifactContent = async (artifact: Artifact) => {
    if (artifactContents[artifact.id] !== undefined) return;

    try {
      const token = getAuthToken();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';
      // Fetch once and decide based on Content-Type (some artifacts are converted to PDF server-side)
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
        headers: token ? { 'X-User-Id': token } : {},
      });

      if (!res.ok) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
        return;
      }

      const contentType = (res.headers.get('Content-Type') || '').toLowerCase();

      if (contentType.includes('pdf')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        return;
      }

      if (contentType.startsWith('image/')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        return;
      }

      try {
        const text = await res.text();
        setArtifactContents(prev => ({ ...prev, [artifact.id]: text }));
        // Store original content for code files (for diff comparison later)
        if (isCodeFile(filename)) {
          setOriginalContents(prev => ({ ...prev, [artifact.id]: text }));
          setEditedContents(prev => ({ ...prev, [artifact.id]: text }));
        }
      } catch (e) {
        setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
      }
    } catch (err) {
      console.error('Error loading artifact content:', err);
      setArtifactContents(prev => ({ ...prev, [artifact.id]: 'ERROR_LOADING_CONTENT' }));
    }
  };

  // Load existing code edits
  const loadCodeEdits = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/code-edits/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const edits = await res.json();
        const editsMap: {[key: number]: CodeEdit} = {};
        const editedMap: {[key: number]: string} = {};
        const originalMap: {[key: number]: string} = {};
        edits.forEach((edit: any) => {
          editsMap[edit.artifact_id] = edit;
          editedMap[edit.artifact_id] = edit.edited_content;
          // Update originalContents to match saved edited_content to prevent false "unsaved changes" message
          originalMap[edit.artifact_id] = edit.edited_content;
        });
        setCodeEdits(editsMap);
        setEditedContents(prev => ({ ...prev, ...editedMap }));
        // Also update originalContents so saved edits don't show as "unsaved changes"
        setOriginalContents(prev => ({ ...prev, ...originalMap }));
      }
    } catch (err) {
      console.error('Error loading code edits:', err);
    }
  };

  // Save code edit
  const saveCodeEdit = async (artifactId: number) => {
    const original = originalContents[artifactId] || '';
    const edited = editedContents[artifactId] || '';
    
    if (original === edited) {
      alert('No changes to save');
      return;
    }

    setSavingEdit(artifactId);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/code-edits/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          artifact_id: artifactId,
          original_content: original,
          edited_content: edited,
          edit_summary: ''
        })
      });

      if (!res.ok) throw new Error('Failed to save code edit');

      const result = await res.json();
      setCodeEdits(prev => ({
        ...prev,
        [artifactId]: {
          artifact_id: artifactId,
          original_content: original,
          edited_content: edited,
          lines_added: result.lines_added,
          lines_removed: result.lines_removed
        }
      }));
      setEditMode(prev => ({ ...prev, [artifactId]: false }));
      alert(`Code saved! (+${result.lines_added} / -${result.lines_removed} lines)`);
    } catch (e) {
      console.error('Error saving code edit:', e);
      alert('Failed to save code edit');
    } finally {
      setSavingEdit(null);
    }
  };

  // Reset code to original
  const resetCode = (artifactId: number) => {
    const original = originalContents[artifactId] || '';
    setEditedContents(prev => ({ ...prev, [artifactId]: original }));
    setEditMode(prev => ({ ...prev, [artifactId]: false }));
  };

  // Load saved question responses for resuming evaluations
  const loadSavedResponses = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/responses/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const data = await res.json();
        if (data.responses && Object.keys(data.responses).length > 0) {
          // Convert saved responses to component state format
          const loadedResponses: {[key: string]: any} = {};
          Object.entries(data.responses).forEach(([questionId, responseData]: [string, any]) => {
            loadedResponses[questionId] = responseData.value;
          });
          setQuestionResponses(loadedResponses);
          console.log('Loaded saved responses:', loadedResponses);
        }
      }
    } catch (err) {
      console.error('Error loading saved responses:', err);
    }
  };

  // Save progress without completing
  const saveProgress = async () => {
    try {
      const token = getAuthToken();
      
      // Prepare question responses in the format backend expects
      const formattedResponses: {[key: string]: {type: string, value: any}} = {};
      Object.entries(questionResponses).forEach(([questionId, value]) => {
        const question = task.rating_criteria?.find((q: any) => q.id === questionId);
        if (question) {
          formattedResponses[questionId] = {
            type: question.type,
            value: value
          };
        }
      });
      
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/save-progress/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          time_spent_seconds: timeSpentSeconds,
          question_responses: formattedResponses
        })
      });

      if (!res.ok) {
        throw new Error('Failed to save progress');
      }

      const result = await res.json();
      console.log('Progress saved:', result);
      return true;
    } catch (e) {
      console.error('Error saving progress:', e);
      return false;
    }
  };

  // Auto-save progress every 30 seconds
  useEffect(() => {
    const autoSaveInterval = setInterval(() => {
      if (Object.keys(questionResponses).length > 0) {
        saveProgress();
      }
    }, 30000); // 30 seconds

    return () => clearInterval(autoSaveInterval);
  }, [questionResponses, timeSpentSeconds, evaluationId]);

  // Load content for all artifacts
  useEffect(() => {
    artifacts.forEach(artifact => loadArtifactContent(artifact));
    loadCodeEdits();
    loadSavedResponses(); // Load any previously saved responses
  }, [artifacts]);

  // Load existing annotations
  useEffect(() => {
    const fetchAnnotations = async () => {
      try {
        const token = getAuthToken();
        const res = await fetch(`${API}/api/evaluations/${evaluationId}/annotations/`, {
          headers: token ? { 'X-User-Id': token } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setAnnotations(data);
        }
      } catch (err) {
        console.error('Error loading annotations:', err);
      }
    };
    fetchAnnotations();
  }, [evaluationId]);

  // Synchronized scrolling
  const handleScroll = (index: number) => (e: React.UIEvent<HTMLDivElement>) => {
    const scrollTop = e.currentTarget.scrollTop;
    scrollRefs.current.forEach((ref, i) => {
      if (i !== index && ref) {
        ref.scrollTop = scrollTop;
      }
    });
  };

  // Add annotation
  const addAnnotation = async () => {
    if (!newAnnotation.trim() || !selectedArtifactId) {
      alert('Please enter annotation text');
      return;
    }

    try {
      const token = getAuthToken();
      const lineNum = annotationLineNumber ? parseInt(annotationLineNumber, 10) : null;
      
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/annotations/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          artifact_id: selectedArtifactId,
          annotation_text: newAnnotation,
          annotation_type: 'comment',
          line_number: lineNum
        })
      });

      if (!res.ok) throw new Error('Failed to add annotation');

      const annotation = await res.json();
      setAnnotations(prev => [...prev, annotation]);
      setNewAnnotation('');
      setAnnotationLineNumber('');
      alert('Annotation added successfully!');
    } catch (e) {
      console.error('Error adding annotation:', e);
      alert('Failed to add annotation');
    }
  };

  // Complete evaluation with time tracking
  const handleCompleteEvaluation = async () => {
    try {
      const token = getAuthToken();
      
      // Prepare question responses in the format backend expects
      const formattedResponses: {[key: string]: {type: string, value: any}} = {};
      Object.entries(questionResponses).forEach(([questionId, value]) => {
        const question = task.rating_criteria?.find((q: any) => q.id === questionId);
        if (question) {
          formattedResponses[questionId] = {
            type: question.type,
            value: value
          };
        }
      });
      
      console.log('Completing evaluation:', {
        evaluationId,
        timeSpentSeconds,
        questionResponses: formattedResponses,
        url: `${API}/api/evaluations/${evaluationId}/complete/`
      });
      
      const res = await fetch(`${API}/api/evaluations/${evaluationId}/complete/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          time_spent_seconds: timeSpentSeconds,
          question_responses: formattedResponses
        })
      });

      console.log('Response status:', res.status);
      const responseText = await res.text();
      console.log('Response body:', responseText);

      if (!res.ok) {
        throw new Error(`Failed to complete evaluation: ${res.status} - ${responseText}`);
      }

      alert(`Evaluation completed! Time spent: ${formatTime(timeSpentSeconds)}`);
      onComplete();
    } catch (e) {
      console.error('Error completing evaluation:', e);
      alert('Failed to complete evaluation. Please try again.');
    }
  };


  // Determine grid layout based on task type and number of artifacts
  const getGridLayout = () => {
    const count = artifacts.length;
    
    // Task type specific layouts
    switch (task.task_type) {
      case 'side_by_side':
        return count === 2 ? 'repeat(2, 1fr)' : '1fr';
      case 'three_way':
        return count === 3 ? 'repeat(3, 1fr)' : count === 2 ? 'repeat(2, 1fr)' : '1fr';
      case 'single_artifact':
        return '1fr';
      case 'sequential':
        return '1fr'; // One at a time
      case 'comparative':
        return count === 2 ? 'repeat(2, 1fr)' : count >= 3 ? 'repeat(3, 1fr)' : '1fr';
      default:
        // Auto layout based on count
        return count === 1 ? '1fr' : count === 2 ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)';
    }
  };

  const gridCols = getGridLayout();

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'var(--panel-bg)',
      zIndex: 1000,
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '2px solid var(--border)',
        background: 'var(--bg)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Navigation Buttons */}
          {onPrevious && totalTasks && totalTasks > 1 && (
            <button
              onClick={onPrevious}
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--panel-bg)',
                color: 'var(--text)',
                cursor: 'pointer',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 4
              }}
              title="Previous Task (Arrow Left/Up)"
            >
              ← Prev
            </button>
          )}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{task.title}</h2>
              {totalTasks && totalTasks > 1 && currentTaskIndex !== undefined && (
                <span style={{ 
                  fontSize: 12, 
                  padding: '2px 8px', 
                  borderRadius: 10, 
                  background: 'rgba(59, 130, 246, 0.15)', 
                  color: 'var(--primary)',
                  fontWeight: 600 
                }}>
                  {currentTaskIndex + 1} / {totalTasks}
                </span>
              )}
            </div>
            <p style={{ margin: '4px 0 0 0', color: 'var(--muted)', fontSize: 14 }}>{task.description}</p>
          </div>
          {onNext && totalTasks && totalTasks > 1 && (
            <button
              onClick={onNext}
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--panel-bg)',
                color: 'var(--text)',
                cursor: 'pointer',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 4
              }}
              title="Next Task (Arrow Right/Down)"
            >
              Next →
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <InfoButton
            title="Evaluation Guide"
            content={
              <div>
                <p style={{ marginTop: 0 }}><strong>View Artifacts:</strong> Click on any artifact to view and interact with it.</p>
                <p><strong>Add Annotations:</strong> Select text and click the annotation button to add notes or comments.</p>
                <p><strong>Edit Code:</strong> For code artifacts, use the editor to make changes and improvements.</p>
                <p><strong>Answer Questions:</strong> Complete all rating criteria questions at the bottom.</p>
                <p><strong>Navigation:</strong> Use arrow keys or buttons to move between tasks.</p>
                <p style={{ marginBottom: 0, fontSize: 12, color: 'var(--muted)' }}>💡 Tip: Your progress is automatically saved as you work.</p>
              </div>
            }
            position="left"
          />
          <div style={{ 
            padding: '8px 16px', 
            background: 'rgba(59, 130, 246, 0.1)', 
            borderRadius: 8, 
            border: '1px solid var(--primary)',
            fontWeight: 600,
            color: 'var(--primary)',
            fontSize: 14
          }}>
            ⏱️ {formatTime(timeSpentSeconds)}
          </div>
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--danger)',
              color: 'white',
              cursor: 'pointer',
              fontWeight: 500
            }}
          >
            ✕ Close
          </button>
        </div>
      </div>

      {/* Instructions */}
      {task.instructions && (
        <div style={{
          padding: '12px 20px',
          background: 'rgba(59, 130, 246, 0.1)',
          borderBottom: '1px solid var(--border)',
          fontSize: 14
        }}>
          <strong>📋 Instructions:</strong> {task.instructions}
        </div>
      )}

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
        {/* Main Scrollable Content - Artifacts + Questions */}
        <div style={{
          flex: 1,
          overflow: 'auto',
          padding: '16px',
          marginRight: (shouldShowOldAnnotationPanel && showAnnotationPanel) ? '340px' : '0',
          transition: 'margin-right 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          {/* Dynamic Artifact Area - adapts based on selected question type */}
          <div style={{
            marginBottom: task.rating_criteria && task.rating_criteria.length > 0 ? '24px' : '0',
            background: 'var(--bg)',
            borderRadius: '12px',
            border: `2px solid ${selectedQuestionType === 'code_edit' ? 'var(--success)' : selectedQuestionType === 'annotation_h' ? 'var(--accent)' : 'var(--border)'}`,
            overflow: 'hidden'
          }}>
            {/* Dynamic Mode Indicator */}
            {selectedQuestionType && (
              <div style={{
                padding: '12px 16px',
                background: selectedQuestionType === 'code_edit' 
                  ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(59, 130, 246, 0.1) 100%)'
                  : selectedQuestionType === 'annotation_h'
                  ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(139, 92, 246, 0.1) 100%)'
                  : 'var(--panel-bg)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 20 }}>
                    {selectedQuestionType === 'code_edit' ? '💻' : selectedQuestionType === 'annotation_h' ? '🎨' : '📄'}
                  </span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>
                      {selectedQuestionType === 'code_edit' 
                        ? 'Code Editor Mode' 
                        : selectedQuestionType === 'annotation_h'
                        ? 'Annotation Mode'
                        : 'View Mode'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {selectedQuestionType === 'code_edit' 
                        ? 'Edit code directly - changes are saved with this question'
                        : selectedQuestionType === 'annotation_h'
                        ? 'Click and highlight to add annotations'
                        : 'Click a question below to interact with artifacts'}
                    </div>
                  </div>
                </div>
                {selectedQuestion && (
                  <button
                    onClick={() => setSelectedQuestionIndex(null)}
                    style={{
                      padding: '6px 12px',
                      background: 'var(--panel-bg)',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'var(--text)'
                    }}
                  >
                    ✕ Exit Mode
                  </button>
                )}
              </div>
            )}

            {/* Artifacts Display */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: gridCols,
              gap: '8px',
              padding: '16px'
            }}>
              {artifacts.map((artifact, index) => {
                const filename = artifact.filename || artifact.title || '';
                const isCode = isCodeFile(filename);
                const questionId = selectedQuestion?.id || '';
                const questionEdits = questionCodeEdits[questionId] || {};
                const hasQuestionEdit = questionEdits[artifact.id] !== undefined;
                
                return (
                  <div
                    key={artifact.id}
                    onClick={() => setSelectedArtifactId(artifact.id)}
                    style={{
                      border: `2px solid ${selectedArtifactId === artifact.id ? 'var(--accent)' : 'var(--border)'}`,
                      borderRadius: '8px',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      cursor: 'pointer',
                      background: selectedArtifactId === artifact.id ? 'rgba(59, 130, 246, 0.05)' : 'var(--bg)',
                      minHeight: selectedQuestionType === 'code_edit' || selectedQuestionType === 'annotation_h' ? '500px' : '400px',
                      maxHeight: '700px'
                    }}
                  >
                    {/* Artifact Header */}
                    <div style={{
                      padding: '12px 16px',
                      background: selectedArtifactId === artifact.id ? 'var(--accent)' : 'var(--bg)',
                      color: selectedArtifactId === artifact.id ? 'white' : 'var(--text)',
                      borderBottom: '1px solid var(--border)',
                      fontWeight: 600,
                      fontSize: 14,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <span>{artifact.title || artifact.filename}</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {/* Mode-specific badge */}
                        {selectedQuestionType === 'code_edit' && isCode && (
                          <span style={{
                            padding: '2px 8px',
                            background: hasQuestionEdit ? 'var(--success)' : 'rgba(255,255,255,0.2)',
                            color: 'white',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 600
                          }}>
                            {hasQuestionEdit ? '✓ Modified' : '✏️ Editable'}
                          </span>
                        )}
                        {selectedQuestionType === 'annotation_h' && (
                          <span style={{
                            padding: '2px 8px',
                            background: 'rgba(255,255,255,0.2)',
                            color: 'white',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 600
                          }}>
                            🎨 Annotate
                          </span>
                        )}
                        {/* Edit badge for global code edits */}
                        {isCode && codeEdits[artifact.id] && !selectedQuestionType && (
                          <span style={{
                            padding: '2px 8px',
                            background: 'var(--primary)',
                            color: 'white',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 600
                          }}>
                            ✓ Edited
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Artifact Content - Dynamic based on question type */}
                    <div
                      ref={el => scrollRefs.current[index] = el}
                      onScroll={handleScroll(index)}
                      style={{
                        flex: 1,
                        overflow: 'auto',
                        padding: selectedQuestionType === 'annotation_h' ? '0' : '16px'
                      }}
                    >
                      {selectedQuestionType === 'annotation_h' ? (
                        // Annotation Mode - Show AnnotationQuestionRenderer inline
                        <AnnotationQuestionRenderer
                          question={selectedQuestion as AnnotationHQuestion}
                          artifacts={[artifact]}
                          artifactContents={artifactContents}
                          annotations={(questionResponses[questionId]?.value || []) as AnnotationEntry[]}
                          onAnnotationsChange={(newAnnotations) => {
                            setQuestionResponses(prev => ({
                              ...prev,
                              [questionId]: {
                                type: 'annotation_h',
                                value: newAnnotations,
                                submitted_at: new Date().toISOString()
                              }
                            }));
                          }}
                          readOnly={false}
                        />
                      ) : selectedQuestionType === 'code_edit' && isCode ? (
                        // Code Edit Mode - Editable Monaco Editor
                        <div style={{ height: '100%', minHeight: '450px', display: 'flex', flexDirection: 'column' }}>
                          <div style={{
                            padding: '8px 12px',
                            background: 'rgba(16, 185, 129, 0.1)',
                            borderBottom: '1px solid var(--border)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <button
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  const currentContent = questionEdits[artifact.id] || editedContents[artifact.id] || originalContents[artifact.id] || '';
                                  if (currentContent !== originalContents[artifact.id]) {
                                    // Save the edit
                                    const originalContent = originalContents[artifact.id] || '';
                                    const editedContent = questionEdits[artifact.id] || editedContents[artifact.id] || '';
                                    
                                    // Update question response with code edit
                                    setQuestionResponses(prev => {
                                      const current = prev[questionId] || { type: 'code_edit', value: [], submitted_at: new Date().toISOString() };
                                      const edits = (current.value || []) as CodeEditEntry[];
                                      const existingIndex = edits.findIndex((e: CodeEditEntry) => e.artifact_id === artifact.id);
                                      
                                      const newEdit: CodeEditEntry = {
                                        artifact_id: artifact.id,
                                        original_content: originalContent,
                                        edited_content: editedContent,
                                        edit_summary: '',
                                        lines_added: (editedContent.split('\n').length - originalContent.split('\n').length) > 0 
                                          ? editedContent.split('\n').length - originalContent.split('\n').length : 0,
                                        lines_removed: (originalContent.split('\n').length - editedContent.split('\n').length) > 0
                                          ? originalContent.split('\n').length - editedContent.split('\n').length : 0,
                                        created_at: new Date().toISOString(),
                                        updated_at: new Date().toISOString()
                                      };
                                      
                                      if (existingIndex >= 0) {
                                        edits[existingIndex] = newEdit;
                                      } else {
                                        edits.push(newEdit);
                                      }
                                      
                                      return {
                                        ...prev,
                                        [questionId]: {
                                          type: 'code_edit',
                                          value: edits,
                                          submitted_at: new Date().toISOString()
                                        }
                                      };
                                    });
                                    
                                    alert('Code changes saved for this question!');
                                  }
                                }}
                                style={{
                                  padding: '6px 12px',
                                  background: (questionEdits[artifact.id] || editedContents[artifact.id]) !== originalContents[artifact.id] 
                                    ? 'var(--success)' 
                                    : 'var(--muted)',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: 4,
                                  cursor: (questionEdits[artifact.id] || editedContents[artifact.id]) !== originalContents[artifact.id] 
                                    ? 'pointer' 
                                    : 'not-allowed',
                                  fontSize: 12,
                                  fontWeight: 600
                                }}
                              >
                                💾 Save Changes
                              </button>
                              <button
                                onClick={(e) => { 
                                  e.stopPropagation();
                                  // Reset to original
                                  setQuestionCodeEdits(prev => {
                                    const updated = { ...prev };
                                    if (updated[questionId]) {
                                      delete updated[questionId][artifact.id];
                                    }
                                    return updated;
                                  });
                                  setEditedContents(prev => ({ ...prev, [artifact.id]: originalContents[artifact.id] }));
                                }}
                                style={{
                                  padding: '6px 12px',
                                  background: 'var(--danger)',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: 4,
                                  cursor: 'pointer',
                                  fontSize: 12,
                                  fontWeight: 600
                                }}
                              >
                                ↩️ Reset
                              </button>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {(questionEdits[artifact.id] || editedContents[artifact.id]) !== originalContents[artifact.id] 
                                ? <span style={{ color: 'var(--warning)' }}>⚠️ Unsaved changes</span>
                                : <span style={{ color: 'var(--success)' }}>✓ No changes</span>}
                            </div>
                          </div>
                          <div style={{ flex: 1, minHeight: '400px' }}>
                            <MonacoEditor
                              height="100%"
                              language={getLanguageFromFilename(filename)}
                              value={questionEdits[artifact.id] || editedContents[artifact.id] || artifactContents[artifact.id] || ''}
                              theme="vs-dark"
                              onChange={(value) => {
                                const newContent = value || '';
                                setQuestionCodeEdits(prev => ({
                                  ...prev,
                                  [questionId]: {
                                    ...(prev[questionId] || {}),
                                    [artifact.id]: newContent
                                  }
                                }));
                                setEditedContents(prev => ({ ...prev, [artifact.id]: newContent }));
                              }}
                              options={{
                                readOnly: false,
                                minimap: { enabled: true },
                                fontSize: 14,
                                lineNumbers: 'on',
                                scrollBeyondLastLine: false,
                                wordWrap: 'on',
                                automaticLayout: true,
                                folding: true,
                                glyphMargin: true,
                                renderLineHighlight: 'all',
                                renderWhitespace: 'selection'
                              }}
                            />
                          </div>
                        </div>
                      ) : (
                        // Default View Mode
                        <ArtifactContent
                          artifact={artifact}
                          content={artifactContents[artifact.id]}
                          editedContent={editedContents[artifact.id]}
                          isEditMode={editMode[artifact.id] || false}
                          onEditModeChange={(mode: boolean) => setEditMode(prev => ({ ...prev, [artifact.id]: mode }))}
                          onContentChange={(content: string) => setEditedContents(prev => ({ ...prev, [artifact.id]: content }))}
                          onSave={() => saveCodeEdit(artifact.id)}
                          onReset={() => resetCode(artifact.id)}
                          isSaving={savingEdit === artifact.id}
                          hasUnsavedChanges={editedContents[artifact.id] !== originalContents[artifact.id]}
                          apiUrl={API}
                          annotations={annotations}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Questions Section */}
          {task.rating_criteria && task.rating_criteria.length > 0 && (
            <div style={{ marginTop: '24px' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '20px',
                paddingLeft: '4px'
              }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '16px'
                }}>
                  ❓
                </div>
                <h2 style={{ 
                  margin: 0, 
                  fontSize: '20px', 
                  fontWeight: '700',
                  color: 'var(--text)'
                }}>
                  Questions
                  <span style={{ marginLeft: '10px', fontSize: '14px', fontWeight: '500', color: 'var(--muted)' }}>
                    ({task.rating_criteria.length})
                  </span>
                </h2>
              </div>

              {/* Question Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {task.rating_criteria.map((q: any, idx: number) => {
                  const questionType = q.type || 'rating';
                  const isRequired = q.is_required !== false;
                  const questionId = q.id || `q_${idx}`;
                  const isSelected = selectedQuestionIndex === idx;
                  const needsInteraction = questionType === 'code_edit' || questionType === 'annotation_h';

                  return (
                    <div
                      key={questionId}
                      onClick={() => {
                        if (needsInteraction) {
                          setSelectedQuestionIndex(isSelected ? null : idx);
                        }
                      }}
                      style={{
                        background: isSelected 
                          ? questionType === 'code_edit'
                            ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(59, 130, 246, 0.05) 100%)'
                            : 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(139, 92, 246, 0.05) 100%)'
                          : 'var(--panel-bg)',
                        borderRadius: '12px',
                        border: `2px solid ${isSelected 
                          ? questionType === 'code_edit' ? 'var(--success)' : 'var(--accent)'
                          : 'var(--border)'}`,
                        padding: '24px',
                        boxShadow: isSelected ? '0 4px 20px rgba(0,0,0,0.1)' : '0 2px 8px rgba(0,0,0,0.04)',
                        cursor: needsInteraction ? 'pointer' : 'default',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                    >
                      {/* Selected indicator for interactive questions */}
                      {needsInteraction && (
                        <div style={{
                          position: 'absolute',
                          top: 12,
                          right: 12,
                          padding: '4px 10px',
                          background: isSelected 
                            ? questionType === 'code_edit' ? 'var(--success)' : 'var(--accent)'
                            : 'var(--panel-bg)',
                          border: `1px solid ${isSelected ? 'transparent' : 'var(--border)'}`,
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 600,
                          color: isSelected ? 'white' : 'var(--muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4
                        }}>
                          {isSelected ? (
                            <>✓ Active - See Artifact Area Above</>
                          ) : (
                            <>👆 Click to {questionType === 'code_edit' ? 'Edit Code' : 'Annotate'}</>
                          )}
                        </div>
                      )}
                      
                      {/* Question Header */}
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', marginBottom: '20px' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: isSelected 
                            ? questionType === 'code_edit' 
                              ? 'linear-gradient(135deg, var(--success) 0%, #10b981 100%)' 
                              : 'linear-gradient(135deg, var(--accent) 0%, #8b5cf6 100%)'
                            : 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
                          color: 'white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: '700',
                          fontSize: '14px',
                          flexShrink: 0
                        }}>
                          {idx + 1}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ 
                            fontSize: '16px',
                            fontWeight: '600', 
                            color: 'var(--text)',
                            lineHeight: '1.5',
                            marginBottom: '4px'
                          }}>
                            {q.prompt}
                            {isRequired && (
                              <span style={{ color: 'var(--danger)', marginLeft: '6px' }}>*</span>
                            )}
                          </div>
                          <div style={{ 
                            fontSize: '12px', 
                            color: 'var(--muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            marginTop: '6px'
                          }}>
                            <span style={{
                              padding: '3px 8px',
                              background: isSelected 
                                ? questionType === 'code_edit' ? 'var(--success)' : 'var(--accent)'
                                : 'var(--primary-bg)',
                              borderRadius: '4px',
                              fontWeight: '600',
                              color: isSelected ? 'white' : 'var(--primary)',
                              fontSize: '11px'
                            }}>
                              {questionType === 'rating' ? '⭐ Rating' : 
                               questionType === 'multiple_choice' ? '☑️ Multiple Choice' :
                               questionType === 'text' ? '📝 Text' : 
                               questionType === 'annotation' ? '✏️ Annotation' : 
                               questionType === 'annotation_h' ? '🎨 Highlight & Comment' :
                               questionType === 'code_edit' ? '💻 Code Edit' : questionType}
                            </span>
                            {q.weight && q.weight > 1 && (
                              <span style={{ color: 'var(--muted)', fontSize: '11px' }}>
                                Weight: {q.weight}x
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Question Input Based on Type */}
                      {questionType === 'rating' && (
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                            <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                              {q.scale_labels?.[q.scale_min] || `Min (${q.scale_min})`}
                            </span>
                            <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--accent)' }}>
                              {questionResponses[questionId] || '-'}
                            </span>
                            <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                              {q.scale_labels?.[q.scale_max] || `Max (${q.scale_max})`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={q.scale_min || 1}
                            max={q.scale_max || 5}
                            value={questionResponses[questionId] || (q.scale_min || 1)}
                            onChange={(e) => setQuestionResponses(prev => ({ ...prev, [questionId]: parseInt(e.target.value) }))}
                            style={{ width: '100%', height: '8px', borderRadius: '4px' }}
                          />
                        </div>
                      )}

                      {questionType === 'multiple_choice' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                          {(q.options || []).map((option: string, optIdx: number) => (
                            <label
                              key={optIdx}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                padding: '12px 16px',
                                background: 'var(--bg)',
                                borderRadius: '8px',
                                border: '2px solid',
                                borderColor: questionResponses[questionId] === option ? 'var(--accent)' : 'var(--border)',
                                cursor: 'pointer',
                                transition: 'all 0.2s'
                              }}
                            >
                              <input
                                type={q.allow_multiple ? 'checkbox' : 'radio'}
                                name={questionId}
                                value={option}
                                checked={q.allow_multiple 
                                  ? (questionResponses[questionId] || []).includes(option)
                                  : questionResponses[questionId] === option
                                }
                                onChange={(e) => {
                                  if (q.allow_multiple) {
                                    const current = questionResponses[questionId] || [];
                                    const newValue = e.target.checked
                                      ? [...current, option]
                                      : current.filter((v: string) => v !== option);
                                    setQuestionResponses(prev => ({ ...prev, [questionId]: newValue }));
                                  } else {
                                    setQuestionResponses(prev => ({ ...prev, [questionId]: option }));
                                  }
                                }}
                                style={{ marginRight: '12px', cursor: 'pointer' }}
                              />
                              <span style={{ fontSize: '14px', color: 'var(--text)', fontWeight: '500' }}>
                                {option}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}

                      {questionType === 'text' && (
                        <textarea
                          value={questionResponses[questionId] || ''}
                          onChange={(e) => setQuestionResponses(prev => ({ ...prev, [questionId]: e.target.value }))}
                          placeholder={q.placeholder || 'Enter your response...'}
                          style={{
                            width: '100%',
                            minHeight: '120px',
                            padding: '14px',
                            borderRadius: '8px',
                            border: '2px solid var(--border)',
                            background: 'var(--bg)',
                            color: 'var(--text)',
                            fontSize: '14px',
                            fontFamily: 'inherit',
                            resize: 'vertical',
                            marginTop: '12px'
                          }}
                        />
                      )}

                      {questionType === 'annotation' && (
                        <div style={{
                          padding: '16px',
                          background: 'rgba(59, 130, 246, 0.05)',
                          borderRadius: '8px',
                          border: '2px dashed var(--accent)',
                          marginTop: '12px'
                        }}>
                          <div style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '8px' }}>
                            {q.annotation_hint || 'Use the annotation panel on the right to add annotations to the artifacts'}
                          </div>
                          <div style={{ fontSize: '14px', color: 'var(--text)', fontWeight: '600' }}>
                            {annotations.length > 0 
                              ? `${annotations.length} annotation${annotations.length !== 1 ? 's' : ''} added` 
                              : 'No annotations yet'}
                          </div>
                        </div>
                      )}

                      {questionType === 'annotation_h' && (
                        <div style={{
                          marginTop: '12px',
                          padding: '16px',
                          background: isSelected 
                            ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(139, 92, 246, 0.08) 100%)'
                            : 'rgba(59, 130, 246, 0.05)',
                          borderRadius: '12px',
                          border: `2px ${isSelected ? 'solid' : 'dashed'} var(--accent)`
                        }}>
                          {isSelected ? (
                            <div style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: '12px',
                              color: 'var(--accent)'
                            }}>
                              <span style={{ fontSize: '24px' }}>🎨</span>
                              <div>
                                <div style={{ fontWeight: '700', fontSize: '14px' }}>
                                  Annotation Mode Active
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: 4 }}>
                                  Use the artifact area above to highlight and add comments. Your annotations are automatically saved.
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'space-between'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <span style={{ fontSize: '20px' }}>🎨</span>
                                <div>
                                  <div style={{ fontWeight: '600', fontSize: '14px', color: 'var(--text)' }}>
                                    Highlight & Comment
                                  </div>
                                  <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                                    {(questionResponses[questionId]?.value?.length || 0) > 0 
                                      ? `${questionResponses[questionId].value.length} annotation(s) added ✓`
                                      : 'Click this card to start annotating'}
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedQuestionIndex(idx);
                                }}
                                style={{
                                  padding: '8px 16px',
                                  background: 'var(--accent)',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: 8,
                                  cursor: 'pointer',
                                  fontWeight: 600,
                                  fontSize: 13
                                }}
                              >
                                Start Annotating →
                              </button>
                            </div>
                          )}
                          
                          {/* Show annotation count */}
                          {(questionResponses[questionId]?.value?.length || 0) > 0 && (
                            <div style={{ 
                              marginTop: 12, 
                              padding: '8px 12px', 
                              background: 'var(--success-bg)',
                              borderRadius: 8,
                              fontSize: 13,
                              fontWeight: 600,
                              color: 'var(--success-text)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8
                            }}>
                              <span>✓</span>
                              <span>{questionResponses[questionId].value.length} annotation{questionResponses[questionId].value.length !== 1 ? 's' : ''} saved</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Code Edit Question - Now interactive in artifact area */}
                      {questionType === 'code_edit' && (
                        <div style={{
                          marginTop: '12px',
                          padding: '16px',
                          background: isSelected
                            ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(59, 130, 246, 0.08) 100%)'
                            : 'linear-gradient(135deg, rgba(16, 185, 129, 0.05) 0%, rgba(59, 130, 246, 0.05) 100%)',
                          borderRadius: '12px',
                          border: `2px ${isSelected ? 'solid' : 'dashed'} var(--success)`
                        }}>
                          {isSelected ? (
                            <div style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: '12px',
                              color: 'var(--success-text)'
                            }}>
                              <span style={{ fontSize: '24px' }}>💻</span>
                              <div>
                                <div style={{ fontWeight: '700', fontSize: '14px' }}>
                                  Code Editor Mode Active
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: 4 }}>
                                  Edit code directly in the artifact area above. Click "Save Changes" when done.
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'space-between'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <span style={{ fontSize: '20px' }}>💻</span>
                                <div>
                                  <div style={{ fontWeight: '600', fontSize: '14px', color: 'var(--text)' }}>
                                    Code Editing
                                  </div>
                                  <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                                    {(questionResponses[questionId]?.value?.length || 0) > 0 
                                      ? `${questionResponses[questionId].value.length} file(s) modified ✓`
                                      : 'Click this card to start editing code'}
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedQuestionIndex(idx);
                                }}
                                style={{
                                  padding: '8px 16px',
                                  background: 'var(--success)',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: 8,
                                  cursor: 'pointer',
                                  fontWeight: 600,
                                  fontSize: 13
                                }}
                              >
                                Start Editing →
                              </button>
                            </div>
                          )}
                          
                          {/* Show edited files count */}
                          <div style={{ 
                            display: 'flex', 
                            gap: '8px', 
                            flexWrap: 'wrap',
                            marginTop: '12px'
                          }}>
                            {artifacts.filter(a => isCodeFile(a.filename || a.title || '')).map(artifact => {
                              const questionEdits = questionCodeEdits[questionId] || {};
                              const hasEdit = questionEdits[artifact.id] && questionEdits[artifact.id] !== originalContents[artifact.id];
                              const currentEdits = questionResponses[questionId]?.value || [];
                              const savedEdit = currentEdits.find((e: CodeEditEntry) => e.artifact_id === artifact.id);
                              
                              return (
                                <div
                                  key={artifact.id}
                                  style={{
                                    padding: '6px 10px',
                                    background: savedEdit ? 'var(--success-bg)' : hasEdit ? 'var(--warning-bg)' : 'var(--bg)',
                                    border: `1px solid ${savedEdit ? 'var(--success)' : hasEdit ? 'var(--warning)' : 'var(--border)'}`,
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                  }}
                                >
                                  <span>{savedEdit ? '✅' : hasEdit ? '⚠️' : '📄'}</span>
                                  <span>{artifact.filename || artifact.title}</span>
                                </div>
                              );
                            })}
                          </div>

                          {(questionResponses[questionId]?.value?.length || 0) > 0 && (
                            <div style={{ 
                              marginTop: '12px', 
                              padding: '8px 12px', 
                              background: 'var(--success-bg)',
                              borderRadius: '8px',
                              fontSize: '13px',
                              fontWeight: '600',
                              color: 'var(--success-text)'
                            }}>
                              ✓ {questionResponses[questionId].value.length} file{questionResponses[questionId].value.length !== 1 ? 's' : ''} edited and saved
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Annotation Panel Toggle Button - Hidden when annotation_h questions are used */}
        {shouldShowOldAnnotationPanel && (
        <button
          onClick={() => setShowAnnotationPanel(!showAnnotationPanel)}
          style={{
            position: 'absolute',
            right: showAnnotationPanel ? '340px' : '0',
            top: '50%',
            transform: 'translateY(-50%)',
            width: '36px',
            height: '140px',
            background: 'linear-gradient(180deg, var(--primary) 0%, var(--primary-dark) 50%, var(--primary-text) 100%)',
            border: '2px solid rgba(255,255,255,0.2)',
            borderRight: 'none',
            borderRadius: '12px 0 0 12px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '-4px 0 16px rgba(59, 130, 246, 0.3), inset 0 1px 0 rgba(255,255,255,0.2)',
            zIndex: 10,
            transition: 'right 0.3s cubic-bezier(0.4, 0, 0.2, 1), background 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease',
            color: 'white',
            fontSize: '14px'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'linear-gradient(180deg, var(--primary-dark) 0%, var(--primary-text) 50%, var(--primary-text) 100%)';
            e.currentTarget.style.boxShadow = '-6px 0 24px rgba(59, 130, 246, 0.5), inset 0 1px 0 rgba(255,255,255,0.3)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'linear-gradient(180deg, var(--primary) 0%, var(--primary-dark) 50%, var(--primary-text) 100%)';
            e.currentTarget.style.boxShadow = '-4px 0 16px rgba(59, 130, 246, 0.3), inset 0 1px 0 rgba(255,255,255,0.2)';
          }}
          title={showAnnotationPanel ? 'Hide Annotations Panel' : 'Open Annotations Panel'}
        >
          <span style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            writingMode: 'vertical-rl',
            textOrientation: 'mixed',
            transform: 'rotate(180deg)'
          }}>
            <span style={{ 
              fontSize: '16px',
              filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.3))'
            }}>📝</span>
            <span style={{ 
              fontSize: '11px', 
              fontWeight: 700,
              letterSpacing: '0.5px',
              textShadow: '0 1px 2px rgba(0,0,0,0.3)'
            }}>
              {showAnnotationPanel ? 'HIDE' : 'ANNOTATIONS'}
            </span>
            <span style={{ 
              fontSize: '14px',
              transform: showAnnotationPanel ? 'rotate(90deg)' : 'rotate(-90deg)',
              transition: 'transform 0.3s ease',
              marginTop: '2px'
            }}>
              ‹
            </span>
          </span>
        </button>
        )}

        {/* Annotation Panel - Hidden when annotation_h questions are used */}
        {shouldShowOldAnnotationPanel && (
        <div style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: '340px',
          borderLeft: '2px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg)',
          transform: showAnnotationPanel ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          boxShadow: showAnnotationPanel ? '-4px 0 20px rgba(0,0,0,0.1)' : 'none',
          zIndex: 5
        }}>
          <div style={{
            padding: '16px',
            borderBottom: '1px solid var(--border)',
            background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.05) 0%, rgba(37, 99, 235, 0.08) 100%)'
          }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: 16, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                width: '28px',
                height: '28px',
                background: 'linear-gradient(135deg, var(--accent) 0%, var(--primary-dark) 100%)',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px'
              }}>📝</span>
              Annotations 
              {annotations.length > 0 && (
                <span style={{
                  background: 'var(--accent)',
                  color: 'white',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: 600
                }}>{annotations.length}</span>
              )}
            </h3>

            {/* Selected Artifact Info */}
            {/* Selected Artifact Info */}
            {selectedArtifactId && (
              <div style={{
                padding: '8px 12px',
                background: 'rgba(59, 130, 246, 0.1)',
                borderRadius: 6,
                marginBottom: 12,
                fontSize: 13
              }}>
                <strong>Selected:</strong> {artifacts.find(a => a.id === selectedArtifactId)?.title}
              </div>
            )}

            {/* Line Number Input (optional) */}
            <div style={{ marginBottom: 8 }}>
              <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                Line Number (optional - for code files)
              </label>
              <input
                type="number"
                min="1"
                value={annotationLineNumber}
                onChange={(e) => setAnnotationLineNumber(e.target.value)}
                placeholder="e.g., 15"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--panel-bg)',
                  color: 'var(--text)',
                  fontSize: 14
                }}
              />
            </div>

            {/* Add Annotation */}
            <textarea
              value={newAnnotation}
              onChange={(e) => setNewAnnotation(e.target.value)}
              placeholder="Add your annotation here... (e.g., 'This function has a bug on line 15')"
              style={{
                width: '100%',
                minHeight: 100,
                padding: 12,
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--panel-bg)',
                color: 'var(--text)',
                fontSize: 14,
                fontFamily: 'inherit',
                resize: 'vertical',
                marginBottom: 8
              }}
            />
            <button
              onClick={addAnnotation}
              disabled={!selectedArtifactId || !newAnnotation.trim()}
              style={{
                width: '100%',
                padding: '8px 16px',
                background: (!selectedArtifactId || !newAnnotation.trim()) ? 'var(--muted)' : 'var(--accent)',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                cursor: (!selectedArtifactId || !newAnnotation.trim()) ? 'not-allowed' : 'pointer',
                fontWeight: 600
              }}
            >
              ➕ Add Annotation {annotationLineNumber && `(Line ${annotationLineNumber})`}
            </button>
          </div>

          {/* Annotations List */}
          <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>
            {annotations.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {annotations.map((ann) => {
                  const artifact = artifacts.find(a => a.id === ann.artifact_id);
                  return (
                    <div
                      key={ann.id}
                      style={{
                        padding: 12,
                        background: 'var(--panel-bg)',
                        borderRadius: 6,
                        borderLeft: '3px solid var(--accent)',
                        fontSize: 13
                      }}
                    >
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>📎 {artifact?.title || 'Unknown Artifact'}</span>
                        {ann.line_number && (
                          <span style={{
                            padding: '2px 6px',
                            background: 'var(--accent)',
                            color: 'white',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 600
                          }}>
                            Line {ann.line_number}
                          </span>
                        )}
                      </div>
                      <div style={{ marginTop: 6 }}>{ann.annotation_text}</div>
                      {ann.highlighted_text && (
                        <div style={{
                          marginTop: 8,
                          padding: 8,
                          background: 'rgba(59, 130, 246, 0.1)',
                          borderRadius: 4,
                          fontFamily: 'Monaco, Menlo, monospace',
                          fontSize: 11,
                          color: 'var(--text)'
                        }}>
                          "{ann.highlighted_text}"
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ color: 'var(--muted)', fontSize: 14, textAlign: 'center', marginTop: 20 }}>
                No annotations yet. Select an artifact and add your first annotation!
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Footer with Complete Button */}
      <div style={{
        padding: '16px 20px',
        borderTop: '2px solid var(--border)',
        background: 'var(--bg)',
        display: 'flex',
        justifyContent: 'flex-end',
        gap: 12
      }}>
          <button
          onClick={async () => {
            const saved = await saveProgress();
            if (saved) {
              alert('Progress saved successfully!');
            } else {
              alert('Failed to save progress');
            }
          }}
          disabled={Object.keys(questionResponses).length === 0}
          style={{
            padding: '12px 24px',
            background: 'var(--panel-bg)',
            color: Object.keys(questionResponses).length === 0 ? 'var(--text-muted)' : 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            cursor: Object.keys(questionResponses).length === 0 ? 'not-allowed' : 'pointer',
            fontWeight: 600,
            opacity: Object.keys(questionResponses).length === 0 ? 0.5 : 1
          }}
        >
          💾 Save Progress
        </button>
        <button
          onClick={async () => {
            // Save progress before closing
            if (Object.keys(questionResponses).length > 0) {
              await saveProgress();
            }
            onClose();
          }}
          style={{
            padding: '12px 24px',
            background: 'var(--panel-bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          Save & Close
        </button>
        <button
          onClick={handleCompleteEvaluation}
          style={{
            padding: '12px 24px',
            background: 'var(--primary)',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: 16
          }}
        >
          ✓ Complete Evaluation
        </button>
      </div>
    </div>
  );
};

// Artifact Content Component with Code Editor Support
const ArtifactContent: React.FC<{
  artifact: Artifact;
  content?: string;
  editedContent?: string;
  isEditMode?: boolean;
  onEditModeChange?: (mode: boolean) => void;
  onContentChange?: (content: string) => void;
  onSave?: () => void;
  onReset?: () => void;
  isSaving?: boolean;
  hasUnsavedChanges?: boolean;
  apiUrl: string;
  annotations?: Annotation[];
  onAddAnnotation?: (text: string, lineNumber?: number, highlightedText?: string) => void;
}> = ({ 
  artifact, 
  content, 
  editedContent,
  isEditMode = false,
  onEditModeChange,
  onContentChange,
  onSave,
  onReset,
  isSaving = false,
  hasUnsavedChanges = false,
  apiUrl, 
  annotations = [], 
  onAddAnnotation 
}) => {
  const filename = artifact.filename || artifact.title || '';
  const fileExt = filename.split('.').pop()?.toLowerCase() || '';
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt);
  const isPDF = fileExt === 'pdf';
  const isCode = isCodeFile(filename);
  const language = getLanguageFromFilename(filename);
  
  // Get annotations for this artifact
  const artifactAnnotations = annotations.filter(a => a.artifact_id === artifact.id);
  
  // Get highlighted line numbers from annotations
  const highlightedLines = artifactAnnotations
    .filter(a => a.line_number)
    .map(a => a.line_number as number);

  if (isImage) {
    return (
      <div style={{ textAlign: 'center' }}>
        <img
          src={`${apiUrl}/api/artifacts/${artifact.id}/preview`}
          alt={artifact.title || 'Artifact'}
          style={{
            maxWidth: '100%',
            height: 'auto',
            borderRadius: '4px'
          }}
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            target.style.display = 'none';
            const parent = target.parentElement;
            if (parent) {
              parent.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--muted);">❌ Failed to load image</div>';
            }
          }}
        />
      </div>
    );
  }

  // If server returned a blob URL (likely a PDF), render using PdfAnnotationViewer.
  if (content && typeof content === 'string' && content.startsWith('blob:')) {
    return (
      <div style={{ width: '100%', minHeight: 400 }}>
        <PdfAnnotationViewer artifactId={artifact.id} fileUrl={content} initialPage={1} />
      </div>
    );
  }

  if (content === 'UNSUPPORTED_FILE_TYPE') {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)', fontSize: '14px' }}>
        📄 Preview not available for this file type
      </div>
    );
  }

  if (content === 'ERROR_LOADING_CONTENT') {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: 'var(--danger)', fontSize: '14px' }}>
        ❌ Error loading content. Please try refreshing the page.
        <br /><br />
        <button 
          onClick={() => window.location.reload()}
          style={{
            padding: '8px 16px',
            background: 'var(--accent)',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer'
          }}
        >
          🔄 Refresh
        </button>
      </div>
    );
  }

  // Code file with Monaco Editor
  if (content && isCode) {
    const displayContent = isEditMode ? (editedContent || content) : content;
    
    return (
      <div style={{ height: '100%', minHeight: '500px', display: 'flex', flexDirection: 'column' }}>
        {/* Edit Controls for Code */}
        <div style={{
          padding: '8px 12px',
          background: isEditMode ? 'rgba(59, 130, 246, 0.1)' : 'var(--panel-bg)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!isEditMode ? (
              <button
                onClick={(e) => { e.stopPropagation(); onEditModeChange?.(true); }}
                style={{
                  padding: '6px 12px',
                  background: 'var(--accent)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                ✏️ Edit Code
              </button>
            ) : (
              <>
                <button
                  onClick={(e) => { e.stopPropagation(); onSave?.(); }}
                  disabled={isSaving || !hasUnsavedChanges}
                  style={{
                    padding: '6px 12px',
                    background: isSaving || !hasUnsavedChanges ? 'var(--muted)' : 'var(--primary)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 4,
                    cursor: isSaving || !hasUnsavedChanges ? 'not-allowed' : 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  {isSaving ? '💾 Saving...' : '💾 Save Changes'}
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); onReset?.(); }}
                  style={{
                    padding: '6px 12px',
                    background: 'var(--danger)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  ↩️ Reset
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); onEditModeChange?.(false); }}
                  style={{
                    padding: '6px 12px',
                    background: 'var(--panel-bg)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 12
                  }}
                >
                  ✕ Cancel
                </button>
              </>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>
            {isEditMode ? (
              <span style={{ color: hasUnsavedChanges ? 'var(--warning)' : 'var(--primary)' }}>
                {hasUnsavedChanges ? '⚠️ Unsaved changes' : '✓ No changes'}
              </span>
            ) : (
              <span>Click "Edit Code" to make changes</span>
            )}
          </div>
        </div>

        {/* Annotation indicators */}
        {artifactAnnotations.length > 0 && (
          <div style={{
            padding: '8px 12px',
            background: 'rgba(59, 130, 246, 0.1)',
            borderBottom: '1px solid var(--border)',
            fontSize: 12,
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap'
          }}>
            <span style={{ fontWeight: 600 }}>📝 {artifactAnnotations.length} Annotations:</span>
            {artifactAnnotations.map((ann, i) => (
              <span 
                key={ann.id || i}
                style={{
                  padding: '2px 8px',
                  background: 'var(--accent)',
                  color: 'white',
                  borderRadius: 4,
                  fontSize: 11
                }}
                title={ann.annotation_text}
              >
                {ann.line_number ? `Line ${ann.line_number}` : `#${i + 1}`}
              </span>
            ))}
          </div>
        )}
        
        <div style={{ flex: 1, minHeight: '450px' }}>
          <MonacoEditor
            height="100%"
            language={language}
            value={displayContent}
            theme="vs-dark"
            onChange={(value) => {
              if (isEditMode && onContentChange) {
                onContentChange(value || '');
              }
            }}
            options={{
              readOnly: !isEditMode,
              minimap: { enabled: true },
              fontSize: 14,
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              wordWrap: 'on',
              automaticLayout: true,
              folding: true,
              glyphMargin: true,
              renderLineHighlight: 'all',
              renderWhitespace: 'selection',
              // Highlight lines with annotations
              lineDecorationsWidth: highlightedLines.length > 0 ? 10 : 0,
            }}
            onMount={(editor, monaco) => {
              // Add decorations for annotated lines
              if (highlightedLines.length > 0) {
                const decorations = highlightedLines.map(lineNum => ({
                  range: new monaco.Range(lineNum, 1, lineNum, 1),
                  options: {
                    isWholeLine: true,
                    className: 'annotated-line-highlight',
                    glyphMarginClassName: 'annotation-glyph',
                    glyphMarginHoverMessage: { value: '📝 Has annotation' },
                    linesDecorationsClassName: 'annotation-line-decoration',
                    overviewRuler: {
                      color: 'var(--primary)',
                      position: monaco.editor.OverviewRulerLane.Right
                    }
                  }
                }));
                editor.deltaDecorations([], decorations);
              }
              
              // Add custom CSS for annotations
              const styleId = 'monaco-annotation-styles';
              if (!document.getElementById(styleId)) {
                const style = document.createElement('style');
                style.id = styleId;
                style.textContent = `
                  .annotated-line-highlight {
                    background: rgba(59, 130, 246, 0.15) !important;
                    border-left: 3px solid var(--primary) !important;
                  }
                  .annotation-glyph {
                    background: var(--primary);
                    border-radius: 50%;
                    margin-left: 3px;
                  }
                  .annotation-line-decoration {
                    background: var(--primary);
                    width: 3px !important;
                  }
                `;
                document.head.appendChild(style);
              }
            }}
          />
        </div>
      </div>
    );
  }

  // Plain text content (non-code files)
  if (content && content !== 'IMAGE_FILE') {
    return (
      <div style={{ position: 'relative' }}>
        {/* Annotation indicators for text */}
        {artifactAnnotations.length > 0 && (
          <div style={{
            padding: '8px 12px',
            background: 'rgba(59, 130, 246, 0.1)',
            borderBottom: '1px solid var(--border)',
            marginBottom: 12,
            fontSize: 12,
            borderRadius: '4px 4px 0 0'
          }}>
            <span style={{ fontWeight: 600 }}>📝 {artifactAnnotations.length} Annotations on this artifact</span>
          </div>
        )}
        <pre style={{
          margin: 0,
          fontSize: '13px',
          fontFamily: 'Monaco, Menlo, "Courier New", monospace',
          background: 'var(--code-bg)',
          color: 'var(--code-text)',
          padding: '16px',
          borderRadius: '4px',
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
          lineHeight: '1.6',
          maxHeight: '500px'
        }}>
          {content}
        </pre>
      </div>
    );
  }

  return (
    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)', fontSize: '14px' }}>
      <div style={{ marginBottom: 12 }}>⏳ Loading content...</div>
      <div style={{ 
        width: 40, 
        height: 40, 
        border: '3px solid var(--border)',
        borderTopColor: 'var(--accent)',
        borderRadius: '50%',
        margin: '0 auto',
        animation: 'spin 1s linear infinite'
      }} />
    </div>
  );
};

export default ParticipantEvaluationView;
