"""Dashboard, analytics, IP intelligence and report tests."""

import time


def test_dashboard_uses_backend_data_and_source_labels(
    client, admin_headers, simulated_alert
):
    summary = client.get("/api/dashboard/summary?source=simulation", headers=admin_headers)
    assert summary.status_code == 200
    data = summary.json()
    assert data["total_packets"] > 0
    assert data["threats_detected"] >= 1
    assert data["mode_breakdown"]["packets"]["simulation"] > 0
    assert data["security_score"] is not None

    traffic = client.get("/api/dashboard/traffic?minutes=60&source=simulation", headers=admin_headers)
    assert traffic.status_code == 200
    assert len(traffic.json()["series"]) == 60
    assert any(point["total_bytes"] > 0 for point in traffic.json()["series"])

    threats = client.get("/api/dashboard/threats?source=simulation", headers=admin_headers)
    assert threats.status_code == 200
    assert threats.json()["recent_events"]


def test_traffic_analysis_and_custom_range(client, admin_headers, simulated_alert):
    response = client.get("/api/traffic/analysis?minutes=60&source=simulation", headers=admin_headers)
    assert response.status_code == 200
    data = response.json()
    assert data["total_packets"] > 0
    assert data["protocols"]
    assert data["top_sources"]

    custom = client.get(
        "/api/traffic/analysis?source=all&start=2026-01-01T00:00:00&end=2026-01-01T01:00:00",
        headers=admin_headers,
    )
    assert custom.status_code == 200
    assert custom.json()["range"]["custom"] is True


def test_ip_intelligence_validates_and_does_not_invent_external_data(client, admin_headers):
    assert client.get("/api/ip/not-an-ip", headers=admin_headers).status_code == 422
    response = client.get("/api/ip/192.168.1.10", headers=admin_headers)
    assert response.status_code == 200
    data = response.json()
    assert data["classification"]["is_private"] is True
    assert data["external_intelligence"]["available"] is False
    assert data["external_intelligence"]["country"] is None


def test_csv_and_pdf_reports(client, admin_headers, simulated_alert):
    csv_response = client.get("/api/reports/export?format=csv", headers=admin_headers)
    assert csv_response.status_code == 200
    assert csv_response.headers["content-type"].startswith("text/csv")
    assert b"CyberXecure Security Report" in csv_response.content
    assert b"simulation" in csv_response.content

    pdf_response = client.get("/api/reports/export?format=pdf", headers=admin_headers)
    assert pdf_response.status_code == 200
    assert pdf_response.headers["content-type"] == "application/pdf"
    assert pdf_response.content.startswith(b"%PDF")


def test_scanner_blocks_public_and_scans_loopback(client, admin_headers):
    blocked = client.post(
        "/api/scanner/start",
        headers=admin_headers,
        json={"target": "8.8.8.8", "scan_type": "quick", "authorized_confirmed": True},
    )
    assert blocked.status_code == 400
    assert "Public" in blocked.json()["detail"] or "outside" in blocked.json()["detail"]

    unauthorized = client.post(
        "/api/scanner/start",
        headers=admin_headers,
        json={"target": "127.0.0.1", "scan_type": "quick", "authorized_confirmed": False},
    )
    assert unauthorized.status_code == 400

    started = client.post(
        "/api/scanner/start",
        headers=admin_headers,
        json={"target": "127.0.0.1", "scan_type": "quick", "authorized_confirmed": True},
    )
    assert started.status_code == 202, started.text
    scan_id = started.json()["id"]
    status = "pending"
    for _ in range(40):
        time.sleep(0.25)
        result = client.get(f"/api/scanner/results/{scan_id}", headers=admin_headers)
        assert result.status_code == 200
        status = result.json()["status"]
        if status in {"completed", "failed"}:
            break
    assert status == "completed", result.text
    assert result.json()["method"] in {"python_tcp_connect", "nmap_tcp_connect"} or result.json()["method"].startswith("python_tcp_connect")
