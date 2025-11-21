-- =====================================================
-- PERFORMANCE INDEXES
-- Indexes for all tables to optimize queries
-- =====================================================

SET search_path TO evalify_schema, public;

-- =====================================================
-- USER MANAGEMENT INDEXES
-- =====================================================
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_username ON users(username);

-- =====================================================
-- ARTIFACT MANAGEMENT INDEXES
-- =====================================================
CREATE INDEX idx_artifacts_type ON artifacts(type);
CREATE INDEX idx_artifacts_uploaded_by ON artifacts(uploaded_by);
CREATE INDEX idx_artifact_tags_artifact_id ON artifact_tags(artifact_id);
CREATE INDEX idx_artifact_tags_tag_name ON artifact_tags(tag_name);

-- =====================================================
-- STUDY MANAGEMENT INDEXES
-- =====================================================
CREATE INDEX idx_studies_status ON studies(status);
CREATE INDEX idx_studies_created_by ON studies(created_by);
CREATE INDEX idx_study_participants_study_id ON study_participants(study_id);
CREATE INDEX idx_study_participants_user_id ON study_participants(user_id);
CREATE INDEX idx_study_participants_status ON study_participants(enrollment_status);

-- =====================================================
-- QUIZ AND ASSESSMENT INDEXES
-- =====================================================
CREATE INDEX idx_quiz_attempts_user_id ON quiz_attempts(user_id);
CREATE INDEX idx_quiz_attempts_quiz_id ON quiz_attempts(quiz_id);
CREATE INDEX idx_questions_category ON questions(category);
CREATE INDEX idx_questions_type ON questions(question_type);

-- =====================================================
-- EVALUATION INDEXES
-- =====================================================
CREATE INDEX idx_evaluations_task_id ON evaluations(task_id);
CREATE INDEX idx_evaluations_participant_id ON evaluations(participant_id);
CREATE INDEX idx_evaluations_status ON evaluations(status);
CREATE INDEX idx_artifact_ratings_evaluation_id ON artifact_ratings(evaluation_id);
CREATE INDEX idx_annotations_evaluation_id ON annotations(evaluation_id);
CREATE INDEX idx_annotations_artifact_id ON annotations(artifact_id);

-- =====================================================
-- NOTIFICATION INDEXES
-- =====================================================
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_email_queue_status ON email_queue(status);

\echo 'Performance indexes created'
