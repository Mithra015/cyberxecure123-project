"""Incident response models."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.database.base import Base


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    severity: Mapped[str] = mapped_column(String(16), nullable=False, default="medium", index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="new", index=True)
    source_ip: Mapped[str | None] = mapped_column(String(45), nullable=True, index=True)
    source_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="live")
    alert_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("security_alerts.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    assigned_to: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow, nullable=False
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    alert: Mapped["SecurityAlert | None"] = relationship(
        "SecurityAlert", back_populates="incident", foreign_keys=[alert_id]
    )
    activities: Mapped[list["IncidentActivity"]] = relationship(
        "IncidentActivity",
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="IncidentActivity.created_at",
    )
    assignee: Mapped["User | None"] = relationship(
        "User", foreign_keys=[assigned_to]
    )
    creator: Mapped["User | None"] = relationship("User", foreign_keys=[created_by])

    @property
    def assignee_name(self) -> str | None:
        return self.assignee.full_name if self.assignee else None

    @property
    def creator_name(self) -> str | None:
        return self.creator.full_name if self.creator else None

    __table_args__ = (Index("ix_incidents_mode_time", "source_mode", "created_at"),)


class IncidentActivity(Base):
    __tablename__ = "incident_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    incident_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(50), nullable=False)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    incident: Mapped[Incident] = relationship("Incident", back_populates="activities")
    user: Mapped["User | None"] = relationship("User", foreign_keys=[user_id])

    @property
    def user_name(self) -> str | None:
        return self.user.full_name if self.user else None


from app.models.security import SecurityAlert  # noqa: E402
from app.models.user import User  # noqa: E402
