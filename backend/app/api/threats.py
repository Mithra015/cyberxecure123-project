"""Threat detection endpoints."""

from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, or_, select

from app.api.deps import AnalystUser, CurrentUser, DbSession
from app.core.time import iso_utc, utcnow
from app.models import SecurityAlert, Threat
from app.schemas.common import Page
from app.schemas.security import ThreatOut, ThreatUpdate
from app.services.analytics import (
    attack_distribution,
    protocol_distribution,
    threat_distribution,
    threat_timeline,
)

router = APIRouter(prefix="/threats", tags=["Threats"])
Source = Literal["all", "live", "simulation"]


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


@router.get("/statistics")
def statistics(
    db: DbSession,
    _user: CurrentUser,
    source: Source = "all",
    days: int = Query(default=7, ge=1, le=90),
) -> dict:
    since = utcnow() - timedelta(days=days)
    base_filters = [Threat.timestamp >= since]
    if source in {"live", "simulation"}:
        base_filters.append(Threat.source_mode == source)
    status_rows = db.execute(
        select(Threat.status, func.count(Threat.id))
        .where(*base_filters)
        .group_by(Threat.status)
    ).all()
    source_rows = db.execute(
        select(Threat.source_ip, func.count(Threat.id))
        .where(*base_filters)
        .group_by(Threat.source_ip)
        .order_by(func.count(Threat.id).desc())
        .limit(10)
    ).all()
    average_confidence = db.scalar(
        select(func.avg(Threat.confidence)).where(*base_filters)
    )
    return {
        "days": days,
        "source_filter": source,
        "total": int(
            db.scalar(select(func.count(Threat.id)).where(*base_filters)) or 0
        ),
        "severity": threat_distribution(db, source, since),
        "categories": attack_distribution(db, source, since),
        "protocols": protocol_distribution(db, source, min(days * 1440, 43200)),
        "statuses": {status: int(count) for status, count in status_rows},
        "top_sources": [{"ip": ip, "count": int(count)} for ip, count in source_rows],
        "timeline": threat_timeline(db, min(days, 30), source),
        "average_confidence": round(float(average_confidence or 0), 3),
        "generated_at": iso_utc(utcnow()),
    }


@router.get("", response_model=Page[ThreatOut])
def list_threats(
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
) -> Page[ThreatOut]:
    query = select(Threat)
    count_query = select(func.count(Threat.id))
    filters = []
    if source in {"live", "simulation"}:
        filters.append(Threat.source_mode == source)
    if severity:
        filters.append(Threat.severity == severity.lower())
    if status:
        filters.append(Threat.status == status.lower())
    if category:
        filters.append(Threat.category == category)
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                Threat.source_ip.ilike(pattern),
                Threat.destination_ip.ilike(pattern),
                Threat.category.ilike(pattern),
                Threat.reason.ilike(pattern),
            )
        )
    if start:
        filters.append(Threat.timestamp >= _as_utc(start))
    if end:
        filters.append(Threat.timestamp <= _as_utc(end))
    if filters:
        query = query.where(*filters)
        count_query = count_query.where(*filters)
    total = int(db.scalar(count_query) or 0)
    threats = db.scalars(
        query.order_by(Threat.timestamp.desc()).offset(offset).limit(limit)
    ).all()
    return Page(
        items=[ThreatOut.model_validate(item) for item in threats],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{threat_id}", response_model=ThreatOut)
def detail(threat_id: str, db: DbSession, _user: CurrentUser) -> Threat:
    threat = db.get(Threat, threat_id)
    if threat is None:
        raise HTTPException(status_code=404, detail="Threat indicator not found.")
    return threat


@router.patch("/{threat_id}", response_model=ThreatOut)
def update(threat_id: str, payload: ThreatUpdate, db: DbSession, user: AnalystUser) -> Threat:
    threat = db.get(Threat, threat_id)
    if threat is None:
        raise HTTPException(status_code=404, detail="Threat indicator not found.")
    threat.status = payload.status
    if threat.alert:
        threat.alert.status = {
            "open": "new",
            "investigating": "investigating",
            "acknowledged": "acknowledged",
            "resolved": "resolved",
            "false_positive": "dismissed",
        }.get(payload.status, threat.alert.status)
    db.commit()
    db.refresh(threat)
    return threat
