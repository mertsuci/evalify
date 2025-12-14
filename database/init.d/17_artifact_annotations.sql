-- Create artifact_annotations table for PDF/TXT annotation storage
SET search_path TO evalify_schema, public;

CREATE TABLE IF NOT EXISTS artifact_annotations (
    id              SERIAL PRIMARY KEY,
    artifact_id     INT NOT NULL REFERENCES evalify_schema.artifacts(id) ON DELETE CASCADE,
    user_id         INT REFERENCES evalify_schema.users(user_id) ON DELETE SET NULL,
    page_number     INT NOT NULL DEFAULT 1,
    type            VARCHAR(64) NOT NULL, -- e.g. "highlight","pen","rect","comment"
    data            JSONB NOT NULL,       -- normalized coordinates, color, comment text, etc.
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_artifact_annotations_artifact_id ON artifact_annotations(artifact_id);
CREATE INDEX IF NOT EXISTS idx_artifact_annotations_user_id ON artifact_annotations(user_id);
CREATE INDEX IF NOT EXISTS idx_artifact_annotations_artifact_page ON artifact_annotations(artifact_id, page_number);

-- trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION evalify_schema.artifact_annotations_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_artifact_annotations_updated_at ON evalify_schema.artifact_annotations;
CREATE TRIGGER trg_artifact_annotations_updated_at
BEFORE UPDATE ON evalify_schema.artifact_annotations
FOR EACH ROW EXECUTE PROCEDURE evalify_schema.artifact_annotations_set_updated_at();

COMMENT ON TABLE evalify_schema.artifact_annotations IS 'Annotations for artifacts (PDF/TXT). data column stores JSONB describing drawing/highlight/comment coordinates (normalized).';

-- Add new columns for evaluation isolation (prevent cross-participant/task contamination)
ALTER TABLE evalify_schema.artifact_annotations
ADD COLUMN IF NOT EXISTS evaluation_id INTEGER REFERENCES evalify_schema.evaluations(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS artifact_instance_id INTEGER REFERENCES evalify_schema.participant_artifact_instances(id) ON DELETE SET NULL;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_aa_evaluation ON evalify_schema.artifact_annotations(evaluation_id);
CREATE INDEX IF NOT EXISTS idx_aa_instance ON evalify_schema.artifact_annotations(artifact_instance_id);
CREATE INDEX IF NOT EXISTS idx_aa_user_evaluation ON evalify_schema.artifact_annotations(user_id, evaluation_id);

COMMENT ON COLUMN evalify_schema.artifact_annotations.evaluation_id IS 'Critical isolation field - ensures annotations are scoped to specific evaluation';
COMMENT ON COLUMN evalify_schema.artifact_annotations.artifact_instance_id IS 'Optional reference to participant-specific artifact copy';