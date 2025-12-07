-- Participant Background Information Table
-- This table stores participant questionnaire responses including programming skills,
-- education level, languages, and areas of expertise

SET search_path TO evalify_schema, public;

-- Education level enum
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'education_level') THEN
        CREATE TYPE education_level AS ENUM (
            'high_school',
            'associate_degree',
            'bachelor_degree',
            'master_degree',
            'doctorate',
            'postdoctoral',
            'other'
        );
    END IF;
END
$$;

-- Programming experience level enum
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'experience_level') THEN
        CREATE TYPE experience_level AS ENUM (
            'beginner',
            'intermediate',
            'advanced',
            'expert'
        );
    END IF;
END
$$;

-- Participant Background Information Table
CREATE TABLE IF NOT EXISTS participant_background_info (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Education Information
    education_level VARCHAR(50), -- high_school, associate_degree, bachelor_degree, master_degree, doctorate, postdoctoral, other
    field_of_study VARCHAR(255), -- Computer Science, Software Engineering, etc.
    institution VARCHAR(255), -- University/School name
    graduation_year INTEGER,
    
    -- Programming Skills
    programming_languages JSONB DEFAULT '[]'::jsonb, -- [{"language": "Python", "level": "advanced", "years": 5}, ...]
    frameworks_tools JSONB DEFAULT '[]'::jsonb, -- [{"name": "React", "level": "intermediate"}, ...]
    years_of_programming_experience INTEGER,
    
    -- Areas of Expertise
    expertise_areas JSONB DEFAULT '[]'::jsonb, -- ["Web Development", "Machine Learning", "Data Science", ...]
    
    -- Languages (spoken/written)
    spoken_languages JSONB DEFAULT '[]'::jsonb, -- [{"language": "English", "proficiency": "native"}, {"language": "Turkish", "proficiency": "fluent"}, ...]
    
    -- Professional Background
    current_occupation VARCHAR(255),
    industry VARCHAR(255),
    years_of_professional_experience INTEGER,
    
    -- Research/Academic Background
    has_research_experience BOOLEAN DEFAULT false,
    research_areas TEXT[],
    publications_count INTEGER DEFAULT 0,
    
    -- Additional Information
    interests TEXT[], -- General interests related to software/technology
    bio TEXT, -- Short bio/description
    availability_hours_per_week INTEGER, -- How many hours can dedicate
    preferred_study_types TEXT[], -- ["annotation", "comparison", "rating", etc.]
    
    -- Questionnaire completion tracking
    questionnaire_completed BOOLEAN DEFAULT false,
    questionnaire_completed_at TIMESTAMP,
    last_updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_participant_background_user_id ON participant_background_info(user_id);
CREATE INDEX IF NOT EXISTS idx_participant_background_completed ON participant_background_info(questionnaire_completed);

-- Trigger to update last_updated_at
CREATE OR REPLACE FUNCTION update_participant_background_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.last_updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_participant_background_updated_at ON participant_background_info;
CREATE TRIGGER trg_participant_background_updated_at
    BEFORE UPDATE ON participant_background_info
    FOR EACH ROW
    EXECUTE FUNCTION update_participant_background_updated_at();

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON participant_background_info TO evalify_user;
GRANT USAGE, SELECT ON SEQUENCE participant_background_info_id_seq TO evalify_user;
