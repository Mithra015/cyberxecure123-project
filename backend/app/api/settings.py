"""Persistent system settings and application information."""

import shutil

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.api.deps import AdminUser, CurrentUser, DbSession
from app.core.config import settings
from app.core.time import utcnow
from app.detection import detection_engine
from app.models import SystemSetting
from app.schemas.scanner import SettingOut, SettingsPatch, SettingsResponse
from app.services.monitoring import capture_capabilities

router = APIRouter(prefix="/settings", tags=["Settings"])

NUMERIC_SETTINGS = {
    "monitoring.retention_days": (1, 365),
    "detection.port_scan_window_seconds": (5, 3600),
    "detection.port_scan_unique_ports": (3, 1000),
    "detection.syn_flood_window_seconds": (1, 3600),
    "detection.syn_flood_threshold": (5, 100000),
    "detection.brute_force_window_seconds": (5, 3600),
    "detection.brute_force_threshold": (2, 10000),
    "detection.dns_window_seconds": (5, 3600),
    "detection.dns_threshold": (5, 100000),
    "detection.traffic_window_seconds": (1, 3600),
    "detection.traffic_packet_threshold": (5, 100000),
    "detection.cooldown_seconds": (5, 3600),
    "detection.suspicious_ip_threshold": (2, 100),
}
BOOLEAN_SETTINGS = {"monitoring.capture_enabled", "alerts.notify_high"}
ENUM_SETTINGS = {
    "simulation.scenario": {"mixed", "normal", "port_scan", "dns_anomaly", "brute_force", "traffic_spike"},
    "simulation.intensity": {"low", "medium", "high"},
}


def _validate_value(key: str, value: str) -> str:
    value = value.strip()
    if len(value) > 500:
        raise ValueError("Setting value is too long.")
    if key in NUMERIC_SETTINGS:
        try:
            number = int(value)
        except ValueError as exc:
            raise ValueError("This setting must be a whole number.") from exc
        minimum, maximum = NUMERIC_SETTINGS[key]
        if not minimum <= number <= maximum:
            raise ValueError(f"Value must be between {minimum} and {maximum}.")
        return str(number)
    if key in BOOLEAN_SETTINGS:
        lowered = value.lower()
        if lowered not in {"true", "false"}:
            raise ValueError("This setting must be true or false.")
        return lowered
    if key in ENUM_SETTINGS and value not in ENUM_SETTINGS[key]:
        raise ValueError(f"Allowed values: {', '.join(sorted(ENUM_SETTINGS[key]))}.")
    return value


@router.get("", response_model=SettingsResponse)
def get_settings(db: DbSession, _user: CurrentUser) -> SettingsResponse:
    items = db.scalars(select(SystemSetting).order_by(SystemSetting.category, SystemSetting.key)).all()
    return SettingsResponse(items=[SettingOut.model_validate(item) for item in items])


@router.patch("", response_model=SettingsResponse)
def update_settings(payload: SettingsPatch, db: DbSession, admin: AdminUser) -> SettingsResponse:
    if not payload.values:
        raise HTTPException(status_code=400, detail="No settings were provided.")
    rows = {
        item.key: item
        for item in db.scalars(select(SystemSetting).where(SystemSetting.key.in_(payload.values.keys()))).all()
    }
    missing = set(payload.values) - set(rows)
    if missing:
        raise HTTPException(status_code=400, detail=f"Unknown setting: {', '.join(sorted(missing))}.")
    try:
        for key, value in payload.values.items():
            rows[key].value = _validate_value(key, value)
            rows[key].updated_by = admin.id
            rows[key].updated_at = utcnow()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    db.commit()
    detection_engine.invalidate_config()
    items = db.scalars(select(SystemSetting).order_by(SystemSetting.category, SystemSetting.key)).all()
    return SettingsResponse(items=[SettingOut.model_validate(item) for item in items])


@router.get("/application")
def application_info(_user: CurrentUser) -> dict:
    capabilities = capture_capabilities()
    return {
        "name": settings.app_name,
        "version": "1.0.0",
        "environment": settings.environment,
        "organization": "CyberXecure SOC",
        "capture": capabilities,
        "nmap_available": bool(shutil.which(settings.nmap_path)),
        "scanner_allowlist": settings.scanner_network_list,
        "ai_configured": bool(settings.ai_api_url and settings.ai_api_key),
        "external_ip_intel_configured": bool(settings.ip_intel_api_url),
        "privacy": (
            "Only packet metadata is stored. Payloads, credentials and authentication tokens "
            "are never captured or stored by CyberXecure."
        ),
        "generated_at": utcnow().isoformat() + "Z",
    }
