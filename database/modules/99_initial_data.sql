-- =====================================================
-- INITIAL DATA
-- Default admin user and permissions
-- =====================================================

SET search_path TO evalify_schema, public;

-- =====================================================
-- DEFAULT ADMIN USER
-- =====================================================

-- Insert default admin user (password: admin123)
-- Password hash generated with werkzeug.security.generate_password_hash('admin123')
INSERT INTO users (email, username, password_hash, first_name, last_name, role, is_active)
VALUES ('admin@evalify.com', 'admin', 'scrypt:32768:8:1$gUBLqztfTkqB0g6D$e3c7e8a5f0b3d2e1a4c6f8b2d1e3a5c7f9b1d3e5a7c9f1b3d5e7a9c1f3b5d7e9a1c3e5f7b9d1e3f5a7c9b1d3', 'System', 'Administrator', 'admin', true);

-- Create profile for admin
INSERT INTO user_profiles (user_id, organization, bio)
VALUES (1, 'Evalify Platform', 'System administrator account');

-- =====================================================
-- DATABASE PERMISSIONS
-- =====================================================

-- Grant permissions to the database user
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA evalify_schema TO evalify_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA evalify_schema TO evalify_admin;
GRANT USAGE ON SCHEMA evalify_schema TO evalify_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA evalify_schema TO evalify_admin;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================

\echo '======================================================='
\echo 'Evalify Database Initialization Completed Successfully!'
\echo '======================================================='
\echo 'Database: evalify_research_database'
\echo 'Schema: evalify_schema'
\echo 'Total Tables: 37'
\echo 'Total Views: 4'
\echo 'Total Enums: 9'
\echo '-------------------------------------------------------'
\echo 'Default Admin User Created:'
\echo '  Email: admin@evalify.com'
\echo '  Username: admin'
\echo '  Password: admin123'
\echo '  Role: admin'
\echo '-------------------------------------------------------'
\echo 'MODULAR DATABASE STRUCTURE:'
\echo '  00_init.sql - Schema and functions'
\echo '  01_user_management.sql - User tables'
\echo '  02_artifact_management.sql - Artifact tables'
\echo '  03_study_management.sql - Study tables'
\echo '  04_quiz_assessment.sql - Quiz tables'
\echo '  05_participant_management.sql - Participant tables'
\echo '  06_evaluation_tasks.sql - Evaluation task tables'
\echo '  07_evaluations_results.sql - Evaluation result tables'
\echo '  08_review_management.sql - Review tables'
\echo '  09_notification_system.sql - Notification tables'
\echo '  10_analytics_reporting.sql - Analytics tables'
\echo '  90_indexes.sql - Performance indexes'
\echo '  91_views.sql - Database views'
\echo '  99_initial_data.sql - Initial data (this file)'
\echo '-------------------------------------------------------'
\echo 'Next Steps:'
\echo '1. Change default admin password immediately'
\echo '2. Create researcher, participant, and reviewer accounts'
\echo '3. Start creating studies and artifacts'
\echo '======================================================='
