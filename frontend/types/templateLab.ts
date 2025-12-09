/**
 * Template Lab Types
 * Defines the richer question schema for the Template Lab feature
 */

// Question types supported in Template Lab
export type QuestionType = 'rating' | 'multiple_choice' | 'annotation' | 'text';

// Base question interface with common fields
export interface BaseQuestion {
  id: string;
  prompt: string;
  type: QuestionType;
  is_required: boolean;
  weight: number;
  display_order: number;
}

// Rating question (Likert scale, numeric scale)
export interface RatingQuestion extends BaseQuestion {
  type: 'rating';
  scale_min: number;
  scale_max: number;
  scale_labels?: { [key: number]: string }; // e.g., { 1: 'Poor', 5: 'Excellent' }
}

// Multiple choice question
export interface MultipleChoiceQuestion extends BaseQuestion {
  type: 'multiple_choice';
  options: string[];
  allow_multiple: boolean;
}

// Annotation question (for code/document markup)
export interface AnnotationQuestion extends BaseQuestion {
  type: 'annotation';
  annotation_hint?: string;
}

// Free text question
export interface TextQuestion extends BaseQuestion {
  type: 'text';
  placeholder?: string;
  min_length?: number;
  max_length?: number;
}

// Union type for all question types
export type TemplateQuestion = RatingQuestion | MultipleChoiceQuestion | AnnotationQuestion | TextQuestion;

// Task type enumeration (including new four_way)
export type TaskType = 
  | 'single_artifact' 
  | 'side_by_side' 
  | 'three_way' 
  | 'four_way' 
  | 'sequential' 
  | 'comparative';

// Evaluation method enumeration
export type EvaluationMethod = 
  | 'rating' 
  | 'ranking' 
  | 'multiple_choice' 
  | 'annotation' 
  | 'questionnaire' 
  | 'mixed';

// Task type configuration
export interface TaskTypeConfig {
  value: TaskType;
  label: string;
  icon: string;
  description: string;
  artifactCount: { min: number; max: number };
  color: string;
  csvColumns: string[];
  placeholderHint: string;
}

// Template Lab template (richer than TaskTemplate)
export interface LabTemplate {
  id?: number;
  name: string;
  description: string;
  task_type: TaskType;
  evaluation_method: EvaluationMethod;
  instructions_template: string;
  time_limit_minutes?: number;
  is_required: boolean;
  randomize_artifacts: boolean;
  allow_skip: boolean;
  questions: TemplateQuestion[];
  is_public: boolean;
  usage_count?: number;
  created_by?: number;
  creator_name?: string;
  created_at?: string;
  updated_at?: string;
}

// Helper to derive evaluation method from questions
export function deriveEvaluationMethod(questions: TemplateQuestion[]): EvaluationMethod {
  if (questions.length === 0) return 'mixed';
  
  const types = new Set(questions.map(q => q.type));
  
  if (types.size === 1) {
    const singleType = questions[0].type;
    switch (singleType) {
      case 'rating': return 'rating';
      case 'multiple_choice': return 'multiple_choice';
      case 'annotation': return 'annotation';
      case 'text': return 'questionnaire';
      default: return 'mixed';
    }
  }
  
  return 'mixed';
}

// Helper to generate a unique question ID
export function generateQuestionId(): string {
  return `q_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// Convert LabTemplate questions to rating_criteria format for API compatibility
export function questionsToRatingCriteria(questions: TemplateQuestion[]): any[] {
  return questions.map((q, index) => ({
    id: q.id,
    prompt: q.prompt,
    type: q.type,
    is_required: q.is_required,
    weight: q.weight,
    display_order: index,
    // Type-specific fields
    ...(q.type === 'rating' && {
      scale_min: (q as RatingQuestion).scale_min,
      scale_max: (q as RatingQuestion).scale_max,
      scale_labels: (q as RatingQuestion).scale_labels,
    }),
    ...(q.type === 'multiple_choice' && {
      options: (q as MultipleChoiceQuestion).options,
      allow_multiple: (q as MultipleChoiceQuestion).allow_multiple,
    }),
    ...(q.type === 'annotation' && {
      annotation_hint: (q as AnnotationQuestion).annotation_hint,
    }),
    ...(q.type === 'text' && {
      placeholder: (q as TextQuestion).placeholder,
      min_length: (q as TextQuestion).min_length,
      max_length: (q as TextQuestion).max_length,
    }),
  }));
}

// Convert rating_criteria from API to TemplateQuestion format
export function ratingCriteriaToQuestions(criteria: any[]): TemplateQuestion[] {
  if (!criteria || !Array.isArray(criteria)) return [];
  
  return criteria.map((c, index) => {
    const base: BaseQuestion = {
      id: c.id || generateQuestionId(),
      prompt: c.prompt || c.criterion_name || '',
      type: c.type || 'rating',
      is_required: c.is_required ?? true,
      weight: c.weight ?? 1,
      display_order: c.display_order ?? index,
    };

    switch (c.type) {
      case 'multiple_choice':
        return {
          ...base,
          type: 'multiple_choice' as const,
          options: c.options || [],
          allow_multiple: c.allow_multiple ?? false,
        };
      case 'annotation':
        return {
          ...base,
          type: 'annotation' as const,
          annotation_hint: c.annotation_hint || '',
        };
      case 'text':
        return {
          ...base,
          type: 'text' as const,
          placeholder: c.placeholder || '',
          min_length: c.min_length,
          max_length: c.max_length,
        };
      case 'rating':
      default:
        return {
          ...base,
          type: 'rating' as const,
          scale_min: c.scale_min ?? 1,
          scale_max: c.scale_max ?? 5,
          scale_labels: c.scale_labels,
        };
    }
  });
}

// Task type configurations
export const TASK_TYPE_CONFIGS: TaskTypeConfig[] = [
  {
    value: 'single_artifact',
    label: 'Single Evaluation',
    icon: '📄',
    description: 'Evaluate one artifact independently',
    artifactCount: { min: 1, max: 1 },
    color: '#10b981',
    csvColumns: ['artifact1'],
    placeholderHint: '{artifact1}',
  },
  {
    value: 'side_by_side',
    label: 'Two-Way Comparison',
    icon: '🔀',
    description: 'Compare 2 artifacts side-by-side',
    artifactCount: { min: 2, max: 2 },
    color: '#3b82f6',
    csvColumns: ['artifact1', 'artifact2'],
    placeholderHint: '{artifact1}, {artifact2}',
  },
  {
    value: 'three_way',
    label: 'Three-Way Comparison',
    icon: '🔱',
    description: 'Compare 3 artifacts simultaneously',
    artifactCount: { min: 3, max: 3 },
    color: '#6366f1',
    csvColumns: ['artifact1', 'artifact2', 'artifact3'],
    placeholderHint: '{artifact1}, {artifact2}, {artifact3}',
  },
  {
    value: 'four_way',
    label: 'Four-Way Comparison',
    icon: '🔲',
    description: 'Compare 4 artifacts simultaneously',
    artifactCount: { min: 4, max: 4 },
    color: '#8b5cf6',
    csvColumns: ['artifact1', 'artifact2', 'artifact3', 'artifact4'],
    placeholderHint: '{artifact1}, {artifact2}, {artifact3}, {artifact4}',
  },
  {
    value: 'sequential',
    label: 'Sequential Review',
    icon: '➡️',
    description: 'Review artifacts one after another',
    artifactCount: { min: 1, max: 4 },
    color: '#f59e0b',
    csvColumns: ['artifact1'],
    placeholderHint: '{artifact1} (and optionally more)',
  },
  {
    value: 'comparative',
    label: 'Comparative Analysis',
    icon: '📊',
    description: 'Deep comparison of multiple artifacts',
    artifactCount: { min: 2, max: 4 },
    color: '#ec4899',
    csvColumns: ['artifact1', 'artifact2'],
    placeholderHint: '{artifact1}, {artifact2} (and optionally more)',
  },
];

// Get task type config by value
export function getTaskTypeConfig(taskType: TaskType): TaskTypeConfig | undefined {
  return TASK_TYPE_CONFIGS.find(c => c.value === taskType);
}
