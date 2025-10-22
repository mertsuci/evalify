-- =====================================================
-- QUIZ AND ASSESSMENT TABLES
-- Quizzes, questions, and study-quiz associations
-- =====================================================

SET search_path TO evalify_schema, public;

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

-- Triggers
CREATE TRIGGER update_quizzes_updated_at BEFORE UPDATE ON quizzes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_questions_updated_at BEFORE UPDATE ON questions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE quizzes IS 'Quiz configurations for participant screening and assessment';
COMMENT ON TABLE questions IS 'Question bank for building quizzes';
COMMENT ON TABLE quiz_questions IS 'Association between quizzes and questions with weights';
COMMENT ON TABLE study_quizzes IS 'Association between studies and prerequisite quizzes';

\echo 'Quiz and assessment tables created'
