SET search_path TO evalify_schema, public;

CREATE TABLE IF NOT EXISTS evaluation_tasks (
    id SERIAL PRIMARY KEY,
    study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    task_type task_type NOT NULL,
    evaluation_method evaluation_method NOT NULL,
    display_order INTEGER,
    time_limit_minutes INTEGER,
    instructions TEXT,
    rating_criteria JSONB,
    is_required BOOLEAN DEFAULT true,
    randomize_artifacts BOOLEAN DEFAULT false,
    allow_skip BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS task_artifacts (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    artifact_id INTEGER NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    display_position INTEGER,
    group_id INTEGER DEFAULT 1,
    is_control BOOLEAN DEFAULT false,
    metadata JSONB,
    UNIQUE(task_id, artifact_id, group_id)
);

CREATE TABLE IF NOT EXISTS rating_criteria (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES evaluation_tasks(id) ON DELETE CASCADE,
    criterion_name VARCHAR(100) NOT NULL,
    description TEXT,
    scale_type VARCHAR(50),
    scale_min INTEGER,
    scale_max INTEGER,
    scale_labels JSONB,
    weight DECIMAL(5,2) DEFAULT 1.0,
    is_required BOOLEAN DEFAULT true,
    display_order INTEGER
);