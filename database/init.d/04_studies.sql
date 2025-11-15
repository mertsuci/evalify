SET search_path TO evalify_schema, public;

CREATE TABLE IF NOT EXISTS studies (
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