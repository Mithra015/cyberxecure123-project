"""Authorized network scan history."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.time import utcnow
from app.database.base import Base


class NetworkScan(Base):
    __tablename__ = "network_scans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    target: Mapped[str] = mapped_column(String(255), nullable=False)
    scan_type: Mapped[str] = mapped_column(String(40), nullable=False, default="quick")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    method: Mapped[str] = mapped_column(String(40), nullable=False, default="tcp_connect")
    authorized_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    hosts_found: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    open_ports: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    results: Mapped[list | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
