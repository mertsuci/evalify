SET search_path TO evalify_schema, public;

-- Table to store participant responses to Template Lab questions
-- These are the questions defined in evaluation_tasks.rating_criteria
CREATE TABLE IF NOT EXISTS evaluation_task_responses (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    question_id VARCHAR(100) NOT NULL, -- matches the 'id' field in rating_criteria JSONB
    question_type VARCHAR(50) NOT NULL, -- rating, multiple_choice, text, annotation
    response_value JSONB NOT NULL, -- stores the answer (number for rating, array for multiple_choice, string for text, etc.)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(evaluation_id, question_id) -- One response per question per evaluation
);

-- Indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_evaluation_task_responses_evaluation ON evaluation_task_responses(evaluation_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_task_responses_question ON evaluation_task_responses(question_id);

-- Comments
COMMENT ON TABLE evaluation_task_responses IS 'Stores participant responses to Template Lab questions defined in evaluation tasks';
COMMENT ON COLUMN evaluation_task_responses.question_id IS 'The ID of the question from rating_criteria JSONB array';
COMMENT ON COLUMN evaluation_task_responses.response_value IS 'The answer value: number for rating, array for multiple_choice, string for text/annotation';
