"""Import all models so SQLAlchemy registers the complete metadata."""

from app.models.incident import Incident, IncidentActivity
from app.models.monitoring import NetworkEvent, TrafficRecord
from app.models.scanner import NetworkScan
from app.models.security import AlertNote, SecurityAlert, Threat
from app.models.settings import SystemSetting
from app.models.user import User

__all__ = [
    "User",
    "NetworkEvent",
    "TrafficRecord",
    "Threat",
    "SecurityAlert",
    "AlertNote",
    "Incident",
    "IncidentActivity",
    "NetworkScan",
    "SystemSetting",
]
