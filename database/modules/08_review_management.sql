-- =====================================================
-- REVIEW MANAGEMENT TABLES
-- Evaluation reviews and review comments
-- =====================================================

SET search_path TO evalify_schema, public;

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

-- Triggers
CREATE TRIGGER update_evaluation_reviews_updated_at BEFORE UPDATE ON evaluation_reviews
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments
COMMENT ON TABLE evaluation_reviews IS 'Quality control reviews by reviewers';
COMMENT ON TABLE review_comments IS 'Comments made during review process';

\echo 'Review management tables created'
