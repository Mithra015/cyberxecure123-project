"""Network monitoring schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class InterfaceOut(BaseModel):
    name: str
    description: str
    ipv4: str | None = None
    mac: str | None = None
    is_up: bool = False
    is_loopback: bool = False
    source: str = "system"


class MonitoringStartRequest(BaseModel):
    mode: Literal["live", "simulation"]
    interface: str | None = None
    scenario: Literal[
        "mixed", "normal", "port_scan", "dns_anomaly", "brute_force", "traffic_spike"
    ] = "mixed"
    intensity: Literal["low", "medium", "high"] = "medium"
    confirmed_authorized: bool = Field(
        default=False,
        description="The operator confirms they are authorized to capture on this interface.",
    )


class MonitoringStatusOut(BaseModel):
    running: bool
    mode: Literal["live", "simulation"] | None = None
    interface: str | None = None
    started_at: datetime | None = None
    scenario: str | None = None
    packets_captured: int = 0
    last_error: str | None = None
    capture_available: bool = False
    capture_backend: str = "unavailable"
    npcap_available: bool = False
    live_supported: bool = False


class PacketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_id: str
    timestamp: datetime
    source_ip: str
    destination_ip: str
    source_port: int | None = None
    destination_port: int | None = None
    protocol: str
    packet_size: int
    direction: str
    status: str
    tcp_flags: str | None = None
    source_mode: str
    interface: str | None = None
    info: str | None = None


class SimulationEventRequest(BaseModel):
    scenario: Literal[
        "port_scan", "dns_anomaly", "brute_force", "traffic_spike", "suspicious_connection"
    ] = "port_scan"
    confirmed_simulation: bool = True
