"""Threat detections, security alerts and analyst notes."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.database.base import Base


class Threat(Base):
    """A rule-based suspicious activity detection. Not a confirmed attack."""

    __tablename__ = "threats"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    source_ip: Mapped[str] = mapped_column(String(45), nullable=False, index=True)
    destination_ip: Mapped[str] = mapped_column(String(45), nullable=True, index=True)
    protocol: Mapped[str] = mapped_column(String(16), nullable=False, default="TCP")
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    recommendation: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="open", index=True)
    source_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="live", index=True)
    rule_id: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    event_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    alert: Mapped["SecurityAlert | None"] = relationship(
        "SecurityAlert", back_populates="threat", uselist=False
    )

    @property
    def alert_id(self) -> int | None:
        return self.alert.id if self.alert else None

    __table_args__ = (
        Index("ix_threats_mode_time", "source_mode", "timestamp"),
        Index("ix_threats_severity_time", "severity", "timestamp"),
    )


class SecurityAlert(Base):
    __tablename__ = "security_alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    threat_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("threats.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    source_ip: Mapped[str] = mapped_column(String(45), nullable=False, index=True)
    destination_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)
    protocol: Mapped[str] = mapped_column(String(16), nullable=False, default="TCP")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="new", index=True)
    source_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="live", index=True)
    acknowledged_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    resolved_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow, nullable=False
    )

    threat: Mapped[Threat] = relationship("Threat", back_populates="alert")
    notes: Mapped[list["AlertNote"]] = relationship(
        "AlertNote",
        back_populates="alert",
        cascade="all, delete-orphan",
        order_by="AlertNote.created_at",
    )
    incident: Mapped["Incident | None"] = relationship(
        "Incident", back_populates="alert", uselist=False
    )

    @property
    def incident_id(self) -> int | None:
        return self.incident.id if self.incident else None

    @property
    def threat_reason(self) -> str | None:
        return self.threat.reason if self.threat else None

    @property
    def recommendation(self) -> str | None:
        return self.threat.recommendation if self.threat else None

    @property
    def confidence(self) -> float | None:
        return self.threat.confidence if self.threat else None

    @property
    def risk_score(self) -> int | None:
        return self.threat.risk_score if self.threat else None

    __table_args__ = (
        Index("ix_alerts_source_status", "source_mode", "status"),
        Index("ix_alerts_severity_time", "severity", "created_at"),
    )


class AlertNote(Base):
    __tablename__ = "alert_notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    alert_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("security_alerts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    note: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    alert: Mapped[SecurityAlert] = relationship("SecurityAlert", back_populates="notes")
    user: Mapped["User | None"] = relationship("User", foreign_keys=[user_id])

    @property
    def user_name(self) -> str | None:
        return self.user.full_name if self.user else None


# Imported for type checking only to avoid circular import at runtime.
from app.models.incident import Incident  # noqa: E402  (resolved by SQLAlchemy registry)
from app.models.user import User  # noqa: E402
