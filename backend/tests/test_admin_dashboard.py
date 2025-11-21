import pytest
import json
from app import app

class TestAdminDashboard:
    """Integration tests for Admin Dashboard functionality"""

    def setup_method(self):
        """Set up test client and create test data"""
        self.client = app.test_client()
        self.admin_token = self._get_admin_token()

    def _get_admin_token(self):
        """Helper to get admin JWT token"""
        # This would need to be implemented based on your auth system
        # For now, return a mock token
        return "mock_admin_token"

    def test_get_dashboard_unauthorized(self):
        """Test dashboard access without authentication"""
        response = self.client.get('/api/admin/dashboard/')
        assert response.status_code == 401

    def test_get_dashboard_non_admin(self):
        """Test dashboard access with non-admin user"""
        # Mock non-admin token
        headers = {'Authorization': 'Bearer mock_user_token'}
        response = self.client.get('/api/admin/dashboard/', headers=headers)
        assert response.status_code == 403

    def test_get_dashboard_success(self):
        """Test successful dashboard data retrieval"""
        headers = {'Authorization': f'Bearer {self.admin_token}'}
        response = self.client.get('/api/admin/dashboard/', headers=headers)

        assert response.status_code == 200
        data = json.loads(response.data)

        # Check response structure
        assert 'metrics' in data
        assert 'studies' in data
        assert 'recent_notifications' in data

        # Check metrics
        metrics = data['metrics']
        assert 'total_users' in metrics
        assert 'active_users' in metrics
        assert 'total_studies' in metrics
        assert 'ongoing_studies' in metrics
        assert 'total_participants' in metrics
        assert 'completed_evaluations' in metrics

        # Check studies structure
        if data['studies']:
            study = data['studies'][0]
            assert 'id' in study
            assert 'title' in study
            assert 'status' in study
            assert 'participant_count' in study
            assert 'completion_rate' in study

    def test_get_admin_studies_unauthorized(self):
        """Test studies list access without authentication"""
        response = self.client.get('/api/admin/studies/')
        assert response.status_code == 401

    def test_get_admin_studies_success(self):
        """Test successful studies list retrieval"""
        headers = {'Authorization': f'Bearer {self.admin_token}'}
        response = self.client.get('/api/admin/studies/', headers=headers)

        assert response.status_code == 200
        data = json.loads(response.data)

        assert 'studies' in data
        assert isinstance(data['studies'], list)

    def test_get_admin_studies_filtered(self):
        """Test studies list with status filter"""
        headers = {'Authorization': f'Bearer {self.admin_token}'}
        response = self.client.get('/api/admin/studies/?status=active', headers=headers)

        assert response.status_code == 200
        data = json.loads(response.data)

        # All returned studies should have status 'active'
        for study in data['studies']:
            assert study['status'] == 'active'

    def test_get_notifications_unauthorized(self):
        """Test notifications access without authentication"""
        response = self.client.get('/api/admin/notifications/')
        assert response.status_code == 401

    def test_get_notifications_success(self):
        """Test successful notifications retrieval"""
        headers = {'Authorization': f'Bearer {self.admin_token}'}
        response = self.client.get('/api/admin/notifications/', headers=headers)

        assert response.status_code == 200
        data = json.loads(response.data)

        assert 'notifications' in data
        assert isinstance(data['notifications'], list)

    def test_export_studies_unauthorized(self):
        """Test studies export without authentication"""
        response = self.client.get('/api/admin/export/studies/')
        assert response.status_code == 401

    def test_export_studies_csv(self):
        """Test CSV export of studies"""
        headers = {'Authorization': f'Bearer {self.admin_token}'}
        response = self.client.get('/api/admin/export/studies/?format=csv', headers=headers)

        assert response.status_code == 200
        assert 'text/csv' in response.content_type
        assert 'attachment; filename=studies_export.csv' in response.headers.get('Content-Disposition', '')

    def test_export_studies_json(self):
        """Test JSON export of studies"""
        headers = {'Authorization': f'Bearer {self.admin_token}'}
        response = self.client.get('/api/admin/export/studies/?format=json', headers=headers)

        assert response.status_code == 200
        assert 'application/json' in response.content_type

        data = json.loads(response.data)
        assert 'studies' in data
        assert isinstance(data['studies'], list)

class TestAdminRBAC:
    """Tests for Role-Based Access Control"""

    def setup_method(self):
        self.client = app.test_client()

    def test_admin_user_management_unauthorized(self):
        """Test user management access without authentication"""
        response = self.client.get('/api/admin/users/')
        assert response.status_code == 401

    def test_admin_user_management_non_admin(self):
        """Test user management access with non-admin user"""
        headers = {'Authorization': 'Bearer mock_user_token'}
        response = self.client.get('/api/admin/users/', headers=headers)
        assert response.status_code == 403

    def test_admin_user_management_admin_access(self):
        """Test user management access with admin user"""
        # This would need a real admin token
        # headers = {'Authorization': 'Bearer real_admin_token'}
        # response = self.client.get('/api/admin/users/', headers=headers)
        # assert response.status_code == 200
        pass  # Skip for now as it requires real token setup

class TestDataAccuracy:
    """Tests for data accuracy and consistency"""

    def setup_method(self):
        self.client = app.test_client()
        self.admin_token = "mock_admin_token"  # Would need real token

    def test_dashboard_metrics_consistency(self):
        """Test that dashboard metrics are consistent with detailed data"""
        # This test would verify that aggregated metrics match detailed queries
        # For example: total_users should match count from users table
        pass  # Implementation depends on database setup

    def test_study_participant_counts(self):
        """Test that study participant counts are accurate"""
        # Verify participant counts match actual enrollments
        pass  # Implementation depends on database setup

    def test_completion_rates_calculation(self):
        """Test that completion rates are calculated correctly"""
        # Verify completion rate = (completed participants / total participants) * 100
        pass  # Implementation depends on database setup