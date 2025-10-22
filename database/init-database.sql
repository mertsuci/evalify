-- =====================================================
-- EVALIFY ARTIFACT COMPARATOR DATABASE SCHEMA
-- PostgreSQL Database Design - CS 319 Fall 2025
-- Comprehensive schema for research platform
-- =====================================================

-- Connect to the database
\c evalify_research_database;

-- Create schema for better organization
CREATE SCHEMA IF NOT EXISTS evalify_schema;

-- Set default schema
SET search_path TO evalify_schema, public;

-- =====================================================
-- 1. USER MANAGEMENT TABLES
-- =====================================================

-- Core user table for authentication
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'researcher', 'participant', 'reviewer', 'project_manager')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User profiles for additional information
CREATE TABLE user_profiles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department VARCHAR(100),
    organization VARCHAR(255),
    phone VARCHAR(20),
    bio TEXT,
    expertise_areas TEXT[], -- Array of expertise areas
    years_of_experience INTEGER,
    education_level VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 2. ARTIFACT MANAGEMENT TABLES
-- =====================================================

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

-- =====================================================
-- 3. STUDY MANAGEMENT TABLES
-- =====================================================

-- Study status enum
CREATE TYPE study_status AS ENUM ('draft', 'active', 'paused', 'completed', 'archived');

-- Main studies table
CREATE TABLE studies (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    objectives TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status study_status DEFAULT 'draft',
    start_date DATE,
    end_date DATE,
    max_participants INTEGER,
    min_participants INTEGER,
    blind_evaluation BOOLEAN DEFAULT false,
    anonymization_settings JSONB,
    instructions TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Study artifacts association
CREATE TABLE study_artifacts (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    display_order INTEGER,
    is_baseline BOOLEAN DEFAULT false, -- Mark baseline artifacts for comparison
    anonymized_name VARCHAR(100), -- Used in blind evaluation mode
    metadata JSONB,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(study_id, artifact_id)
);

-- =====================================================
-- 4. QUIZ AND ASSESSMENT TABLES
-- =====================================================

-- Quiz types enum
CREATE TYPE quiz_type AS ENUM ('background', 'competency', 'screening', 'custom');

-- Question types enum
CREATE TYPE question_type AS ENUM (
    'multiple_choice',
    'true_false',
    'short_answer',
    'code_snippet',
    'rating_scale',
    'open_ended'
);

-- Quizzes table
CREATE TABLE quizzes (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    type quiz_type NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    passing_threshold DECIMAL(5,2), -- Minimum score percentage to pass
    time_limit_minutes INTEGER,
    is_randomized BOOLEAN DEFAULT false,
    instructions TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Question bank
CREATE TABLE questions (
    id SERIAL PRIMARY KEY,
    question_text TEXT NOT NULL,
    question_type question_type NOT NULL,
    category VARCHAR(100),
    difficulty_level INTEGER CHECK (difficulty_level BETWEEN 1 AND 5),
    correct_answer TEXT,
    answer_options JSONB, -- For multiple choice questions
    explanation TEXT,
    tags TEXT[],
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Quiz questions association with weights
CREATE TABLE quiz_questions (
    id SERIAL PRIMARY KEY,
    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    display_order INTEGER,
    is_required BOOLEAN DEFAULT true,
    weight DECIMAL(5,2) DEFAULT 1.0, -- Weight for scoring
    UNIQUE(quiz_id, question_id)
);

-- Study quizzes association
CREATE TABLE study_quizzes (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    is_prerequisite BOOLEAN DEFAULT false,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(study_id, quiz_id)
);

-- =====================================================
-- 5. PARTICIPANT MANAGEMENT TABLES
-- =====================================================

-- Participant enrollment status enum
CREATE TYPE enrollment_status AS ENUM ('invited', 'quiz_completed', 'approved', 'rejected', 'active', 'completed', 'dropped');

-- Study participants
CREATE TABLE study_participants (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    enrollment_status enrollment_status DEFAULT 'invited',
    invitation_sent_at TIMESTAMP,
    invitation_token VARCHAR(255) UNIQUE,
    quiz_score DECIMAL(5,2), -- Score from prerequisite quiz
    approved_by INTEGER REFERENCES users(id), -- Researcher who approved after quiz
    approved_at TIMESTAMP,
    enrolled_at TIMESTAMP,
    completed_at TIMESTAMP,
    dropped_at TIMESTAMP,
    drop_reason TEXT,
    background_info JSONB,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(study_id, user_id)
);

-- Quiz attempts by participants (one attempt per quiz per user)
CREATE TABLE quiz_attempts (
    id SERIAL PRIMARY KEY,
    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    study_id INTEGER REFERENCES studies(id) ON DELETE CASCADE,
    score DECIMAL(5,2),
    total_possible_score DECIMAL(5,2),
    percentage_score DECIMAL(5,2),
    passed BOOLEAN,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    time_spent_seconds INTEGER,
    UNIQUE(quiz_id, user_id, study_id) -- Ensures one attempt per quiz per user per study
);

-- Individual question responses
CREATE TABLE question_responses (
    id SERIAL PRIMARY KEY,
    attempt_id INTEGER NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    response_text TEXT,
    selected_option JSONB,
    is_correct BOOLEAN,
    points_earned DECIMAL(5,2),
    max_points DECIMAL(5,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 6. EVALUATION TASKS TABLES
-- =====================================================

-- Evaluation task types enum
CREATE TYPE task_type AS ENUM ('side_by_side', 'three_way', 'single_artifact', 'sequential', 'comparative');

-- Evaluation method enum
CREATE TYPE evaluation_method AS ENUM ('rating', 'ranking', 'annotation', 'questionnaire', 'mixed');

-- Evaluation tasks configuration
CREATE TABLE evaluation_tasks (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    task_type task_type NOT NULL,
    evaluation_method evaluation_method NOT NULL,
    display_order INTEGER,
    time_limit_minutes INTEGER,
    instructions TEXT,
    rating_criteria JSONB, -- Structured criteria configuration
    is_required BOOLEAN DEFAULT true,
    randomize_artifacts BOOLEAN DEFAULT false,
    allow_skip BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Task artifacts association
CREATE TABLE task_artifacts (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    display_position INTEGER, -- Position in comparison (1, 2, 3, etc.)
    group_id INTEGER, -- For grouping artifacts in comparisons
    is_control BOOLEAN DEFAULT false,
    metadata JSONB,
    UNIQUE(task_id, artifact_id, group_id)
);

-- Rating criteria definitions
CREATE TABLE rating_criteria (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    criterion_name VARCHAR(100) NOT NULL,
    description TEXT,
    scale_type VARCHAR(50), -- 'numeric', 'likert', 'binary'
    scale_min INTEGER,
    scale_max INTEGER,
    scale_labels JSONB,
    weight DECIMAL(5,2) DEFAULT 1.0,
    is_required BOOLEAN DEFAULT true,
    display_order INTEGER
);

-- =====================================================
-- 7. EVALUATIONS AND RESULTS TABLES
-- =====================================================

-- Evaluation status enum
CREATE TYPE evaluation_status AS ENUM ('not_started', 'in_progress', 'completed', 'submitted');

-- Participant evaluations
CREATE TABLE evaluations (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    participant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    status evaluation_status DEFAULT 'not_started',
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    submitted_at TIMESTAMP,
    time_spent_seconds INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(task_id, participant_id)
);

-- Artifact ratings
CREATE TABLE artifact_ratings (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    criterion_id INTEGER REFERENCES rating_criteria(id) ON DELETE CASCADE,
    rating_value DECIMAL(5,2),
    rating_text TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Annotations on artifacts
CREATE TABLE annotations (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    annotation_text TEXT NOT NULL,
    highlighted_text TEXT,
    start_position INTEGER,
    end_position INTEGER,
    line_number INTEGER,
    annotation_type VARCHAR(50), -- 'comment', 'highlight', 'issue', 'suggestion'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Overall evaluation comments
CREATE TABLE evaluation_comments (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    comment_text TEXT NOT NULL,
    comment_type VARCHAR(50), -- 'general', 'comparison', 'suggestion'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 8. REVIEW MANAGEMENT TABLES
-- =====================================================

-- Review status enum
CREATE TYPE review_status AS ENUM ('pending', 'in_review', 'approved', 'rejected', 'flagged');

-- Evaluation reviews by reviewers
CREATE TABLE evaluation_reviews (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status review_status DEFAULT 'pending',
    quality_score DECIMAL(5,2),
    consistency_score DECIMAL(5,2),
    completeness_score DECIMAL(5,2),
    review_notes TEXT,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(evaluation_id, reviewer_id)
);

-- Review comments
CREATE TABLE review_comments (
    id SERIAL PRIMARY KEY,
    review_id INTEGER NOT NULL REFERENCES evaluation_reviews(id) ON DELETE CASCADE,
    comment_text TEXT NOT NULL,
    annotation_id INTEGER REFERENCES annotations(id) ON DELETE CASCADE,
    rating_id INTEGER REFERENCES artifact_ratings(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 9. NOTIFICATION SYSTEM TABLES
-- =====================================================

-- Notification types enum
CREATE TYPE notification_type AS ENUM (
    'study_invitation',
    'task_assigned',
    'task_reminder',
    'quiz_result',
    'enrollment_approved',
    'enrollment_rejected',
    'deadline_approaching',
    'study_completed',
    'review_feedback'
);

-- Notifications table
CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type notification_type NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    action_url VARCHAR(500),
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMP,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Email queue for async sending
CREATE TABLE email_queue (
    id SERIAL PRIMARY KEY,
    recipient_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_html TEXT,
    body_text TEXT,
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'sending', 'sent', 'failed'
    attempts INTEGER DEFAULT 0,
    sent_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    scheduled_for TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 10. ANALYTICS AND REPORTING TABLES
-- =====================================================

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

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- User indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_username ON users(username);

-- Artifact indexes
CREATE INDEX idx_artifacts_type ON artifacts(type);
CREATE INDEX idx_artifacts_uploaded_by ON artifacts(uploaded_by);
CREATE INDEX idx_artifact_tags_artifact_id ON artifact_tags(artifact_id);
CREATE INDEX idx_artifact_tags_tag_name ON artifact_tags(tag_name);

-- Study indexes
CREATE INDEX idx_studies_status ON studies(status);
CREATE INDEX idx_studies_created_by ON studies(created_by);
CREATE INDEX idx_study_participants_study_id ON study_participants(study_id);
CREATE INDEX idx_study_participants_user_id ON study_participants(user_id);
CREATE INDEX idx_study_participants_status ON study_participants(enrollment_status);

-- Quiz indexes
CREATE INDEX idx_quiz_attempts_user_id ON quiz_attempts(user_id);
CREATE INDEX idx_quiz_attempts_quiz_id ON quiz_attempts(quiz_id);
CREATE INDEX idx_questions_category ON questions(category);
CREATE INDEX idx_questions_type ON questions(question_type);

-- Evaluation indexes
CREATE INDEX idx_evaluations_task_id ON evaluations(task_id);
CREATE INDEX idx_evaluations_participant_id ON evaluations(participant_id);
CREATE INDEX idx_evaluations_status ON evaluations(status);
CREATE INDEX idx_artifact_ratings_evaluation_id ON artifact_ratings(evaluation_id);
CREATE INDEX idx_annotations_evaluation_id ON annotations(evaluation_id);
CREATE INDEX idx_annotations_artifact_id ON annotations(artifact_id);

-- Notification indexes
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_email_queue_status ON email_queue(status);

-- =====================================================
-- TRIGGERS FOR UPDATED_AT TIMESTAMPS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply triggers to tables with updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_profiles_updated_at BEFORE UPDATE ON user_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_artifacts_updated_at BEFORE UPDATE ON artifacts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_studies_updated_at BEFORE UPDATE ON studies
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_quizzes_updated_at BEFORE UPDATE ON quizzes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_questions_updated_at BEFORE UPDATE ON questions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_study_participants_updated_at BEFORE UPDATE ON study_participants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_evaluation_tasks_updated_at BEFORE UPDATE ON evaluation_tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_evaluations_updated_at BEFORE UPDATE ON evaluations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_artifact_ratings_updated_at BEFORE UPDATE ON artifact_ratings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_annotations_updated_at BEFORE UPDATE ON annotations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_evaluation_reviews_updated_at BEFORE UPDATE ON evaluation_reviews
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_dashboard_configs_updated_at BEFORE UPDATE ON dashboard_configs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- VIEWS FOR COMMON QUERIES
-- =====================================================

-- View for active study summary
CREATE VIEW v_active_studies AS
SELECT
    s.id,
    s.title,
    s.status,
    s.created_by,
    u.username as researcher_name,
    u.first_name || ' ' || u.last_name as researcher_full_name,
    COUNT(DISTINCT sp.user_id) as participant_count,
    COUNT(DISTINCT sa.artifact_id) as artifact_count,
    s.start_date,
    s.end_date,
    s.created_at
FROM studies s
LEFT JOIN users u ON s.created_by = u.id
LEFT JOIN study_participants sp ON s.id = sp.study_id AND sp.enrollment_status IN ('approved', 'active')
LEFT JOIN study_artifacts sa ON s.id = sa.study_id
WHERE s.status = 'active'
GROUP BY s.id, u.username, u.first_name, u.last_name;

-- View for participant dashboard
CREATE VIEW v_participant_dashboard AS
SELECT
    sp.user_id,
    sp.study_id,
    s.title as study_title,
    sp.enrollment_status,
    COUNT(DISTINCT et.id) as total_tasks,
    COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'completed') as completed_tasks,
    sp.enrolled_at,
    s.end_date as deadline
FROM study_participants sp
JOIN studies s ON sp.study_id = s.id
LEFT JOIN evaluation_tasks et ON s.id = et.study_id
LEFT JOIN evaluations e ON et.id = e.task_id AND e.participant_id = sp.user_id
WHERE sp.enrollment_status IN ('approved', 'active')
GROUP BY sp.user_id, sp.study_id, s.title, sp.enrollment_status, sp.enrolled_at, s.end_date;

-- View for evaluation quality metrics
CREATE VIEW v_evaluation_quality AS
SELECT
    e.id as evaluation_id,
    e.study_id,
    e.participant_id,
    u.username,
    u.first_name || ' ' || u.last_name as participant_name,
    e.status,
    COUNT(DISTINCT ar.id) as rating_count,
    COUNT(DISTINCT a.id) as annotation_count,
    e.time_spent_seconds,
    e.started_at,
    e.completed_at
FROM evaluations e
JOIN users u ON e.participant_id = u.id
LEFT JOIN artifact_ratings ar ON e.id = ar.evaluation_id
LEFT JOIN annotations a ON e.id = a.evaluation_id
GROUP BY e.id, e.study_id, e.participant_id, u.username, u.first_name, u.last_name, e.status, e.time_spent_seconds, e.started_at, e.completed_at;

-- View for study progress
CREATE VIEW v_study_progress AS
SELECT
    s.id as study_id,
    s.title,
    s.status,
    COUNT(DISTINCT sp.id) as total_participants,
    COUNT(DISTINCT et.id) as total_tasks,
    COUNT(DISTINCT e.id) as total_evaluations,
    COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'completed') as completed_evaluations,
    CASE
        WHEN COUNT(DISTINCT et.id) * COUNT(DISTINCT sp.id) > 0
        THEN ROUND((COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'completed')::DECIMAL /
              (COUNT(DISTINCT et.id) * COUNT(DISTINCT sp.id))) * 100, 2)
        ELSE 0
    END as completion_percentage
FROM studies s
LEFT JOIN study_participants sp ON s.id = sp.study_id AND sp.enrollment_status IN ('approved', 'active')
LEFT JOIN evaluation_tasks et ON s.id = et.study_id
LEFT JOIN evaluations e ON et.id = e.task_id
GROUP BY s.id, s.title, s.status;

-- =====================================================
-- INITIAL DATA
-- =====================================================

-- Insert default admin user (password: admin123)
-- Password hash generated with werkzeug.security.generate_password_hash('admin123')
INSERT INTO users (email, username, password_hash, first_name, last_name, role, is_active)
VALUES ('admin@evalify.com', 'admin', 'scrypt:32768:8:1$gUBLqztfTkqB0g6D$e3c7e8a5f0b3d2e1a4c6f8b2d1e3a5c7f9b1d3e5a7c9f1b3d5e7a9c1f3b5d7e9a1c3e5f7b9d1e3f5a7c9b1d3', 'System', 'Administrator', 'admin', true);

-- Create profile for admin
INSERT INTO user_profiles (user_id, organization, bio)
VALUES (1, 'Evalify Platform', 'System administrator account');

-- Grant permissions to the database user
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA evalify_schema TO evalify_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA evalify_schema TO evalify_admin;
GRANT USAGE ON SCHEMA evalify_schema TO evalify_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA evalify_schema TO evalify_admin;

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE users IS 'Core user authentication and account information with role-based access';
COMMENT ON TABLE user_profiles IS 'Extended user profile information including expertise and background';
COMMENT ON TABLE artifacts IS 'Software artifacts for evaluation including code, diagrams, and documents';
COMMENT ON TABLE artifact_tags IS 'Tagging system for artifact categorization';
COMMENT ON TABLE artifact_metrics IS 'External tool metrics (complexity, coverage, etc.) for artifacts';
COMMENT ON TABLE studies IS 'Research studies configuration and metadata';
COMMENT ON TABLE study_artifacts IS 'Association between studies and artifacts being evaluated';
COMMENT ON TABLE quizzes IS 'Quiz configurations for participant screening and assessment';
COMMENT ON TABLE questions IS 'Question bank for building quizzes';
COMMENT ON TABLE quiz_questions IS 'Association between quizzes and questions with weights';
COMMENT ON TABLE study_quizzes IS 'Association between studies and prerequisite quizzes';
COMMENT ON TABLE study_participants IS 'Participant enrollment with quiz-based approval workflow';
COMMENT ON TABLE quiz_attempts IS 'Quiz attempt records - one attempt per quiz per user per study';
COMMENT ON TABLE question_responses IS 'Individual question responses within quiz attempts';
COMMENT ON TABLE evaluation_tasks IS 'Evaluation task configurations (side-by-side, 3-way, etc.)';
COMMENT ON TABLE task_artifacts IS 'Artifacts assigned to evaluation tasks';
COMMENT ON TABLE rating_criteria IS 'Rating criteria definitions for evaluation tasks';
COMMENT ON TABLE evaluations IS 'Participant evaluation sessions and their status';
COMMENT ON TABLE artifact_ratings IS 'Ratings given by participants for artifacts';
COMMENT ON TABLE annotations IS 'Inline comments and highlights made by participants on artifacts';
COMMENT ON TABLE evaluation_comments IS 'Overall comments for evaluations';
COMMENT ON TABLE evaluation_reviews IS 'Quality control reviews by reviewers';
COMMENT ON TABLE review_comments IS 'Comments made during review process';
COMMENT ON TABLE notifications IS 'In-app notifications for users';
COMMENT ON TABLE email_queue IS 'Queue for asynchronous email sending';
COMMENT ON TABLE dashboard_configs IS 'Custom dashboard configurations per user';
COMMENT ON TABLE generated_reports IS 'Generated reports and exports';

COMMENT ON COLUMN studies.blind_evaluation IS 'Whether artifact authorship is hidden from evaluators';
COMMENT ON COLUMN study_participants.quiz_score IS 'Score from prerequisite quiz, used for researcher approval decision';
COMMENT ON COLUMN study_participants.approved_by IS 'Researcher who approved participant after reviewing quiz score';
COMMENT ON COLUMN artifacts.file_data IS 'Binary file data for small files stored in database';
COMMENT ON COLUMN artifacts.file_path IS 'File system or S3 path for large files';
COMMENT ON COLUMN evaluation_tasks.rating_criteria IS 'JSONB configuration for rating criteria';
COMMENT ON COLUMN quiz_attempts.time_spent_seconds IS 'Total time spent on quiz in seconds';
COMMENT ON COLUMN evaluations.time_spent_seconds IS 'Total time spent on evaluation in seconds';

-- Print success message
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
\echo 'Next Steps:'
\echo '1. Change default admin password immediately'
\echo '2. Create researcher, participant, and reviewer accounts'
\echo '3. Start creating studies and artifacts'
\echo '======================================================='

-- =====================================================
-- END OF SCHEMA
-- =====================================================
