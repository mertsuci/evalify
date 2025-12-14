-- 18_participant_artifact_instances.sql
-- Table to track isolated artifact copies per participant per evaluation
-- This ensures deep-copy isolation to prevent cross-task/participant contamination

CREATE TABLE IF NOT EXISTS evalify_schema.participant_artifact_instances (
    id SERIAL PRIMARY KEY,
    original_artifact_id INTEGER NOT NULL REFERENCES evalify_schema.artifacts(id) ON DELETE CASCADE,
    evaluation_id INTEGER NOT NULL REFERENCES evalify_schema.evaluations(id) ON DELETE CASCADE,
    participant_id INTEGER NOT NULL REFERENCES evalify_schema.users(id) ON DELETE CASCADE,
    task_id INTEGER NOT NULL REFERENCES evalify_schema.evaluation_tasks(id) ON DELETE CASCADE,
    instance_file_path VARCHAR(1024) NOT NULL,
    instance_file_hash VARCHAR(128),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_eval_artifact UNIQUE(evaluation_id, original_artifact_id)
);

-- Indexes for performance optimization
CREATE INDEX idx_pai_evaluation ON evalify_schema.participant_artifact_instances(evaluation_id);
CREATE INDEX idx_pai_participant ON evalify_schema.participant_artifact_instances(participant_id);
CREATE INDEX idx_pai_original ON evalify_schema.participant_artifact_instances(original_artifact_id);
CREATE INDEX idx_pai_task ON evalify_schema.participant_artifact_instances(task_id);

-- Comment for documentation
COMMENT ON TABLE evalify_schema.participant_artifact_instances IS 'Stores isolated copies of artifacts for each participant evaluation to prevent cross-contamination';
COMMENT ON COLUMN evalify_schema.participant_artifact_instances.original_artifact_id IS 'Reference to the original researcher-uploaded artifact';
COMMENT ON COLUMN evalify_schema.participant_artifact_instances.instance_file_path IS 'Physical file path of the participant-specific copy';
COMMENT ON COLUMN evalify_schema.participant_artifact_instances.instance_file_hash IS 'SHA-256 hash of the copied file for integrity verification';
