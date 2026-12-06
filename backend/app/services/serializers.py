"""Serialization helpers shared by REST and WebSocket responses."""

from app.models import NetworkEvent, SecurityAlert, Threat
from app.schemas.monitoring import PacketOut
from app.schemas.security import AlertOut, IncidentOut, ThreatOut


def packet_data(event: NetworkEvent) -> dict:
    return PacketOut.model_validate(event).model_dump(mode="json")


def threat_data(threat: Threat) -> dict:
    return ThreatOut.model_validate(threat).model_dump(mode="json")


def alert_data(alert: SecurityAlert) -> dict:
    return AlertOut.model_validate(alert).model_dump(mode="json")


def incident_data(incident) -> dict:
    return IncidentOut.model_validate(incident).model_dump(mode="json")
