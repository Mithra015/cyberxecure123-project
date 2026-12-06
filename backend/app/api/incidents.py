"""Incident response lifecycle and activity history."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, or_, select

from app.api.deps import AnalystUser, CurrentUser, DbSession
from app.core.time import utcnow
from app.models import Incident, IncidentActivity, SecurityAlert, Threat, User
from app.schemas.common import Page
from app.schemas.security import IncidentCreate, IncidentOut, IncidentUpdate

router = APIRouter(prefix="/incidents", tags=["Incidents"])
Source = Literal["all", "live", "simulation", "manual"]

ALLOWED_TRANSITIONS = {
    "new": {"investigating"},
    "investigating": {"contained", "resolved"},
    "contained": {"resolved", "investigating"},
    "resolved": {"investigating"},
}


def _get_incident(db: DbSession, incident_id: int) -> Incident:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return incident


@router.get("", response_model=Page[IncidentOut])
def list_incidents(
    db: DbSession,
    _user: CurrentUser,
    source: Source = "all",
    status: str | None = None,
    severity: str | None = None,
    search: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=100000),
) -> Page[IncidentOut]:
    query = select(Incident)
    count_query = select(func.count(Incident.id))
    filters = []
    if source != "all":
        filters.append(Incident.source_mode == source)
    if status:
        filters.append(Incident.status == status.lower())
    if severity:
        filters.append(Incident.severity == severity.lower())
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                Incident.title.ilike(pattern),
                Incident.source_ip.ilike(pattern),
                Incident.description.ilike(pattern),
            )
        )
    if filters:
        query = query.where(*filters)
        count_query = count_query.where(*filters)
    total = int(db.scalar(count_query) or 0)
    incidents = db.scalars(
        query.order_by(Incident.created_at.desc()).offset(offset).limit(limit)
    ).all()
    return Page(
        items=[IncidentOut.model_validate(item) for item in incidents],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{incident_id}", response_model=IncidentOut)
def detail(incident_id: int, db: DbSession, _user: CurrentUser) -> Incident:
    return _get_incident(db, incident_id)


@router.post("", response_model=IncidentOut, status_code=201)
def create_incident(payload: IncidentCreate, db: DbSession, user: AnalystUser) -> Incident:
    alert = None
    source_mode = "manual"
    source_ip = payload.source_ip
    if payload.alert_id is not None:
        alert = db.get(SecurityAlert, payload.alert_id)
        if alert is None:
            raise HTTPException(status_code=404, detail="The selected alert does not exist.")
        existing = db.scalar(select(Incident.id).where(Incident.alert_id == alert.id))
        if existing:
            raise HTTPException(status_code=409, detail="An incident already exists for this alert.")
        source_mode = alert.source_mode
        source_ip = source_ip or alert.source_ip
    elif source_ip:
        threat = db.scalar(
            select(Threat)
            .where(Threat.source_ip == source_ip)
            .order_by(Threat.timestamp.desc())
            .limit(1)
        )
        if threat and threat.source_mode in {"live", "simulation"}:
            source_mode = threat.source_mode

    if payload.assigned_to is not None:
        assignee = db.get(User, payload.assigned_to)
        if assignee is None or not assignee.is_active:
            raise HTTPException(status_code=422, detail="The assigned user is unavailable.")

    incident = Incident(
        title=payload.title.strip(),
        description=payload.description.strip(),
        severity=payload.severity,
        status="new",
        source_ip=source_ip,
        source_mode=source_mode,
        alert_id=alert.id if alert else None,
        assigned_to=payload.assigned_to,
        created_by=user.id,
    )
    db.add(incident)
    db.flush()
    db.add(
        IncidentActivity(
            incident_id=incident.id,
            user_id=user.id,
            action="created",
            notes="Incident created by an analyst.",
        )
    )
    db.commit()
    db.refresh(incident)
    return incident


@router.patch("/{incident_id}", response_model=IncidentOut)
def update_incident(
    incident_id: int, payload: IncidentUpdate, db: DbSession, user: AnalystUser
) -> Incident:
    incident = _get_incident(db, incident_id)
    changes: list[str] = []
    fields_set = payload.model_fields_set

    if "status" in fields_set and payload.status and payload.status != incident.status:
        allowed = ALLOWED_TRANSITIONS.get(incident.status, set())
        if payload.status not in allowed:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid lifecycle transition: {incident.status} -> {payload.status}. "
                    f"Allowed next states: {', '.join(sorted(allowed)) or 'none'}."
                ),
            )
        incident.status = payload.status
        changes.append(f"status -> {payload.status}")
        if payload.status == "resolved":
            incident.resolved_at = utcnow()
        elif incident.status != "resolved":
            incident.resolved_at = None

    if "severity" in fields_set and payload.severity and payload.severity != incident.severity:
        incident.severity = payload.severity
        changes.append(f"severity -> {payload.severity}")
    if "description" in fields_set and payload.description is not None:
        incident.description = payload.description.strip()
        changes.append("description updated")
    if "assigned_to" in fields_set:
        if payload.assigned_to is None:
            incident.assigned_to = None
            changes.append("unassigned")
        else:
            assignee = db.get(User, payload.assigned_to)
            if assignee is None or not assignee.is_active:
                raise HTTPException(status_code=422, detail="The assigned user is unavailable.")
            incident.assigned_to = payload.assigned_to
            changes.append(f"assigned to {assignee.full_name}")

    note = (payload.note or "").strip()
    if changes or note:
        db.add(
            IncidentActivity(
                incident_id=incident.id,
                user_id=user.id,
                action=payload.action or ("status_update" if changes else "note"),
                notes=note or "; ".join(changes),
            )
        )
    if not changes and not note:
        raise HTTPException(status_code=400, detail="No incident changes were provided.")

    incident.updated_at = utcnow()
    db.commit()
    db.refresh(incident)
    return incident
