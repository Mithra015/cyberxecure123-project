"""Sliding-window rule engine for suspicious network activity.

Important: these rules produce *indicators*, not proof of an attack. Every
threat stores its confidence, evidence and a recommendation. The application
never labels an indicator as a confirmed compromise.
"""

from __future__ import annotations

import logging
import threading
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from app.core.time import utcnow
from app.models import SecurityAlert, Threat
from app.services.settings_service import detection_config

logger = logging.getLogger(__name__)

AUTH_PORTS = {21, 22, 23, 25, 110, 143, 3306, 3389, 5432, 5900}
PROTOCOL_PORTS = {53: "DNS", 80: "HTTP", 443: "HTTPS"}


@dataclass
class Detection:
    rule_id: str
    category: str
    severity: str
    confidence: float
    reason: str
    recommendation: str
    event_count: int
    destination_ip: str | None
    protocol: str
    details: dict = field(default_factory=dict)


def _severity_rank(severity: str) -> int:
    return {
        "informational": 1,
        "low": 2,
        "medium": 3,
        "high": 4,
        "critical": 5,
    }.get(severity.lower(), 1)


def _risk_score(severity: str, confidence: float) -> int:
    base = {"critical": 72, "high": 52, "medium": 32, "low": 15, "informational": 5}
    return min(100, round(base.get(severity, 10) + confidence * 28))


class DetectionEngine:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._ports: dict[tuple[str, str], deque] = defaultdict(deque)
        self._syn: dict[tuple[str, str], deque] = defaultdict(deque)
        self._auth: dict[tuple[str, str], deque] = defaultdict(deque)
        self._dns: dict[tuple[str, str], deque] = defaultdict(deque)
        self._packets: dict[tuple[str, str], deque] = defaultdict(deque)
        self._destinations: dict[tuple[str, str], deque] = defaultdict(deque)
        self._threat_times: dict[tuple[str, str], deque] = defaultdict(deque)
        self._cooldowns: dict[tuple[str, str, str], float] = {}
        self._config_cache: dict[str, int] | None = None
        self._config_time = 0.0

    def invalidate_config(self) -> None:
        with self._lock:
            self._config_cache = None

    def reset_state(self) -> None:
        """Clear in-memory windows. Used by tests and controlled demonstrations."""
        with self._lock:
            self._ports.clear()
            self._syn.clear()
            self._auth.clear()
            self._dns.clear()
            self._packets.clear()
            self._destinations.clear()
            self._threat_times.clear()
            self._cooldowns.clear()
            self._config_cache = None

    def _config(self, db: Session) -> dict[str, int]:
        now = time.monotonic()
        with self._lock:
            if self._config_cache is None or now - self._config_time > 10:
                self._config_cache = detection_config(db)
                self._config_time = now
            return self._config_cache

    def _cooldown_ok(self, key: tuple[str, str, str], cooldown: int) -> bool:
        now = time.monotonic()
        last = self._cooldowns.get(key, 0)
        if now - last < cooldown:
            return False
        self._cooldowns[key] = now
        return True

    def _prune(self, source_key: tuple[str, str], now: float, cfg: dict[str, int]) -> None:
        windows = [
            (self._ports, cfg["detection.port_scan_window_seconds"]),
            (self._syn, cfg["detection.syn_flood_window_seconds"]),
            (self._auth, cfg["detection.brute_force_window_seconds"]),
            (self._dns, cfg["detection.dns_window_seconds"]),
            (self._packets, cfg["detection.traffic_window_seconds"]),
            (self._destinations, cfg["detection.port_scan_window_seconds"]),
            (self._threat_times, 300),
        ]
        for store, window in windows:
            bucket = store[source_key]
            cutoff = now - window
            while bucket:
                head = bucket[0]
                timestamp = head[0] if isinstance(head, tuple) else head
                if timestamp >= cutoff:
                    break
                bucket.popleft()
        if len(self._cooldowns) > 5000:
            cooldown_cutoff = time.monotonic() - max(cfg["detection.cooldown_seconds"] * 5, 300)
            self._cooldowns = {
                key: seen for key, seen in self._cooldowns.items() if seen >= cooldown_cutoff
            }

    def analyze(
        self, db: Session, packet: dict, source_mode: str
    ) -> tuple[list[Threat], list[SecurityAlert]]:
        """Evaluate one packet and persist any indicators it triggers."""
        cfg = self._config(db)
        now = time.time()
        mode = "simulation" if source_mode == "simulation" else "live"
        source_ip = packet["source_ip"]
        destination_ip = packet.get("destination_ip")
        protocol = packet.get("protocol", "TCP")
        destination_port = packet.get("destination_port")
        tcp_flags = packet.get("tcp_flags") or ""
        source_key = (mode, source_ip)
        detections: list[Detection] = []

        with self._lock:
            self._ports[source_key].append((now, destination_ip, destination_port))
            self._destinations[source_key].append((now, destination_ip))
            self._packets[source_key].append(now)
            if "S" in tcp_flags and "A" not in tcp_flags:
                self._syn[source_key].append(now)
            if destination_port in AUTH_PORTS:
                self._auth[source_key].append(now)
            if protocol == "DNS" or destination_port == 53:
                self._dns[source_key].append(now)

            self._prune(source_key, now, cfg)

            port_entries = list(self._ports[source_key])
            unique_ports = {entry[2] for entry in port_entries if entry[2] is not None}
            if len(unique_ports) >= cfg["detection.port_scan_unique_ports"]:
                count = len(unique_ports)
                severity = "critical" if count >= cfg["detection.port_scan_unique_ports"] * 3 else "high"
                detections.append(
                    Detection(
                        rule_id="PORT_SCAN_INDICATOR",
                        category="Port Scanning",
                        severity=severity,
                        confidence=min(0.97, 0.72 + count / 200),
                        reason=(
                            f"Observed {count} distinct destination ports contacted by {source_ip} "
                            f"within {cfg['detection.port_scan_window_seconds']} seconds. "
                            "This is a scanning indicator, not confirmation that a port scan attack occurred."
                        ),
                        recommendation=(
                            "Review the source host, affected destinations and whether the ports "
                            "are intentionally exposed. Consider network ACLs if activity is unauthorized."
                        ),
                        event_count=count,
                        destination_ip=destination_ip,
                        protocol=protocol,
                        details={"unique_ports": sorted(p for p in unique_ports if p)[:50]},
                    )
                )

            syn_count = len(self._syn[source_key])
            if syn_count >= cfg["detection.syn_flood_threshold"]:
                severity = (
                    "critical"
                    if syn_count >= cfg["detection.syn_flood_threshold"] * 2
                    else "high"
                )
                detections.append(
                    Detection(
                        rule_id="SYN_FLOOD_INDICATOR",
                        category="SYN Flood Indicator",
                        severity=severity,
                        confidence=min(0.96, 0.65 + syn_count / 1000),
                        reason=(
                            f"Observed {syn_count} TCP SYN packets from {source_ip} within "
                            f"{cfg['detection.syn_flood_window_seconds']} seconds. Packet volume alone "
                            "does not prove a SYN flood."
                        ),
                        recommendation=(
                            "Check service availability and upstream traffic. Validate whether this is "
                            "a load test or a spoofed-source event before taking defensive action."
                        ),
                        event_count=syn_count,
                        destination_ip=destination_ip,
                        protocol="TCP",
                        details={"syn_packets": syn_count},
                    )
                )

            auth_count = len(self._auth[source_key])
            if auth_count >= cfg["detection.brute_force_threshold"]:
                detections.append(
                    Detection(
                        rule_id="BRUTE_FORCE_INDICATOR",
                        category="Brute Force Indicator",
                        severity="high",
                        confidence=min(0.9, 0.62 + auth_count / 100),
                        reason=(
                            f"Observed {auth_count} connection attempts to authentication-related ports "
                            f"from {source_ip} within {cfg['detection.brute_force_window_seconds']} seconds. "
                            "Success or failure cannot be confirmed from packet metadata alone."
                        ),
                        recommendation=(
                            "Inspect authentication logs on the destination, verify account lockout "
                            "controls and confirm whether the source is authorized."
                        ),
                        event_count=auth_count,
                        destination_ip=destination_ip,
                        protocol="TCP",
                        details={"auth_attempts": auth_count},
                    )
                )

            dns_count = len(self._dns[source_key])
            if dns_count >= cfg["detection.dns_threshold"]:
                detections.append(
                    Detection(
                        rule_id="DNS_ANOMALY_INDICATOR",
                        category="DNS Anomaly",
                        severity="medium",
                        confidence=min(0.88, 0.58 + dns_count / 500),
                        reason=(
                            f"Observed {dns_count} DNS queries from {source_ip} within "
                            f"{cfg['detection.dns_window_seconds']} seconds. This may indicate excessive "
                            "lookups, tunnelling or a misconfigured client; it is not verified malicious activity."
                        ),
                        recommendation=(
                            "Review DNS logs, query types and destination resolvers. Check for "
                            "known-good software updates or scheduled jobs before escalating."
                        ),
                        event_count=dns_count,
                        destination_ip=destination_ip,
                        protocol="DNS",
                        details={"dns_queries": dns_count},
                    )
                )

            packet_count = len(self._packets[source_key])
            if packet_count >= cfg["detection.traffic_packet_threshold"]:
                severity = (
                    "critical"
                    if packet_count >= cfg["detection.traffic_packet_threshold"] * 2
                    else "high"
                )
                detections.append(
                    Detection(
                        rule_id="TRAFFIC_SPIKE_INDICATOR",
                        category="Unusual Traffic",
                        severity=severity,
                        confidence=min(0.9, 0.6 + packet_count / 2000),
                        reason=(
                            f"Observed {packet_count} packets from {source_ip} within "
                            f"{cfg['detection.traffic_window_seconds']} seconds, above the configured "
                            "threshold. A traffic spike can have legitimate causes."
                        ),
                        recommendation=(
                            "Compare with baseline traffic, check for bulk transfers or tests, and "
                            "verify whether the source is expected to generate this volume."
                        ),
                        event_count=packet_count,
                        destination_ip=destination_ip,
                        protocol=protocol,
                        details={"packets_in_window": packet_count},
                    )
                )

            destinations = {
                entry[1] for entry in self._destinations[source_key] if entry[1] is not None
            }
            if len(destinations) >= 8:
                detections.append(
                    Detection(
                        rule_id="UNUSUAL_CONNECTIONS_INDICATOR",
                        category="Unusual Connection Attempts",
                        severity="medium",
                        confidence=min(0.86, 0.55 + len(destinations) / 50),
                        reason=(
                            f"{source_ip} contacted {len(destinations)} distinct destination hosts within "
                            "the observation window. This is a behavioural indicator and may be normal "
                            "for discovery or monitoring tools."
                        ),
                        recommendation=(
                            "Confirm whether the host is running authorized discovery software and "
                            "review the destination list for unexpected systems."
                        ),
                        event_count=len(destinations),
                        destination_ip=destination_ip,
                        protocol=protocol,
                        details={"distinct_destinations": sorted(destinations)[:30]},
                    )
                )

            new_detections: list[Detection] = []
            for detection in detections:
                cooldown_key = (detection.rule_id, source_ip, destination_ip or "")
                if self._cooldown_ok(cooldown_key, cfg["detection.cooldown_seconds"]):
                    new_detections.append(detection)
                    self._threat_times[source_key].append(now)

            # Escalate a host that repeatedly generates indicators.
            recent_indicators = len(self._threat_times[source_key])
            if (
                recent_indicators >= cfg["detection.suspicious_ip_threshold"]
                and self._cooldown_ok(
                    ("SUSPICIOUS_IP_INDICATOR", source_ip, ""),
                    max(cfg["detection.cooldown_seconds"] * 5, 300),
                )
            ):
                new_detections.append(
                    Detection(
                        rule_id="SUSPICIOUS_IP_INDICATOR",
                        category="Suspicious IP Activity",
                        severity="high",
                        confidence=min(0.95, 0.68 + recent_indicators / 20),
                        reason=(
                            f"{source_ip} generated {recent_indicators} separate indicators recently. "
                            "Repeated suspicious behaviour raises risk but does not confirm compromise."
                        ),
                        recommendation=(
                            "Correlate the host's indicators, review its owner and purpose, and decide "
                            "whether temporary containment or monitoring is appropriate."
                        ),
                        event_count=recent_indicators,
                        destination_ip=destination_ip,
                        protocol=protocol,
                        details={"indicator_count": recent_indicators},
                    )
                )

        threats: list[Threat] = []
        alerts: list[SecurityAlert] = []
        if not new_detections:
            return threats, alerts

        for detection in new_detections:
            threat = Threat(
                id=str(uuid.uuid4()),
                timestamp=utcnow(),
                source_ip=source_ip,
                destination_ip=destination_ip,
                protocol=protocol,
                category=detection.category,
                severity=detection.severity,
                confidence=round(detection.confidence, 2),
                risk_score=_risk_score(detection.severity, detection.confidence),
                reason=detection.reason,
                recommendation=detection.recommendation,
                status="open",
                source_mode=mode,
                rule_id=detection.rule_id,
                event_count=detection.event_count,
                is_verified=False,
                details=detection.details,
            )
            alert = SecurityAlert(
                title=f"{detection.category} indicator from {source_ip}",
                description=detection.reason,
                severity=detection.severity,
                category=detection.category,
                source_ip=source_ip,
                destination_ip=destination_ip,
                protocol=protocol,
                status="new",
                source_mode=mode,
                threat=threat,
            )
            db.add(threat)
            db.add(alert)
            threats.append(threat)
            alerts.append(alert)

        try:
            db.commit()
            for threat in threats:
                db.refresh(threat)
            for alert in alerts:
                db.refresh(alert)
        except Exception:
            db.rollback()
            logger.exception("Failed to persist detections")
            return [], []
        return threats, alerts


detection_engine = DetectionEngine()
