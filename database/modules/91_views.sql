-- =====================================================
-- DATABASE VIEWS
-- Common queries as views for convenience
-- =====================================================

SET search_path TO evalify_schema, public;

-- =====================================================
-- VIEW: Active Study Summary
-- =====================================================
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

-- =====================================================
-- VIEW: Participant Dashboard
-- =====================================================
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

-- =====================================================
-- VIEW: Evaluation Quality Metrics
-- =====================================================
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

-- =====================================================
-- VIEW: Study Progress
-- =====================================================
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

\echo 'Database views created'
