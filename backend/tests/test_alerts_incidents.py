"""Alert management, notes and incident lifecycle tests."""


def test_alert_workflow(client, admin_headers, simulated_alert):
    alert_id = simulated_alert["id"]
    detail = client.get(f"/api/alerts/{alert_id}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["source_mode"] == "simulation"

    acknowledged = client.patch(
        f"/api/alerts/{alert_id}", headers=admin_headers, json={"status": "acknowledged"}
    )
    assert acknowledged.status_code == 200
    assert acknowledged.json()["status"] == "acknowledged"

    note = client.post(
        f"/api/alerts/{alert_id}/notes",
        headers=admin_headers,
        json={"note": "Reviewed the source host and destination ports."},
    )
    assert note.status_code == 201
    assert note.json()["user_name"] == "Test Administrator"

    refreshed = client.get(f"/api/alerts/{alert_id}", headers=admin_headers)
    assert refreshed.json()["notes"][0]["note"].startswith("Reviewed")

    resolved = client.patch(
        f"/api/alerts/{alert_id}", headers=admin_headers, json={"status": "resolved"}
    )
    assert resolved.status_code == 200
    assert resolved.json()["resolved_at"] is not None


def test_incident_lifecycle_and_activity(client, admin_headers, simulated_alert):
    created = client.post(
        "/api/incidents",
        headers=admin_headers,
        json={
            "title": "Investigate simulated port scan indicator",
            "description": "Test incident created from a labelled simulation alert.",
            "severity": "high",
            "alert_id": simulated_alert["id"],
        },
    )
    assert created.status_code == 201, created.text
    incident = created.json()
    assert incident["source_mode"] == "simulation"
    assert incident["activities"][0]["action"] == "created"

    invalid = client.patch(
        f"/api/incidents/{incident['id']}", headers=admin_headers, json={"status": "resolved"}
    )
    assert invalid.status_code == 400

    investigating = client.patch(
        f"/api/incidents/{incident['id']}",
        headers=admin_headers,
        json={"status": "investigating", "note": "Correlating source host activity."},
    )
    assert investigating.status_code == 200
    assert investigating.json()["status"] == "investigating"

    resolved = client.patch(
        f"/api/incidents/{incident['id']}",
        headers=admin_headers,
        json={"status": "resolved", "note": "Validated and closed."},
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"
    assert len(resolved.json()["activities"]) >= 3


def test_alert_filters_and_categories(client, admin_headers, simulated_alert):
    response = client.get(
        "/api/alerts?severity=high&source=simulation&search=Port", headers=admin_headers
    )
    assert response.status_code == 200
    assert response.json()["total"] >= 1
    assert all(item["severity"] == "high" for item in response.json()["items"])
