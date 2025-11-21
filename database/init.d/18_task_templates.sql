-- ============================================================================
-- Task Templates System
-- ============================================================================
-- Purpose: Store reusable task templates WITHOUT artifacts for bulk task creation
-- Created: 2025-11-18
-- Part of: Bulk Task Creation Feature (Study Configuration)
-- ============================================================================

SET search_path TO evalify_schema, public;

-- ============================================================================
-- Table: task_templates
-- Purpose: Store reusable task configurations without artifacts
-- Usage: Templates are used with ZIP+CSV uploads to create multiple tasks
-- ============================================================================
CREATE TABLE IF NOT EXISTS task_templates (
    id SERIAL PRIMARY KEY,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,

    -- Task Configuration (matches evaluation_tasks table)
    task_type task_type NOT NULL,
    evaluation_method evaluation_method NOT NULL,

    -- Instructions Template (can use placeholders like {artifact1}, {artifact2})
    instructions_template TEXT NOT NULL,

    -- Task Settings
    time_limit_minutes INTEGER,
    is_required BOOLEAN DEFAULT true,
    randomize_artifacts BOOLEAN DEFAULT false,
    allow_skip BOOLEAN DEFAULT false,

    -- Rating Criteria (JSONB array of criteria objects)
    rating_criteria JSONB DEFAULT '[]'::jsonb,

    -- Metadata
    is_public BOOLEAN DEFAULT false,
    usage_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_task_templates_created_by ON task_templates(created_by);
CREATE INDEX IF NOT EXISTS idx_task_templates_task_type ON task_templates(task_type);
CREATE INDEX IF NOT EXISTS idx_task_templates_is_public ON task_templates(is_public);
CREATE INDEX IF NOT EXISTS idx_task_templates_created_at ON task_templates(created_at DESC);

-- ============================================================================
-- Table: bulk_task_creations
-- Purpose: Track bulk task creation operations for audit and debugging
-- ============================================================================
CREATE TABLE IF NOT EXISTS bulk_task_creations (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    template_id INTEGER REFERENCES task_templates(id) ON DELETE SET NULL,
    collection_id INTEGER REFERENCES artifact_collections(id) ON DELETE SET NULL,

    -- Upload Files
    zip_filename VARCHAR(255) NOT NULL,
    csv_filename VARCHAR(255) NOT NULL,

    -- Processing Stats
    total_csv_rows INTEGER NOT NULL DEFAULT 0,
    total_artifacts_uploaded INTEGER DEFAULT 0,
    successful_tasks INTEGER DEFAULT 0,
    failed_tasks INTEGER DEFAULT 0,

    -- Status and Errors
    status VARCHAR(50) DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed', 'cancelled')),
    error_log JSONB DEFAULT '[]'::jsonb,

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,

    CONSTRAINT check_task_counts CHECK (successful_tasks + failed_tasks <= total_csv_rows)
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_bulk_task_creations_study_id ON bulk_task_creations(study_id);
CREATE INDEX IF NOT EXISTS idx_bulk_task_creations_user_id ON bulk_task_creations(user_id);
CREATE INDEX IF NOT EXISTS idx_bulk_task_creations_template_id ON bulk_task_creations(template_id);
CREATE INDEX IF NOT EXISTS idx_bulk_task_creations_status ON bulk_task_creations(status);
CREATE INDEX IF NOT EXISTS idx_bulk_task_creations_created_at ON bulk_task_creations(created_at DESC);

-- ============================================================================
-- Alter evaluation_tasks table to add template reference
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'evalify_schema'
        AND table_name = 'evaluation_tasks'
        AND column_name = 'template_id'
    ) THEN
        ALTER TABLE evalify_schema.evaluation_tasks
        ADD COLUMN template_id INTEGER REFERENCES task_templates(id) ON DELETE SET NULL;

        CREATE INDEX idx_evaluation_tasks_template_id ON evaluation_tasks(template_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'evalify_schema'
        AND table_name = 'evaluation_tasks'
        AND column_name = 'bulk_creation_id'
    ) THEN
        ALTER TABLE evalify_schema.evaluation_tasks
        ADD COLUMN bulk_creation_id INTEGER REFERENCES bulk_task_creations(id) ON DELETE SET NULL;

        CREATE INDEX idx_evaluation_tasks_bulk_creation_id ON evaluation_tasks(bulk_creation_id);
    END IF;
END $$;

-- ============================================================================
-- Trigger: Update updated_at timestamp on task_templates
-- ============================================================================
CREATE OR REPLACE FUNCTION update_task_template_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_task_template_timestamp
    BEFORE UPDATE ON task_templates
    FOR EACH ROW
    EXECUTE FUNCTION update_task_template_timestamp();

-- ============================================================================
-- Comments for Documentation
-- ============================================================================
COMMENT ON TABLE task_templates IS 'Reusable task templates without artifacts for bulk task creation';
COMMENT ON COLUMN task_templates.created_by IS 'User who created the template';
COMMENT ON COLUMN task_templates.name IS 'Template name for easy identification';
COMMENT ON COLUMN task_templates.task_type IS 'Type of task (side_by_side, three_way, etc.)';
COMMENT ON COLUMN task_templates.evaluation_method IS 'Evaluation method (rating, ranking, etc.)';
COMMENT ON COLUMN task_templates.instructions_template IS 'Instructions with optional placeholders like {artifact1}';
COMMENT ON COLUMN task_templates.rating_criteria IS 'JSONB array of rating criteria objects';
COMMENT ON COLUMN task_templates.is_public IS 'Whether template is shared publicly';
COMMENT ON COLUMN task_templates.usage_count IS 'Number of times template has been used';

COMMENT ON TABLE bulk_task_creations IS 'Tracks bulk task creation operations from ZIP+CSV uploads';
COMMENT ON COLUMN bulk_task_creations.study_id IS 'Study where tasks are created';
COMMENT ON COLUMN bulk_task_creations.template_id IS 'Template used for task creation';
COMMENT ON COLUMN bulk_task_creations.collection_id IS 'Collection created for uploaded artifacts';
COMMENT ON COLUMN bulk_task_creations.zip_filename IS 'Original ZIP filename';
COMMENT ON COLUMN bulk_task_creations.csv_filename IS 'Original CSV mapping filename';
COMMENT ON COLUMN bulk_task_creations.error_log IS 'JSONB array of error objects for failed tasks';

COMMENT ON COLUMN evaluation_tasks.template_id IS 'Template used to create this task (if any)';
COMMENT ON COLUMN evaluation_tasks.bulk_creation_id IS 'Bulk creation operation that created this task (if any)';
