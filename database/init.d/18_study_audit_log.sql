SET search_path TO evalify_schema, public;

CREATE TABLE IF NOT EXISTS study_audit_log (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL, -- 'created', 'updated', 'status_changed', 'participant_added', etc.
    old_values JSONB,
    new_values JSONB,
    metadata JSONB, -- additional context like IP, user agent, etc.
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for efficient querying
CREATE INDEX IF NOT EXISTS idx_study_audit_log_study_id ON study_audit_log(study_id);
CREATE INDEX IF NOT EXISTS idx_study_audit_log_user_id ON study_audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_study_audit_log_created_at ON study_audit_log(created_at);