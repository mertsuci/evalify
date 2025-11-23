SET search_path TO evalify_schema, public;

-- Add grading-related columns to question_responses table
-- This migration adds support for AI-based grading and researcher approval workflow

ALTER TABLE question_responses
  ADD COLUMN IF NOT EXISTS grading_status VARCHAR(50) DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS ai_feedback TEXT,
  ADD COLUMN IF NOT EXISTS ai_score DECIMAL(5,2),
  ADD COLUMN IF NOT EXISTS ai_confidence DECIMAL(5,2),
  ADD COLUMN IF NOT EXISTS researcher_feedback TEXT,
  ADD COLUMN IF NOT EXISTS researcher_score DECIMAL(5,2),
  ADD COLUMN IF NOT EXISTS graded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS graded_at TIMESTAMP;

-- Create index for faster grading status queries
CREATE INDEX IF NOT EXISTS idx_question_responses_grading_status ON question_responses(grading_status);
CREATE INDEX IF NOT EXISTS idx_question_responses_graded_by ON question_responses(graded_by);

-- Add comment to document the grading status workflow
COMMENT ON COLUMN question_responses.grading_status IS 'Status of grading: pending, ai_graded, researcher_approved, researcher_rejected';
COMMENT ON COLUMN question_responses.ai_feedback IS 'Feedback provided by AI grading system';
COMMENT ON COLUMN question_responses.ai_score IS 'Score assigned by AI (0 to max_points)';
COMMENT ON COLUMN question_responses.ai_confidence IS 'Confidence level of AI grading (0-100)';
