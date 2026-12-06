"""Security alert management and analyst notes."""

from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, or_, select

from app.api.deps import AnalystUser, CurrentUser, DbSession
from app.core.time import iso_utc, utcnow
from app.models import AlertNote, SecurityAlert, Threat
from app.schemas.common import Page
from app.schemas.security import AlertNoteOut, AlertOut, AlertUpdate, NoteCreate

router = APIRouter(prefix="/alerts", tags=["Security Alerts"])
Source = Literal["all", "live", "simulation"]

STATUS_TO_THREAT = {
    "new": "open",
    "acknowledged": "acknowledged",
    "investigating": "investigating",
    "resolved": "resolved",
    "dismissed": "false_positive",
}


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


@router.get("/statistics")
def statistics(db: DbSession, _user: CurrentUser, source: Source = "all") -> dict:
    base = []
    if source in {"live", "simulation"}:
        base.append(SecurityAlert.source_mode == source)
    status_rows = db.execute(
        select(SecurityAlert.status, func.count(SecurityAlert.id))
        .where(*base)
        .group_by(SecurityAlert.status)
    ).all()
    severity_rows = db.execute(
        select(SecurityAlert.severity, func.count(SecurityAlert.id))
        .where(*base, SecurityAlert.status.notin_(["resolved", "dismissed"]))
        .group_by(SecurityAlert.severity)
    ).all()
    last_24h = utcnow() - timedelta(hours=24)
    notify_count = int(
        db.scalar(
            select(func.count(SecurityAlert.id)).where(
                *base,
                SecurityAlert.severity.in_(["critical", "high"]),
                SecurityAlert.status == "new",
                SecurityAlert.created_at >= last_24h,
            )
        )
        or 0
    )
    return {
        "statuses": {status: int(count) for status, count in status_rows},
        "open_by_severity": {severity: int(count) for severity, count in severity_rows},
        "new_high_priority_24h": notify_count,
        "source_filter": source,
        "generated_at": iso_utc(utcnow()),
    }


@router.get("", response_model=Page[AlertOut])
def list_alerts(
    db: DbSession,
    _user: CurrentUser,
    source: Source = "all",
    severity: str | None = None,
    status: str | None = None,
    category: str | None = None,
    search: str | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=100000),
) -> Page[AlertOut]:
    query = select(SecurityAlert)
    count_query = select(func.count(SecurityAlert.id))
    filters = []
    if source in {"live", "simulation"}:
        filters.append(SecurityAlert.source_mode == source)
    if severity:
        filters.append(SecurityAlert.severity == severity.lower())
    if status:
        filters.append(SecurityAlert.status == status.lower())
    if category:
        filters.append(SecurityAlert.category == category)
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                SecurityAlert.source_ip.ilike(pattern),
                SecurityAlert.destination_ip.ilike(pattern),
                SecurityAlert.title.ilike(pattern),
                SecurityAlert.category.ilike(pattern),
            )
        )
    if start:
        filters.append(SecurityAlert.created_at >= _as_utc(start))
    if end:
        filters.append(SecurityAlert.created_at <= _as_utc(end))
    if filters:
        query = query.where(*filters)
        count_query = count_query.where(*filters)
    total = int(db.scalar(count_query) or 0)
    alerts = db.scalars(
        query.order_by(SecurityAlert.created_at.desc()).offset(offset).limit(limit)
    ).all()
    return Page(
        items=[AlertOut.model_validate(alert) for alert in alerts],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{alert_id}", response_model=AlertOut)
def detail(alert_id: int, db: DbSession, _user: CurrentUser) -> SecurityAlert:
    alert = db.get(SecurityAlert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Security alert not found.")
    return alert


@router.patch("/{alert_id}", response_model=AlertOut)
def update_alert(
    alert_id: int, payload: AlertUpdate, db: DbSession, user: AnalystUser
) -> SecurityAlert:
    alert = db.get(SecurityAlert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Security alert not found.")

    now = utcnow()
    alert.status = payload.status
    if payload.status == "acknowledged" and alert.acknowledged_at is None:
        alert.acknowledged_by = user.id
        alert.acknowledged_at = now
    elif payload.status in {"resolved", "dismissed"}:
        alert.resolved_by = user.id
        alert.resolved_at = now
    elif payload.status in {"new", "investigating", "acknowledged"} and alert.resolved_at:
        alert.resolved_by = None
        alert.resolved_at = None

    if alert.threat:
        alert.threat.status = STATUS_TO_THREAT.get(payload.status, alert.threat.status)

    db.commit()
    db.refresh(alert)
    return alert


@router.post("/{alert_id}/notes", response_model=AlertNoteOut, status_code=201)
def add_note(
    alert_id: int, payload: NoteCreate, db: DbSession, user: AnalystUser
) -> AlertNote:
    alert = db.get(SecurityAlert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Security alert not found.")
    note = AlertNote(alert_id=alert.id, user_id=user.id, note=payload.note.strip())
    db.add(note)
    alert.updated_at = utcnow()
    db.commit()
    db.refresh(note)
    return note
