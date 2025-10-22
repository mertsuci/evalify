-- =====================================================
-- EVALUATIONS AND RESULTS TABLES
-- Participant evaluations, ratings, annotations, and comments
-- =====================================================

SET search_path TO evalify_schema, public;

-- Evaluation status enum
CREATE TYPE evaluation_status AS ENUM ('not_started', 'in_progress', 'completed', 'submitted');

-- Participant evaluations
CREATE TABLE evaluations (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    participant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    status evaluation_status DEFAULT 'not_started',
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    submitted_at TIMESTAMP,
    time_spent_seconds INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(task_id, participant_id)
);

-- Artifact ratings
CREATE TABLE artifact_ratings (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    criterion_id INTEGER REFERENCES rating_criteria(id) ON DELETE CASCADE,
    rating_value DECIMAL(5,2),
    rating_text TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Annotations on artifacts
CREATE TABLE annotations (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    annotation_text TEXT NOT NULL,
    highlighted_text TEXT,
    start_position INTEGER,
    end_position INTEGER,
    line_number INTEGER,
    annotation_type VARCHAR(50), -- 'comment', 'highlight', 'issue', 'suggestion'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Overall evaluation comments
CREATE TABLE evaluation_comments (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    comment_text TEXT NOT NULL,
    comment_type VARCHAR(50), -- 'general', 'comparison', 'suggestion'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Triggers
CREATE TRIGGER update_evaluations_updated_at BEFORE UPDATE ON evaluations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_artifact_ratings_updated_at BEFORE UPDATE ON artifact_ratings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_annotations_updated_at BEFORE UPDATE ON annotations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE evaluations IS 'Participant evaluation sessions and their status';
COMMENT ON TABLE artifact_ratings IS 'Ratings given by participants for artifacts';
COMMENT ON TABLE annotations IS 'Inline comments and highlights made by participants on artifacts';
COMMENT ON TABLE evaluation_comments IS 'Overall comments for evaluations';
COMMENT ON COLUMN evaluations.time_spent_seconds IS 'Total time spent on evaluation in seconds';

\echo 'Evaluations and results tables created'
