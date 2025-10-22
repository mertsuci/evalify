-- =====================================================
-- ARTIFACT MANAGEMENT TABLES
-- Software artifacts, tags, and metrics
-- =====================================================

SET search_path TO evalify_schema, public;

-- Artifact types enum
CREATE TYPE artifact_type AS ENUM (
    'source_code',
    'test_case',
    'uml_diagram',
    'requirements_doc',
    'bug_report',
    'documentation',
    'design_diagram',
    'user_story',
    'other'
);

-- Artifact generation method enum
CREATE TYPE generation_method AS ENUM ('human', 'ai_generated', 'hybrid', 'external_tool');

-- Main artifacts table
CREATE TABLE artifacts (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    type artifact_type NOT NULL,

    -- Support both storage methods
    file_data BYTEA,              -- For small files
    file_path VARCHAR(500),        -- For large files (external)
    storage_type VARCHAR(20) CHECK (storage_type IN ('database', 'filesystem', 's3')),

    file_size BIGINT,
    file_hash VARCHAR(64),
    mime_type VARCHAR(100),
    programming_language VARCHAR(50),
    generation_method generation_method DEFAULT 'human',
    author VARCHAR(255),
    uploaded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    is_public BOOLEAN DEFAULT false,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Ensure one storage method is used
    CONSTRAINT check_storage CHECK (
        (file_data IS NOT NULL AND file_path IS NULL) OR
        (file_data IS NULL AND file_path IS NOT NULL)
    )
);

-- Artifact tags for categorization
CREATE TABLE artifact_tags (
    id SERIAL PRIMARY KEY,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    tag_name VARCHAR(50) NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(artifact_id, tag_name)
);

-- External tool metrics for artifacts
CREATE TABLE artifact_metrics (
    id SERIAL PRIMARY KEY,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    metric_type VARCHAR(100) NOT NULL, -- e.g., 'cognitive_complexity', 'code_coverage'
    metric_value JSONB NOT NULL,
    tool_name VARCHAR(100),
    tool_version VARCHAR(50),
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

-- Triggers
CREATE TRIGGER update_artifacts_updated_at BEFORE UPDATE ON artifacts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE artifacts IS 'Software artifacts for evaluation including code, diagrams, and documents';
COMMENT ON TABLE artifact_tags IS 'Tagging system for artifact categorization';
COMMENT ON TABLE artifact_metrics IS 'External tool metrics (complexity, coverage, etc.) for artifacts';
COMMENT ON COLUMN artifacts.file_data IS 'Binary file data for small files stored in database';
COMMENT ON COLUMN artifacts.file_path IS 'File system or S3 path for large files';

\echo 'Artifact management tables created'
