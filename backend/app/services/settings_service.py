"""Typed access to persistent system settings."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SystemSetting


def get_setting(db: Session, key: str, default: str = "") -> str:
    value = db.scalar(select(SystemSetting.value).where(SystemSetting.key == key))
    return value if value is not None else default


def get_int(db: Session, key: str, default: int) -> int:
    try:
        return int(get_setting(db, key, str(default)))
    except (TypeError, ValueError):
        return default


def get_bool(db: Session, key: str, default: bool = False) -> bool:
    value = get_setting(db, key, "true" if default else "false").strip().lower()
    return value in {"1", "true", "yes", "on"}


DETECTION_DEFAULTS = {
    "detection.port_scan_window_seconds": 60,
    "detection.port_scan_unique_ports": 15,
    "detection.syn_flood_window_seconds": 10,
    "detection.syn_flood_threshold": 100,
    "detection.brute_force_window_seconds": 60,
    "detection.brute_force_threshold": 8,
    "detection.dns_window_seconds": 60,
    "detection.dns_threshold": 40,
    "detection.traffic_window_seconds": 10,
    "detection.traffic_packet_threshold": 500,
    "detection.cooldown_seconds": 60,
    "detection.suspicious_ip_threshold": 3,
}


def detection_config(db: Session) -> dict[str, int]:
    return {key: get_int(db, key, default) for key, default in DETECTION_DEFAULTS.items()}
