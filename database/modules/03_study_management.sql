-- =====================================================
-- STUDY MANAGEMENT TABLES
-- Research studies and study-artifact associations
-- =====================================================

SET search_path TO evalify_schema, public;

-- Study status enum
CREATE TYPE study_status AS ENUM ('draft', 'active', 'paused', 'completed', 'archived');

-- Main studies table
CREATE TABLE studies (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    objectives TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status study_status DEFAULT 'draft',
    start_date DATE,
    end_date DATE,
    max_participants INTEGER,
    min_participants INTEGER,
    blind_evaluation BOOLEAN DEFAULT false,
    anonymization_settings JSONB,
    instructions TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Study artifacts association
CREATE TABLE study_artifacts (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    display_order INTEGER,
    is_baseline BOOLEAN DEFAULT false, -- Mark baseline artifacts for comparison
    anonymized_name VARCHAR(100), -- Used in blind evaluation mode
    metadata JSONB,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(study_id, artifact_id)
);

-- Triggers
CREATE TRIGGER update_studies_updated_at BEFORE UPDATE ON studies
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE studies IS 'Research studies configuration and metadata';
COMMENT ON TABLE study_artifacts IS 'Association between studies and artifacts being evaluated';
COMMENT ON COLUMN studies.blind_evaluation IS 'Whether artifact authorship is hidden from evaluators';

\echo 'Study management tables created'
