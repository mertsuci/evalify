SET search_path TO evalify_schema, public;

-- Study-Reviewers linking table (tracks reviewer assignments to studies)
CREATE TABLE IF NOT EXISTS study_reviewers (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(50) DEFAULT 'invited', -- invited, accepted, active, declined, removed
    invitation_sent_at TIMESTAMP,
    invitation_token VARCHAR(255) UNIQUE,
    accepted_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(study_id, user_id)
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_study_reviewers_study_id ON study_reviewers(study_id);
CREATE INDEX IF NOT EXISTS idx_study_reviewers_user_id ON study_reviewers(user_id);
CREATE INDEX IF NOT EXISTS idx_study_reviewers_status ON study_reviewers(status);
