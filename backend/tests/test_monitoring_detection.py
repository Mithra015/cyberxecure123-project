"""Simulation, packet metadata and WebSocket integration tests."""

import pytest
from starlette.websockets import WebSocketDisconnect

SCENARIOS = {
    "port_scan": "Port Scanning",
    "brute_force": "Brute Force Indicator",
    "dns_anomaly": "DNS Anomaly",
    "suspicious_connection": "Unusual Connection Attempts",
}


@pytest.mark.parametrize("scenario,expected_category", SCENARIOS.items())
def test_simulation_triggers_expected_rule(client, admin_headers, scenario, expected_category):
    response = client.post(
        "/api/monitoring/simulate",
        headers=admin_headers,
        json={"scenario": scenario, "confirmed_simulation": True},
    )
    assert response.status_code == 200, response.text
    assert response.json()["simulated"] is True

    threats = client.get("/api/threats?source=simulation&limit=200", headers=admin_headers)
    assert threats.status_code == 200
    categories = {item["category"] for item in threats.json()["items"]}
    assert expected_category in categories


def test_simulated_events_are_labelled_and_packets_are_filterable(client, admin_headers, simulated_alert):
    packets = client.get(
        "/api/monitoring/packets?source=simulation&limit=10", headers=admin_headers
    )
    assert packets.status_code == 200
    body = packets.json()
    assert body["total"] > 0
    assert all(item["source_mode"] == "simulation" for item in body["items"])

    live = client.get("/api/monitoring/packets?source=live", headers=admin_headers)
    assert live.status_code == 200
    assert all(item["source_mode"] == "live" for item in live.json()["items"])


def test_live_mode_requires_authorization(client, admin_headers):
    response = client.post(
        "/api/monitoring/start",
        headers=admin_headers,
        json={"mode": "live", "interface": "anything", "confirmed_authorized": False},
    )
    assert response.status_code == 400
    assert "authorized" in response.json()["detail"].lower()


def test_websocket_authentication_and_ping(client, admin_headers):
    token = admin_headers["Authorization"].split(" ", 1)[1]
    with client.websocket_connect("/ws/monitoring") as websocket:
        websocket.send_json({"type": "auth", "token": token})
        connected = websocket.receive_json()
        assert connected["type"] == "connected"
        assert connected["data"]["user"] == "testadmin"
        websocket.send_json({"type": "ping"})
        assert websocket.receive_json()["type"] == "pong"


def test_websocket_rejects_bad_token(client):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/monitoring") as websocket:
            websocket.send_json({"type": "auth", "token": "invalid"})
            websocket.receive_json()
