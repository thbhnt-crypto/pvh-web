from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_root_and_liveness():
    assert client.get('/').json()['status'] == 'online'
    assert client.get('/health/live').json()['status'] == 'live'


def test_readiness_with_postgres_queue_and_nonce_tables():
    with patch('app.main.check_database_health', return_value=True), patch('app.main.check_encoder_health', return_value=True):
        response = client.get('/health/ready')
        assert response.status_code == 200
        assert response.json()['postgres_connected'] is True
        assert response.json()['encoder_status'] == 'prepared'
        assert client.get('/health').json()['status'] == 'healthy'


def test_postgres_failure_is_not_reported_healthy():
    with patch('app.main.check_database_health', return_value=False):
        response = client.get('/health/ready')
        assert response.status_code == 503
        assert response.json()['postgres_connected'] is False
        assert client.get('/health').json()['status'] == 'degraded'


def test_missing_encoder_is_not_reported_ready():
    with patch('app.main.check_database_health', return_value=True), patch('app.main.check_encoder_health', return_value=False):
        response = client.get('/health/ready')
        assert response.status_code == 503
        assert response.json()['encoder_status'] == 'missing_or_invalid'
