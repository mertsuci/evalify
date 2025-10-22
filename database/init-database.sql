-- =====================================================
-- EVALIFY ARTIFACT COMPARATOR DATABASE SCHEMA
-- PostgreSQL Database Design - CS 319 Fall 2025
-- Comprehensive schema for research platform
-- MODULAR STRUCTURE - Main Orchestration File
-- =====================================================

-- Connect to the database
\c evalify_research_database;

-- =====================================================
-- MODULAR DATABASE INITIALIZATION
-- This file orchestrates the loading of all schema modules
-- =====================================================

\echo ''
\echo '======================================================'
\echo 'EVALIFY DATABASE MODULAR INITIALIZATION'
\echo '======================================================'
\echo 'Loading database schema modules...'
\echo ''

-- =====================================================
-- STEP 1: Initialize Schema and Functions
-- =====================================================
\echo '[1/14] Initializing schema and functions...'
\i /docker-entrypoint-initdb.d/modules/00_init.sql

-- =====================================================
-- STEP 2-11: Load Table Definitions by Category
-- =====================================================
\echo '[2/14] Creating user management tables...'
\i /docker-entrypoint-initdb.d/modules/01_user_management.sql

\echo '[3/14] Creating artifact management tables...'
\i /docker-entrypoint-initdb.d/modules/02_artifact_management.sql

\echo '[4/14] Creating study management tables...'
\i /docker-entrypoint-initdb.d/modules/03_study_management.sql

\echo '[5/14] Creating quiz and assessment tables...'
\i /docker-entrypoint-initdb.d/modules/04_quiz_assessment.sql

\echo '[6/14] Creating participant management tables...'
\i /docker-entrypoint-initdb.d/modules/05_participant_management.sql

\echo '[7/14] Creating evaluation task tables...'
\i /docker-entrypoint-initdb.d/modules/06_evaluation_tasks.sql

\echo '[8/14] Creating evaluation result tables...'
\i /docker-entrypoint-initdb.d/modules/07_evaluations_results.sql

\echo '[9/14] Creating review management tables...'
\i /docker-entrypoint-initdb.d/modules/08_review_management.sql

\echo '[10/14] Creating notification system tables...'
\i /docker-entrypoint-initdb.d/modules/09_notification_system.sql

\echo '[11/14] Creating analytics and reporting tables...'
\i /docker-entrypoint-initdb.d/modules/10_analytics_reporting.sql

-- =====================================================
-- STEP 12-13: Load Indexes and Views
-- =====================================================
\echo '[12/14] Creating performance indexes...'
\i /docker-entrypoint-initdb.d/modules/90_indexes.sql

\echo '[13/14] Creating database views...'
\i /docker-entrypoint-initdb.d/modules/91_views.sql

-- =====================================================
-- STEP 14: Load Initial Data
-- =====================================================
\echo '[14/14] Loading initial data and permissions...'
\i /docker-entrypoint-initdb.d/modules/99_initial_data.sql

-- =====================================================
-- END OF MODULAR INITIALIZATION
-- =====================================================
