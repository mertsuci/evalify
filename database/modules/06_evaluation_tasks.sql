-- =====================================================
-- EVALUATION TASKS TABLES
-- Task configuration, task-artifact association, and rating criteria
-- =====================================================

SET search_path TO evalify_schema, public;

-- Evaluation task types enum
CREATE TYPE task_type AS ENUM ('side_by_side', 'three_way', 'single_artifact', 'sequential', 'comparative');

-- Evaluation method enum
CREATE TYPE evaluation_method AS ENUM ('rating', 'ranking', 'annotation', 'questionnaire', 'mixed');

-- Evaluation tasks configuration
CREATE TABLE evaluation_tasks (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    task_type task_type NOT NULL,
    evaluation_method evaluation_method NOT NULL,
    display_order INTEGER,
    time_limit_minutes INTEGER,
    instructions TEXT,
    rating_criteria JSONB, -- Structured criteria configuration
    is_required BOOLEAN DEFAULT true,
    randomize_artifacts BOOLEAN DEFAULT false,
    allow_skip BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Task artifacts association
CREATE TABLE task_artifacts (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    display_position INTEGER, -- Position in comparison (1, 2, 3, etc.)
    group_id INTEGER, -- For grouping artifacts in comparisons
    is_control BOOLEAN DEFAULT false,
    metadata JSONB,
    UNIQUE(task_id, artifact_id, group_id)
);

-- Rating criteria definitions
CREATE TABLE rating_criteria (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    criterion_name VARCHAR(100) NOT NULL,
    description TEXT,
    scale_type VARCHAR(50), -- 'numeric', 'likert', 'binary'
    scale_min INTEGER,
    scale_max INTEGER,
    scale_labels JSONB,
    weight DECIMAL(5,2) DEFAULT 1.0,
    is_required BOOLEAN DEFAULT true,
    display_order INTEGER
);

-- Triggers
CREATE TRIGGER update_evaluation_tasks_updated_at BEFORE UPDATE ON evaluation_tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE evaluation_tasks IS 'Evaluation task configurations (side-by-side, 3-way, etc.)';
COMMENT ON TABLE task_artifacts IS 'Artifacts assigned to evaluation tasks';
COMMENT ON TABLE rating_criteria IS 'Rating criteria definitions for evaluation tasks';
COMMENT ON COLUMN evaluation_tasks.rating_criteria IS 'JSONB configuration for rating criteria';

\echo 'Evaluation tasks tables created'
