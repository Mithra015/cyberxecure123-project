"""IP intelligence from local CyberXecure data and optional external provider."""

import ipaddress
import logging
import socket
from datetime import datetime, timezone

import httpx
import psutil
from fastapi import APIRouter, HTTPException
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession
from app.core.config import settings
from app.core.time import iso_utc, utcnow
from app.models import Incident, NetworkEvent, SecurityAlert, Threat

router = APIRouter(prefix="/ip", tags=["IP Intelligence"])
logger = logging.getLogger(__name__)


def _interface_for_ip(address: str) -> tuple[str | None, str | None]:
    """Find a configured local interface subnet containing the address."""
    target = ipaddress.ip_address(address)
    for name, addresses in psutil.net_if_addrs().items():
        for item in addresses:
            if item.family != socket.AF_INET or not item.netmask:
                continue
            try:
                network = ipaddress.ip_network(f"{item.address}/{item.netmask}", strict=False)
            except ValueError:
                continue
            if target.version == 4 and target in network and target != ipaddress.ip_address(item.address):
                return name, str(network)
    return None, None


def _local_classification(address: str) -> dict:
    ip = ipaddress.ip_address(address)
    if ip.is_unspecified:
        category = "Unspecified"
    elif ip.is_loopback:
        category = "Loopback"
    elif ip.is_link_local:
        category = "Link-local"
    elif ip.is_multicast:
        category = "Multicast"
    elif ip.is_reserved:
        category = "Reserved"
    elif ip.is_private:
        category = "Private"
    elif ip.is_global:
        category = "Public"
    else:
        category = "Special-purpose"
    iface, network = _interface_for_ip(address) if ip.version == 4 else (None, None)
    return {
        "version": ip.version,
        "is_private": ip.is_private,
        "is_global": ip.is_global,
        "is_loopback": ip.is_loopback,
        "is_link_local": ip.is_link_local,
        "is_multicast": ip.is_multicast,
        "is_reserved": ip.is_reserved,
        "category": category,
        "associated_interface": iface,
        "associated_network": network,
        "network_note": (
            "Network membership was matched from a local interface configuration."
            if network
            else "No matching local interface subnet was found. Remote network ownership is not inferred."
        ),
    }


def _external_intelligence(address: str, is_public: bool) -> dict:
    if not settings.ip_intel_api_url:
        return {
            "available": False,
            "configured": False,
            "reason": "No external IP intelligence provider is configured.",
            "country": None,
            "organization": None,
            "asn": None,
        }
    if not is_public:
        return {
            "available": False,
            "configured": True,
            "reason": "External lookups are skipped for private or special-purpose addresses.",
            "country": None,
            "organization": None,
            "asn": None,
        }
    url = settings.ip_intel_api_url.replace("{ip}", address)
    headers = {}
    if settings.ip_intel_api_key:
        headers["Authorization"] = f"Bearer {settings.ip_intel_api_key}"
    try:
        with httpx.Client(timeout=6.0) as client:
            response = client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
        return {
            "available": True,
            "configured": True,
            "reason": None,
            "country": data.get("country") or data.get("country_name"),
            "organization": data.get("org") or data.get("organization"),
            "asn": data.get("asn") or data.get("as"),
            "raw_provider": "configured external provider",
        }
    except Exception as exc:
        logger.warning("External IP intelligence lookup failed: %s", type(exc).__name__)
        return {
            "available": False,
            "configured": True,
            "reason": "The configured external provider could not be reached.",
            "country": None,
            "organization": None,
            "asn": None,
        }


@router.get("/{address}")
def ip_intelligence(address: str, db: DbSession, _user: CurrentUser) -> dict:
    try:
        parsed = ipaddress.ip_address(address.strip())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Enter a valid IPv4 or IPv6 address.") from exc
    normalized = str(parsed)

    event_filters = or_(
        NetworkEvent.source_ip == normalized,
        NetworkEvent.destination_ip == normalized,
    )
    event_count = int(db.scalar(select(func.count(NetworkEvent.id)).where(event_filters)) or 0)
    packet_bytes = int(
        db.scalar(select(func.coalesce(func.sum(NetworkEvent.packet_size), 0)).where(event_filters))
        or 0
    )
    threat_filters = or_(
        Threat.source_ip == normalized, Threat.destination_ip == normalized
    )
    threats = db.scalars(
        select(Threat)
        .where(threat_filters)
        .order_by(Threat.timestamp.desc())
        .limit(20)
    ).all()
    threat_count = int(db.scalar(select(func.count(Threat.id)).where(threat_filters)) or 0)
    alert_count = int(
        db.scalar(
            select(func.count(SecurityAlert.id)).where(
                or_(
                    SecurityAlert.source_ip == normalized,
                    SecurityAlert.destination_ip == normalized,
                )
            )
        )
        or 0
    )
    incident_count = int(
        db.scalar(select(func.count(Incident.id)).where(Incident.source_ip == normalized)) or 0
    )
    first_seen = db.scalar(select(func.min(NetworkEvent.timestamp)).where(event_filters))
    last_seen = db.scalar(select(func.max(NetworkEvent.timestamp)).where(event_filters))
    mode_rows = db.execute(
        select(NetworkEvent.source_mode, func.count(NetworkEvent.id))
        .where(event_filters)
        .group_by(NetworkEvent.source_mode)
    ).all()

    top_ports = db.execute(
        select(
            NetworkEvent.destination_port,
            NetworkEvent.protocol,
            func.count(NetworkEvent.id),
        )
        .where(event_filters, NetworkEvent.destination_port.is_not(None))
        .group_by(NetworkEvent.destination_port, NetworkEvent.protocol)
        .order_by(func.count(NetworkEvent.id).desc())
        .limit(8)
    ).all()
    recent_events = db.scalars(
        select(NetworkEvent).where(event_filters).order_by(NetworkEvent.timestamp.desc()).limit(15)
    ).all()
    related_alerts = db.scalars(
        select(SecurityAlert)
        .where(
            or_(
                SecurityAlert.source_ip == normalized,
                SecurityAlert.destination_ip == normalized,
            )
        )
        .order_by(SecurityAlert.created_at.desc())
        .limit(10)
    ).all()

    max_risk = max((threat.risk_score for threat in threats), default=0)
    if max_risk >= 80:
        risk_band = "critical"
    elif max_risk >= 60:
        risk_band = "high"
    elif max_risk >= 35:
        risk_band = "medium"
    elif max_risk > 0:
        risk_band = "low"
    else:
        risk_band = "none"

    classification = _local_classification(normalized)
    external = _external_intelligence(normalized, classification["is_global"])

    now = utcnow()
    return {
        "address": normalized,
        "classification": classification,
        "external_intelligence": external,
        "reverse_dns": None,
        "reverse_dns_note": "Reverse DNS is not queried by default to avoid leaking analyst lookups.",
        "activity": {
            "event_count": event_count,
            "bytes_observed": packet_bytes,
            "threat_count": threat_count,
            "alert_count": alert_count,
            "incident_count": incident_count,
            "first_seen": iso_utc(first_seen),
            "last_seen": iso_utc(last_seen),
            "source_modes": {mode: int(count) for mode, count in mode_rows},
            "top_ports": [
                {"port": int(port), "protocol": protocol, "count": int(count)}
                for port, protocol, count in top_ports
            ],
        },
        "risk": {
            "score": max_risk,
            "band": risk_band,
            "basis": "Highest risk score among matching CyberXecure indicators.",
        },
        "threats": [
            {
                "id": item.id,
                "timestamp": iso_utc(item.timestamp),
                "category": item.category,
                "severity": item.severity,
                "source_ip": item.source_ip,
                "destination_ip": item.destination_ip,
                "confidence": item.confidence,
                "risk_score": item.risk_score,
                "source_mode": item.source_mode,
            }
            for item in threats
        ],
        "alerts": [
            {
                "id": item.id,
                "title": item.title,
                "severity": item.severity,
                "status": item.status,
                "created_at": iso_utc(item.created_at),
                "source_mode": item.source_mode,
            }
            for item in related_alerts
        ],
        "recent_events": [
            {
                "timestamp": iso_utc(item.timestamp),
                "source_ip": item.source_ip,
                "destination_ip": item.destination_ip,
                "protocol": item.protocol,
                "destination_port": item.destination_port,
                "source_mode": item.source_mode,
            }
            for item in recent_events
        ],
        "generated_at": iso_utc(now),
    }
