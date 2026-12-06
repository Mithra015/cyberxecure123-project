"""Authentication, registration and role boundary tests."""


def test_health_and_unauthenticated_protection(client):
    assert client.get("/api/health").status_code == 200
    response = client.get("/api/dashboard/summary")
    assert response.status_code == 401


def test_admin_login_and_profile(client, admin_headers):
    response = client.get("/api/auth/me", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["role"] == "admin"
    assert response.json()["username"] == "testadmin"


def test_login_rejects_wrong_password(client):
    response = client.post(
        "/api/auth/login", json={"username": "testadmin", "password": "wrong-password"}
    )
    assert response.status_code == 401
    assert "Incorrect" in response.json()["detail"]


def test_registration_creates_viewer_and_weak_password_is_rejected(client):
    weak = client.post(
        "/api/auth/register",
        json={
            "username": "weakuser",
            "email": "weak@cyberguard.io",
            "full_name": "Weak User",
            "password": "passwordonly",
        },
    )
    assert weak.status_code == 422

    response = client.post(
        "/api/auth/register",
        json={
            "username": "new_viewer",
            "email": "new_viewer@cyberguard.io",
            "full_name": "New Viewer",
            "password": "ViewerPass123",
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["user"]["role"] == "viewer"


def test_viewer_is_read_only(client, viewer_token):
    headers = {"Authorization": f"Bearer {viewer_token}"}
    assert client.get("/api/dashboard/summary", headers=headers).status_code == 200
    response = client.post(
        "/api/monitoring/simulate",
        headers=headers,
        json={"scenario": "port_scan", "confirmed_simulation": True},
    )
    assert response.status_code == 403

    scan = client.post(
        "/api/scanner/start",
        headers=headers,
        json={"target": "127.0.0.1", "scan_type": "quick", "authorized_confirmed": True},
    )
    assert scan.status_code == 403
