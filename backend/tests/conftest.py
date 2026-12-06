"""Test configuration uses an isolated SQLite database, never the dev database."""

import os
from pathlib import Path

import pytest

TEST_DB = Path(__file__).resolve().parent / ".test_cyberguard.db"
for suffix in ("", "-wal", "-shm"):
    candidate = Path(str(TEST_DB) + suffix)
    if candidate.exists():
        candidate.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["ENVIRONMENT"] = "test"
os.environ["DEBUG"] = "false"
os.environ["JWT_SECRET"] = "test-secret-key-that-is-long-enough-for-tests-only"
os.environ["ADMIN_USERNAME"] = "testadmin"
os.environ["ADMIN_EMAIL"] = "testadmin@cyberguard.local"
os.environ["ADMIN_PASSWORD"] = "TestAdmin#2026"
os.environ["ADMIN_FULL_NAME"] = "Test Administrator"
os.environ["CORS_ORIGINS"] = "http://testserver"
os.environ["TRUSTED_HOSTS"] = "testserver,localhost,127.0.0.1"
os.environ["SCANNER_ALLOWED_NETWORKS"] = "127.0.0.0/8,10.0.0.0/8,192.168.0.0/16"

from fastapi.testclient import TestClient  # noqa: E402

from app.core.security import rate_limiter  # noqa: E402
from app.database import engine  # noqa: E402
from app.detection import detection_engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def clear_limiter():
    rate_limiter.clear()
    detection_engine.reset_state()
    yield
    rate_limiter.clear()


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
    for suffix in ("", "-wal", "-shm"):
        candidate = Path(str(TEST_DB) + suffix)
        if candidate.exists():
            candidate.unlink()


@pytest.fixture(scope="session")
def admin_headers(client):
    response = client.post(
        "/api/auth/login",
        json={"username": "testadmin", "password": "TestAdmin#2026"},
    )
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def simulated_alert(client, admin_headers):
    response = client.post(
        "/api/monitoring/simulate",
        headers=admin_headers,
        json={"scenario": "port_scan", "confirmed_simulation": True},
    )
    assert response.status_code == 200, response.text
    alerts = client.get("/api/alerts?source=simulation", headers=admin_headers)
    assert alerts.status_code == 200
    assert alerts.json()["items"], alerts.text
    return alerts.json()["items"][0]


@pytest.fixture
def viewer_token(client):
    username = "viewer_test"
    response = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "email": "viewer_test@cyberguard.io",
            "full_name": "Viewer Test",
            "password": "ViewerPass123",
        },
    )
    if response.status_code == 409:
        response = client.post(
            "/api/auth/login",
            json={"username": username, "password": "ViewerPass123"},
        )
    assert response.status_code in {200, 201}, response.text
    return response.json()["access_token"]
