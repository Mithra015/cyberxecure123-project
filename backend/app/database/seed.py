"""Create the first administrator and default configuration."""

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password, validate_password_policy
from app.models import SystemSetting, User

logger = logging.getLogger(__name__)

DEFAULT_SETTINGS: list[tuple[str, str, str, str]] = [
    ("monitoring.default_interface", "", "monitoring", "Preferred capture interface"),
    ("monitoring.capture_enabled", "false", "monitoring", "Capture preference flag"),
    ("monitoring.retention_days", "30", "monitoring", "Days of event history to retain"),
    (
        "detection.port_scan_window_seconds",
        "60",
        "detection",
        "Port scan observation window in seconds",
    ),
    ("detection.port_scan_unique_ports", "15", "detection", "Ports before a scan indicator"),
    (
        "detection.syn_flood_window_seconds",
        "10",
        "detection",
        "SYN flood observation window in seconds",
    ),
    ("detection.syn_flood_threshold", "100", "detection", "SYN packets before an indicator"),
    (
        "detection.brute_force_window_seconds",
        "60",
        "detection",
        "Brute-force observation window in seconds",
    ),
    ("detection.brute_force_threshold", "8", "detection", "Attempts before an indicator"),
    (
        "detection.dns_window_seconds",
        "60",
        "detection",
        "DNS anomaly observation window in seconds",
    ),
    ("detection.dns_threshold", "40", "detection", "DNS queries before an anomaly indicator"),
    (
        "detection.traffic_window_seconds",
        "10",
        "detection",
        "Traffic spike observation window in seconds",
    ),
    ("detection.traffic_packet_threshold", "500", "detection", "Packets in window for a spike"),
    ("detection.cooldown_seconds", "60", "detection", "Duplicate detection cooldown"),
    ("detection.suspicious_ip_threshold", "3", "detection", "Detections before IP escalation"),
    ("simulation.scenario", "mixed", "simulation", "Default simulation scenario"),
    ("simulation.intensity", "medium", "simulation", "Default simulation intensity"),
    ("alerts.notify_high", "true", "alerts", "Notify on high and critical alerts"),
    ("app.organization", "CyberXecure SOC", "general", "Organization name"),
]


def seed_database(db: Session) -> None:
    existing_users = db.scalar(select(User.id).limit(1))
    if existing_users is None:
        try:
            validate_password_policy(settings.admin_password)
        except ValueError as exc:
            logger.error("Admin password rejected: %s", exc)
            raise RuntimeError(
                "ADMIN_PASSWORD must contain at least 8 characters, a letter and a number."
            ) from exc
        admin = User(
            username=settings.admin_username.lower(),
            email=settings.admin_email.lower(),
            full_name=settings.admin_full_name,
            role="admin",
            password_hash=hash_password(settings.admin_password),
            is_active=True,
        )
        db.add(admin)
        logger.info("Created initial administrator account '%s'", admin.username)

    existing_keys = set(db.scalars(select(SystemSetting.key)).all())
    for key, value, category, description in DEFAULT_SETTINGS:
        if key not in existing_keys:
            db.add(
                SystemSetting(
                    key=key,
                    value=value,
                    category=category,
                    description=description,
                )
            )
    db.commit()
