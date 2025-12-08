SET search_path TO evalify_schema, public;

-- Project Manager to Researcher assignments
-- This table tracks which researchers are assigned to which project managers
CREATE TABLE IF NOT EXISTS project_researchers (
    id SERIAL PRIMARY KEY,
    project_manager_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    researcher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'removed')),
    invited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    responded_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_manager_id, researcher_id)
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_project_researchers_pm ON project_researchers(project_manager_id);
CREATE INDEX IF NOT EXISTS idx_project_researchers_researcher ON project_researchers(researcher_id);
CREATE INDEX IF NOT EXISTS idx_project_researchers_status ON project_researchers(status);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_project_researchers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_project_researchers_updated_at ON project_researchers;
CREATE TRIGGER trigger_update_project_researchers_updated_at
    BEFORE UPDATE ON project_researchers
    FOR EACH ROW
    EXECUTE FUNCTION update_project_researchers_updated_at();
