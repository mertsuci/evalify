SET search_path TO evalify_schema, public;

CREATE TABLE IF NOT EXISTS study_participants (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    enrollment_status enrollment_status DEFAULT 'invited',
    invitation_sent_at TIMESTAMP,
    invitation_token VARCHAR(255) UNIQUE,
    quiz_score DECIMAL(5,2),
    approved_by INTEGER REFERENCES users(id),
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

CREATE TABLE IF NOT EXISTS quiz_attempts (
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
    UNIQUE(quiz_id, user_id, study_id)
);

CREATE TABLE IF NOT EXISTS question_responses (
    id SERIAL PRIMARY KEY,
    attempt_id INTEGER NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    response_text TEXT,
    selected_option JSONB,
    is_correct BOOLEAN,
    points_earned DECIMAL(5,2),
    max_points DECIMAL(5,2),
    -- Açık uçlu sorular için grading alanları
    grading_status VARCHAR(50) DEFAULT 'pending', -- pending, ai_graded, researcher_approved, researcher_rejected
    ai_feedback TEXT, -- AI'ın verdiği geri bildirim
    ai_score DECIMAL(5,2), -- AI tarafından verilen puan
    ai_confidence DECIMAL(5,2), -- AI'ın güven düzeyi (0-100)
    researcher_feedback TEXT, -- Researcher tarafından verilen geri bildirim
    researcher_score DECIMAL(5,2), -- Researcher tarafından verilen puan
    graded_by INTEGER REFERENCES users(id) ON DELETE SET NULL, -- Researcher user_id
    graded_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);