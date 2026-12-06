"""Settings, global search and local AI-analysis fallback tests."""


def test_settings_are_persisted_and_role_protected(client, admin_headers, viewer_token):
    current = client.get("/api/settings", headers=admin_headers)
    assert current.status_code == 200

    response = client.patch(
        "/api/settings",
        headers=admin_headers,
        json={"values": {"alerts.notify_high": "false"}},
    )
    assert response.status_code == 200
    assert any(
        item["key"] == "alerts.notify_high" and item["value"] == "false"
        for item in response.json()["items"]
    )

    restore = client.patch(
        "/api/settings",
        headers=admin_headers,
        json={"values": {"alerts.notify_high": "true"}},
    )
    assert restore.status_code == 200

    viewer_headers = {"Authorization": f"Bearer {viewer_token}"}
    denied = client.patch(
        "/api/settings",
        headers=viewer_headers,
        json={"values": {"alerts.notify_high": "false"}},
    )
    assert denied.status_code == 403


def test_global_search_and_local_ai_fallback(client, admin_headers, simulated_alert):
    search = client.get("/api/search?q=Port", headers=admin_headers)
    assert search.status_code == 200
    assert search.json()["threats"] or search.json()["alerts"]

    threat_id = simulated_alert["threat_id"]
    analysis = client.post(f"/api/ai/analyze/{threat_id}", headers=admin_headers)
    assert analysis.status_code == 200
    data = analysis.json()
    assert data["mode"] == "local"
    assert "not a confirmed compromise" in data["analysis"].lower()
