"""Persist packet metadata and run it through the detection engine."""

import logging
import uuid

from sqlalchemy.orm import Session

from app.core.time import utcnow
from app.detection import detection_engine
from app.models import NetworkEvent, Threat, TrafficRecord
from app.services.serializers import alert_data, packet_data, threat_data
from app.websocket.manager import realtime_manager

logger = logging.getLogger(__name__)


def record_packet(
    db: Session,
    *,
    source_ip: str,
    destination_ip: str,
    protocol: str,
    source_port: int | None,
    destination_port: int | None,
    packet_size: int,
    direction: str,
    source_mode: str,
    interface: str | None,
    tcp_flags: str | None = None,
    info: str | None = None,
) -> tuple[NetworkEvent | None, list[Threat]]:
    """Store metadata, broadcast it, and evaluate detection rules."""
    mode = "simulation" if source_mode == "simulation" else "live"
    timestamp = utcnow()
    event = NetworkEvent(
        event_id=str(uuid.uuid4()),
        timestamp=timestamp,
        source_ip=source_ip,
        destination_ip=destination_ip,
        source_port=source_port,
        destination_port=destination_port,
        protocol=protocol,
        packet_size=packet_size,
        direction=direction,
        status="allowed",
        tcp_flags=tcp_flags,
        source_mode=mode,
        interface=interface,
        info=info,
    )
    traffic = TrafficRecord(
        timestamp=timestamp,
        source_ip=source_ip,
        destination_ip=destination_ip,
        protocol=protocol,
        source_port=source_port,
        destination_port=destination_port,
        bytes=packet_size,
        packets=1,
        direction=direction,
        source_mode=mode,
        interface=interface,
    )
    db.add(event)
    db.add(traffic)
    try:
        db.commit()
        db.refresh(event)
    except Exception:
        db.rollback()
        logger.exception("Failed to store packet metadata")
        return None, []

    realtime_manager.broadcast({"type": "packet", "data": packet_data(event)})

    packet = {
        "source_ip": source_ip,
        "destination_ip": destination_ip,
        "protocol": protocol,
        "source_port": source_port,
        "destination_port": destination_port,
        "packet_size": packet_size,
        "tcp_flags": tcp_flags,
    }
    threats, alerts = detection_engine.analyze(db, packet, mode)
    for threat in threats:
        realtime_manager.broadcast({"type": "threat", "data": threat_data(threat)})
    for alert in alerts:
        realtime_manager.broadcast({"type": "alert", "data": alert_data(alert)})

    return event, threats
