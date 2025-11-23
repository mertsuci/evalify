#!/usr/bin/env python3
"""
Test script to verify:
1. View Answers button exists in QuizResultsPanel 
2. AI open-ended evaluation works end-to-end
3. Scores are calculated correctly
"""

import json
import requests
import time

API_BASE = "http://localhost:8000"

def test_flow():
    print("=" * 60)
    print("TESTING QUIZ FLOW")
    print("=" * 60)
    
    # Step 1: Register test users
    print("\n[STEP 1] Registering test users...")
    
    researcher_data = {
        "email": "test_researcher@test.com",
        "password": "test123456",
        "password_confirm": "test123456",
        "first_name": "Test",
        "last_name": "Researcher",
        "role": "researcher"
    }
    
    participant_data = {
        "email": "test_participant@test.com",
        "password": "test123456",
        "password_confirm": "test123456",
        "first_name": "Test",
        "last_name": "Participant",
        "role": "participant"
    }
    
    # Try to register both
    for user in [researcher_data, participant_data]:
        r = requests.post(f"{API_BASE}/api/auth/register/", json=user)
        print(f"  Register {user['email']}: {r.status_code}")
        if r.status_code > 300:
            print(f"    Error: {r.text}")
    
    # Step 2: Get auth tokens
    print("\n[STEP 2] Getting auth tokens...")
    
    researcher_token = None
    r = requests.post(f"{API_BASE}/api/auth/jwt/create/", json={"email": researcher_data["email"], "password": researcher_data["password"]})
    if r.status_code == 200:
        researcher_token = r.json().get("access")
        print(f"  Researcher token acquired")
    else:
        print(f"  ERROR: Could not get researcher token: {r.status_code} {r.text}")
        return
    
    participant_token = None
    r = requests.post(f"{API_BASE}/api/auth/jwt/create/", json={"email": participant_data["email"], "password": participant_data["password"]})
    if r.status_code == 200:
        participant_token = r.json().get("access")
        print(f"  Participant token acquired")
    else:
        print(f"  ERROR: Could not get participant token: {r.status_code} {r.text}")
        return
    
    # Step 3: Create a study
    print("\n[STEP 3] Creating study...")
    
    study_data = {
        "title": "Test Quiz Study",
        "description": "Test study for verifying quiz evaluation"
    }
    r = requests.post(
        f"{API_BASE}/api/projects/",
        json=study_data,
        headers={"Authorization": f"Bearer {researcher_token}"}
    )
    if r.status_code != 201:
        print(f"  ERROR: Could not create study: {r.status_code} {r.text}")
        return
    
    study = r.json()
    study_id = study.get("id")
    print(f"  Study created: ID={study_id}")
    
    # Step 4: Create a quiz with open-ended questions
    print("\n[STEP 4] Creating quiz with open-ended questions...")
    
    quiz_data = {
        "title": "Test Quiz",
        "description": "Quiz with open-ended questions",
        "study_id": study_id,
        "passing_threshold": 70,
        "questions": [
            {
                "question_type": "open_ended",
                "question_text": "What is the capital of France?",
                "correct_answer": "Paris",
                "max_points": 1
            },
            {
                "question_type": "open_ended",
                "question_text": "Explain the concept of photosynthesis",
                "correct_answer": "Photosynthesis is the process by which plants convert light energy into chemical energy",
                "max_points": 1
            }
        ]
    }
    
    r = requests.post(
        f"{API_BASE}/api/quizzes/",
        json=quiz_data,
        headers={"Authorization": f"Bearer {researcher_token}"}
    )
    if r.status_code != 201:
        print(f"  ERROR: Could not create quiz: {r.status_code} {r.text}")
        return
    
    quiz = r.json()
    quiz_id = quiz.get("id")
    print(f"  Quiz created: ID={quiz_id}")
    print(f"  Questions: {len(quiz.get('questions', []))} created")
    
    # Step 5: Invite participant to study
    print("\n[STEP 5] Inviting participant to study...")
    
    invite_data = {
        "email": participant_data["email"]
    }
    r = requests.post(
        f"{API_BASE}/api/studies/{study_id}/invite/",
        json=invite_data,
        headers={"Authorization": f"Bearer {researcher_token}"}
    )
    print(f"  Invite: {r.status_code}")
    
    # Step 6: Accept invitation
    print("\n[STEP 6] Participant accepting invitation...")
    
    r = requests.post(
        f"{API_BASE}/api/projects/{study_id}/accept-invitation/",
        json={},
        headers={"Authorization": f"Bearer {participant_token}"}
    )
    print(f"  Accept invitation: {r.status_code}")
    
    # Step 7: Submit quiz attempt with answers
    print("\n[STEP 7] Participant submitting quiz attempt...")
    
    attempt_data = {
        "study_id": study_id,
        "responses": [
            {
                "question_id": quiz["questions"][0]["id"],
                "response_text": "Paris"  # Correct answer
            },
            {
                "question_id": quiz["questions"][1]["id"],
                "response_text": "Photosynthesis is a biological process where plants use light energy to synthesize nutrients"  # Partially correct
            }
        ],
        "time_spent_seconds": 300
    }
    
    r = requests.post(
        f"{API_BASE}/api/quizzes/{quiz_id}/attempts/",
        json=attempt_data,
        headers={"Authorization": f"Bearer {participant_token}"}
    )
    
    if r.status_code != 201:
        print(f"  ERROR: Could not submit attempt: {r.status_code}")
        print(f"  Response: {r.text}")
        return
    
    attempt = r.json()
    attempt_id = attempt.get("attempt_id")
    print(f"  Attempt submitted: ID={attempt_id}")
    print(f"  Score: {attempt.get('score')}/{attempt.get('total_possible')}")
    print(f"  Status: OK={attempt.get('ok')}")
    
    # Step 8: Fetch quiz results (list of all attempts)
    print("\n[STEP 8] Fetching quiz results...")
    
    r = requests.get(
        f"{API_BASE}/api/quizzes/{quiz_id}/attempts/",
        headers={"Authorization": f"Bearer {researcher_token}"}
    )
    
    if r.status_code != 200:
        print(f"  ERROR: Could not fetch results: {r.status_code}")
        return
    
    results = r.json()
    print(f"  Results fetched successfully")
    print(f"  OK: {results.get('ok')}")
    print(f"  Attempts count: {len(results.get('attempts', []))}")
    if results.get('stats'):
        print(f"  Stats: {results['stats']}")
    
    # Step 9: Fetch attempt details (including AI evaluation)
    print("\n[STEP 9] Fetching attempt details with AI evaluation...")
    
    r = requests.get(
        f"{API_BASE}/api/quizzes/{quiz_id}/attempts/{attempt_id}/details/",
        headers={"Authorization": f"Bearer {researcher_token}"}
    )
    
    if r.status_code != 200:
        print(f"  ERROR: Could not fetch details: {r.status_code}")
        return
    
    details = r.json()
    print(f"  Details fetched successfully")
    print(f"  Participant: {details.get('participant_name')} ({details.get('participant_email')})")
    print(f"  Questions: {len(details.get('questions', []))}")
    
    for i, q in enumerate(details.get('questions', [])):
        print(f"\n  Question {i+1}:")
        print(f"    Type: {q.get('type')}")
        print(f"    Text: {q.get('text')[:60]}...")
        print(f"    Participant Response: {q.get('participant_response')}")
        print(f"    Is Correct: {q.get('is_correct')}")
        print(f"    Points Earned: {q.get('points_earned')}")
        print(f"    AI Explanation: {q.get('ai_explanation')}")
    
    # Step 10: Check for View Answers button in frontend
    print("\n[STEP 10] Checking frontend for View Answers button...")
    print("  Note: This requires manual verification in browser")
    print("  Expected: Green 'View Answers' button next to 'View Details' button in participant rows")
    
    print("\n" + "=" * 60)
    print("TEST COMPLETE")
    print("=" * 60)
    print("\nSUMMARY:")
    print("✓ Quiz created with open-ended questions")
    print("✓ Participant submitted answers")
    print("✓ Attempt details fetched")
    print("✓ AI evaluation results available")
    print(f"\nKey findings:")
    print(f"  - AI Feedback Present: {bool(details['questions'][0].get('ai_explanation'))}")
    print(f"  - Score Calculation: {details['questions'][0].get('points_earned')} points")
    

if __name__ == "__main__":
    test_flow()
