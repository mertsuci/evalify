-- =====================================================
-- PARTICIPANT MANAGEMENT TABLES
-- Participant enrollment and quiz attempts
-- =====================================================

SET search_path TO evalify_schema, public;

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

-- Triggers
CREATE TRIGGER update_study_participants_updated_at BEFORE UPDATE ON study_participants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE study_participants IS 'Participant enrollment with quiz-based approval workflow';
COMMENT ON TABLE quiz_attempts IS 'Quiz attempt records - one attempt per quiz per user per study';
COMMENT ON TABLE question_responses IS 'Individual question responses within quiz attempts';
COMMENT ON COLUMN study_participants.quiz_score IS 'Score from prerequisite quiz, used for researcher approval decision';
COMMENT ON COLUMN study_participants.approved_by IS 'Researcher who approved participant after reviewing quiz score';
COMMENT ON COLUMN quiz_attempts.time_spent_seconds IS 'Total time spent on quiz in seconds';

\echo 'Participant management tables created'
