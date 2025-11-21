-- =====================================================
-- ANALYTICS AND REPORTING TABLES
-- Dashboard configurations and generated reports
-- =====================================================

SET search_path TO evalify_schema, public;

-- Dashboard configurations for different roles
CREATE TABLE dashboard_configs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    config_name VARCHAR(100) NOT NULL,
    widget_layout JSONB,
    filters JSONB,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, config_name)
);

-- Generated reports storage
CREATE TABLE generated_reports (
    id SERIAL PRIMARY KEY,
    generated_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    study_id INTEGER REFERENCES studies(id) ON DELETE CASCADE,
    report_name VARCHAR(255) NOT NULL,
    report_type VARCHAR(50), -- 'study', 'participant', 'artifact', 'quality'
    parameters JSONB,
    file_path VARCHAR(500),
    file_format VARCHAR(20), -- 'pdf', 'csv', 'xlsx', 'json'
    file_size BIGINT,
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Triggers
CREATE TRIGGER update_dashboard_configs_updated_at BEFORE UPDATE ON dashboard_configs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE dashboard_configs IS 'Custom dashboard configurations per user';
COMMENT ON TABLE generated_reports IS 'Generated reports and exports';

\echo 'Analytics and reporting tables created'
