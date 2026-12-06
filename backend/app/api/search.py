"""Global search across indicators, alerts, incidents and IP references."""

from fastapi import APIRouter, Query
from sqlalchemy import or_, select

from app.api.deps import CurrentUser, DbSession
from app.core.time import iso_utc
from app.models import Incident, NetworkEvent, SecurityAlert, Threat

router = APIRouter(prefix="/search", tags=["Search"])


@router.get("")
def search(
    db: DbSession,
    _user: CurrentUser,
    q: str = Query(min_length=2, max_length=100),
) -> dict:
    pattern = f"%{q.strip()}%"
    threats = db.scalars(
        select(Threat)
        .where(
            or_(
                Threat.source_ip.ilike(pattern),
                Threat.destination_ip.ilike(pattern),
                Threat.category.ilike(pattern),
                Threat.reason.ilike(pattern),
            )
        )
        .order_by(Threat.timestamp.desc())
        .limit(5)
    ).all()
    alerts = db.scalars(
        select(SecurityAlert)
        .where(
            or_(
                SecurityAlert.source_ip.ilike(pattern),
                SecurityAlert.destination_ip.ilike(pattern),
                SecurityAlert.title.ilike(pattern),
                SecurityAlert.category.ilike(pattern),
            )
        )
        .order_by(SecurityAlert.created_at.desc())
        .limit(5)
    ).all()
    incidents = db.scalars(
        select(Incident)
        .where(
            or_(
                Incident.title.ilike(pattern),
                Incident.source_ip.ilike(pattern),
                Incident.description.ilike(pattern),
            )
        )
        .order_by(Incident.created_at.desc())
        .limit(5)
    ).all()
    ips = db.execute(
        select(NetworkEvent.source_ip)
        .where(NetworkEvent.source_ip.ilike(pattern))
        .group_by(NetworkEvent.source_ip)
        .limit(5)
    ).all()
    return {
        "query": q,
        "threats": [
            {
                "id": item.id,
                "label": item.category,
                "ip": item.source_ip,
                "severity": item.severity,
                "timestamp": iso_utc(item.timestamp),
            }
            for item in threats
        ],
        "alerts": [
            {
                "id": item.id,
                "label": item.title,
                "severity": item.severity,
                "status": item.status,
                "timestamp": iso_utc(item.created_at),
            }
            for item in alerts
        ],
        "incidents": [
            {
                "id": item.id,
                "label": item.title,
                "severity": item.severity,
                "status": item.status,
                "timestamp": iso_utc(item.created_at),
            }
            for item in incidents
        ],
        "ips": [ip for (ip,) in ips],
    }
