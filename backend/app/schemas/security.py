"""Threat, alert and incident schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Severity = Literal["critical", "high", "medium", "low", "informational"]
AlertStatus = Literal["new", "acknowledged", "investigating", "resolved", "dismissed"]


class ThreatOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    timestamp: datetime
    source_ip: str
    destination_ip: str | None = None
    protocol: str
    category: str
    severity: str
    confidence: float
    risk_score: int
    reason: str
    recommendation: str
    status: str
    source_mode: str
    rule_id: str
    event_count: int
    is_verified: bool
    details: dict | None = None
    alert_id: int | None = None


class AlertNoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    alert_id: int
    user_id: int | None = None
    user_name: str | None = None
    note: str
    created_at: datetime


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    threat_id: str
    title: str
    description: str
    severity: str
    category: str
    source_ip: str
    destination_ip: str | None = None
    protocol: str
    status: str
    source_mode: str
    acknowledged_at: datetime | None = None
    resolved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    notes: list[AlertNoteOut] = []
    threat_reason: str | None = None
    recommendation: str | None = None
    confidence: float | None = None
    risk_score: int | None = None
    incident_id: int | None = None


class AlertUpdate(BaseModel):
    status: AlertStatus


class NoteCreate(BaseModel):
    note: str = Field(min_length=2, max_length=4000)


class ThreatUpdate(BaseModel):
    status: Literal["open", "investigating", "acknowledged", "resolved", "false_positive"]


class IncidentCreate(BaseModel):
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(default="", max_length=10000)
    severity: Severity = "medium"
    source_ip: str | None = Field(default=None, max_length=45)
    alert_id: int | None = None
    assigned_to: int | None = None


class IncidentUpdate(BaseModel):
    status: Literal["new", "investigating", "contained", "resolved"] | None = None
    severity: Severity | None = None
    description: str | None = Field(default=None, max_length=10000)
    assigned_to: int | None = None
    note: str | None = Field(default=None, max_length=4000)
    action: str | None = Field(default=None, max_length=120)


class IncidentActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: int
    user_id: int | None = None
    user_name: str | None = None
    action: str
    notes: str
    created_at: datetime


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    severity: str
    status: str
    source_ip: str | None = None
    source_mode: str
    alert_id: int | None = None
    assigned_to: int | None = None
    assignee_name: str | None = None
    creator_name: str | None = None
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None = None
    activities: list[IncidentActivityOut] = []
