SET search_path TO evalify_schema, public;

-- Table to store participant code edits
-- Participants can edit code files during evaluation and these edits are saved for reviewer to see
CREATE TABLE IF NOT EXISTS code_edits (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    participant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    original_content TEXT NOT NULL,
    edited_content TEXT NOT NULL,
    edit_summary TEXT,  -- Optional summary of changes by participant
    lines_added INTEGER DEFAULT 0,
    lines_removed INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(evaluation_id, artifact_id)  -- One edit per artifact per evaluation
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_code_edits_evaluation ON code_edits(evaluation_id);
CREATE INDEX IF NOT EXISTS idx_code_edits_artifact ON code_edits(artifact_id);
CREATE INDEX IF NOT EXISTS idx_code_edits_participant ON code_edits(participant_id);

-- Trigger to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_code_edits_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_code_edits_timestamp ON code_edits;
CREATE TRIGGER trigger_update_code_edits_timestamp
    BEFORE UPDATE ON code_edits
    FOR EACH ROW
    EXECUTE FUNCTION update_code_edits_updated_at();

-- Note: Permissions are granted in 16_grants.sql
