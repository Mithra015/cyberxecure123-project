"""Overview dashboard endpoints backed entirely by SQLite data."""

from typing import Literal

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession
from app.core.time import iso_utc, utcnow
from app.models import NetworkEvent, SecurityAlert, Threat
from app.services.analytics import (
    alert_open_count,
    attack_distribution,
    overview_counts,
    protocol_distribution,
    recent_threats,
    security_score,
    source_counts,
    threat_distribution,
    traffic_series,
    traffic_totals,
    trend_snapshot,
)
from app.services.monitoring import monitoring_manager

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])
Source = Literal["all", "live", "simulation"]


@router.get("/summary")
def summary(db: DbSession, _user: CurrentUser, source: Source = "all") -> dict:
    counts = overview_counts(db, source)
    threats = int(
        db.scalar(
            select(func.count(Threat.id)).where(
                Threat.source_mode == source if source != "all" else True
            )
        )
        or 0
    )
    critical_alerts = alert_open_count(db, source, "critical")
    score = security_score(db, source)
    trend = trend_snapshot(db, source)
    return {
        "total_packets": counts["packets"],
        "total_connections": counts["connections"],
        "threats_detected": threats,
        "critical_alerts": critical_alerts,
        "blocked_connections": counts["blocked"],
        "security_score": score["score"] if score["available"] else None,
        "security_score_available": score["available"],
        "security_score_calculation": score["calculation"],
        "trend": trend,
        "source_filter": source,
        "mode_breakdown": {
            "packets": source_counts(db, NetworkEvent),
            "threats": source_counts(db, Threat),
            "alerts": source_counts(db, SecurityAlert),
        },
        "monitoring": monitoring_manager.status(),
        "generated_at": iso_utc(utcnow()),
    }


@router.get("/traffic")
def traffic(
    db: DbSession,
    _user: CurrentUser,
    source: Source = "all",
    minutes: int = Query(default=60, ge=5, le=1440),
) -> dict:
    series = traffic_series(db, minutes, source)
    totals = traffic_totals(db, minutes, source)
    inbound = sum(point["inbound_bytes"] for point in series)
    outbound = sum(point["outbound_bytes"] for point in series)
    return {
        "minutes": minutes,
        "source_filter": source,
        "series": series,
        "total_bytes": totals["total_bytes"],
        "total_packets": totals["total_packets"],
        "inbound_bytes": inbound,
        "outbound_bytes": outbound,
        "average_bandwidth_bps": round(
            (totals["total_bytes"] * 8) / max(minutes * 60, 1), 2
        ),
        "current_bandwidth_bps": round(
            ((series[-1]["inbound_bytes"] + series[-1]["outbound_bytes"]) * 8) / 60, 2
        )
        if series
        else 0,
        "generated_at": iso_utc(utcnow()),
    }


@router.get("/threats")
def threats(
    db: DbSession,
    _user: CurrentUser,
    source: Source = "all",
    minutes: int = Query(default=1440, ge=5, le=43200),
) -> dict:
    since = utcnow().replace(microsecond=0)
    from datetime import timedelta

    since = since - timedelta(minutes=minutes)
    severity = threat_distribution(db, source, since)
    categories = attack_distribution(db, source, since)
    protocols = protocol_distribution(db, source, minutes)
    source_rows = db.execute(
        select(Threat.source_ip, func.count(Threat.id))
        .where(Threat.timestamp >= since)
        .group_by(Threat.source_ip)
        .order_by(func.count(Threat.id).desc())
        .limit(6)
    ).all()
    return {
        "minutes": minutes,
        "source_filter": source,
        "severity": severity,
        "categories": categories,
        "protocols": protocols,
        "top_sources": [{"ip": ip, "count": int(count)} for ip, count in source_rows],
        "recent_events": recent_threats(db, source, 10),
        "generated_at": iso_utc(utcnow()),
    }
