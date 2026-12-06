"""Packet metadata and traffic record models."""

from datetime import datetime

from sqlalchemy import DateTime, Float, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.time import utcnow
from app.database.base import Base


class NetworkEvent(Base):
    """Metadata about a single observed packet. Payloads are never stored."""

    __tablename__ = "network_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_id: Mapped[str] = mapped_column(String(36), unique=True, nullable=False, index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    source_ip: Mapped[str] = mapped_column(String(45), nullable=False, index=True)
    destination_ip: Mapped[str] = mapped_column(String(45), nullable=False, index=True)
    source_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    destination_port: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    protocol: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    packet_size: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    direction: Mapped[str] = mapped_column(String(16), nullable=False, default="unknown")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="allowed", index=True)
    tcp_flags: Mapped[str | None] = mapped_column(String(40), nullable=True)
    source_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="live", index=True)
    interface: Mapped[str | None] = mapped_column(String(255), nullable=True)
    info: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    __table_args__ = (
        Index("ix_network_events_mode_time", "source_mode", "timestamp"),
        Index("ix_network_events_flow", "source_ip", "destination_ip", "destination_port"),
    )


class TrafficRecord(Base):
    """Per-packet byte accounting used for bandwidth and protocol charts."""

    __tablename__ = "traffic_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    source_ip: Mapped[str] = mapped_column(String(45), nullable=False, index=True)
    destination_ip: Mapped[str] = mapped_column(String(45), nullable=False, index=True)
    protocol: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    source_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    destination_port: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    bytes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    packets: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    direction: Mapped[str] = mapped_column(String(16), nullable=False, default="unknown")
    source_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="live", index=True)
    interface: Mapped[str | None] = mapped_column(String(255), nullable=True)
    duration_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    __table_args__ = (
        Index("ix_traffic_mode_time", "source_mode", "timestamp"),
        Index("ix_traffic_protocol_time", "protocol", "timestamp"),
    )
