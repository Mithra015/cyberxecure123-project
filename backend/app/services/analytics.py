"""Query helpers for dashboard, traffic and analytics endpoints."""

from datetime import datetime, timedelta
from typing import Any, Literal

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.time import iso_utc, utcnow
from app.models import NetworkEvent, SecurityAlert, Threat, TrafficRecord

SourceFilter = Literal["all", "live", "simulation"]


def apply_source(query: Select, model, source: str) -> Select:
    if source in {"live", "simulation"}:
        return query.where(model.source_mode == source)
    return query


def source_counts(db: Session, model) -> dict[str, int]:
    rows = db.execute(select(model.source_mode, func.count()).group_by(model.source_mode)).all()
    result = {"live": 0, "simulation": 0}
    for mode, count in rows:
        result[mode] = count
    return result


def percent_change(current: int | float, previous: int | float) -> float | None:
    if previous == 0:
        return None
    return round(((current - previous) / previous) * 100, 1)


def traffic_series(db: Session, minutes: int, source: str) -> list[dict[str, Any]]:
    """Minute buckets for the requested window, including empty minutes."""
    now = utcnow().replace(second=0, microsecond=0)
    start = now - timedelta(minutes=minutes - 1)
    query = (
        select(
            func.strftime("%Y-%m-%dT%H:%M:00", TrafficRecord.timestamp).label("bucket"),
            TrafficRecord.direction,
            func.coalesce(func.sum(TrafficRecord.bytes), 0),
            func.coalesce(func.sum(TrafficRecord.packets), 0),
        )
        .where(TrafficRecord.timestamp >= start)
        .group_by("bucket", TrafficRecord.direction)
    )
    query = apply_source(query, TrafficRecord, source)
    rows = db.execute(query).all()
    buckets: dict[str, dict[str, int]] = {}
    for bucket, direction, byte_count, packet_count in rows:
        item = buckets.setdefault(
            bucket,
            {"inbound_bytes": 0, "outbound_bytes": 0, "inbound_packets": 0, "outbound_packets": 0},
        )
        if direction == "inbound":
            item["inbound_bytes"] += int(byte_count or 0)
            item["inbound_packets"] += int(packet_count or 0)
        else:
            item["outbound_bytes"] += int(byte_count or 0)
            item["outbound_packets"] += int(packet_count or 0)

    series: list[dict[str, Any]] = []
    for index in range(minutes):
        moment = start + timedelta(minutes=index)
        key = moment.strftime("%Y-%m-%dT%H:%M:00")
        item = buckets.get(key, {})
        inbound_bytes = item.get("inbound_bytes", 0)
        outbound_bytes = item.get("outbound_bytes", 0)
        series.append(
            {
                "timestamp": key + "Z",
                "inbound_bytes": inbound_bytes,
                "outbound_bytes": outbound_bytes,
                "inbound_packets": item.get("inbound_packets", 0),
                "outbound_packets": item.get("outbound_packets", 0),
                "total_bytes": inbound_bytes + outbound_bytes,
            }
        )
    return series


def traffic_series_between(
    db: Session, start: datetime, end: datetime, source: str
) -> list[dict[str, Any]]:
    """Series for an explicit custom range, bucketed by minute or hour."""
    span = end - start
    use_hourly = span > timedelta(hours=6)
    fmt = "%Y-%m-%dT%H:00:00" if use_hourly else "%Y-%m-%dT%H:%M:00"
    step = timedelta(hours=1) if use_hourly else timedelta(minutes=1)
    bucket_start = start.replace(minute=0, second=0, microsecond=0) if use_hourly else start.replace(second=0, microsecond=0)
    query = (
        select(
            func.strftime(fmt, TrafficRecord.timestamp).label("bucket"),
            TrafficRecord.direction,
            func.coalesce(func.sum(TrafficRecord.bytes), 0),
            func.coalesce(func.sum(TrafficRecord.packets), 0),
        )
        .where(TrafficRecord.timestamp >= start, TrafficRecord.timestamp <= end)
        .group_by("bucket", TrafficRecord.direction)
    )
    rows = db.execute(apply_source(query, TrafficRecord, source)).all()
    buckets: dict[str, dict[str, int]] = {}
    for bucket, direction, byte_count, packet_count in rows:
        item = buckets.setdefault(
            bucket,
            {"inbound_bytes": 0, "outbound_bytes": 0, "inbound_packets": 0, "outbound_packets": 0},
        )
        if direction == "inbound":
            item["inbound_bytes"] += int(byte_count or 0)
            item["inbound_packets"] += int(packet_count or 0)
        else:
            item["outbound_bytes"] += int(byte_count or 0)
            item["outbound_packets"] += int(packet_count or 0)

    series: list[dict[str, Any]] = []
    cursor = bucket_start
    guard = 0
    while cursor <= end and guard < 5000:
        key = cursor.strftime(fmt)
        item = buckets.get(key, {})
        inbound_bytes = item.get("inbound_bytes", 0)
        outbound_bytes = item.get("outbound_bytes", 0)
        series.append(
            {
                "timestamp": key + "Z",
                "inbound_bytes": inbound_bytes,
                "outbound_bytes": outbound_bytes,
                "inbound_packets": item.get("inbound_packets", 0),
                "outbound_packets": item.get("outbound_packets", 0),
                "total_bytes": inbound_bytes + outbound_bytes,
            }
        )
        cursor += step
        guard += 1
    return series


def traffic_totals_between(db: Session, start: datetime, end: datetime, source: str) -> dict[str, int]:
    query = select(
        func.coalesce(func.sum(TrafficRecord.bytes), 0),
        func.coalesce(func.sum(TrafficRecord.packets), 0),
    ).where(TrafficRecord.timestamp >= start, TrafficRecord.timestamp <= end)
    query = apply_source(query, TrafficRecord, source)
    total_bytes, total_packets = db.execute(query).one()
    return {"total_bytes": int(total_bytes), "total_packets": int(total_packets)}


def traffic_totals(db: Session, minutes: int, source: str) -> dict[str, int]:
    start = utcnow() - timedelta(minutes=minutes)
    query = select(
        func.coalesce(func.sum(TrafficRecord.bytes), 0),
        func.coalesce(func.sum(TrafficRecord.packets), 0),
    ).where(TrafficRecord.timestamp >= start)
    query = apply_source(query, TrafficRecord, source)
    total_bytes, total_packets = db.execute(query).one()
    return {"total_bytes": int(total_bytes), "total_packets": int(total_packets)}


def overview_counts(db: Session, source: str) -> dict[str, int]:
    packets = db.scalar(apply_source(select(func.count(NetworkEvent.id)), NetworkEvent, source)) or 0
    flow_subquery = select(
        NetworkEvent.source_ip,
        NetworkEvent.destination_ip,
        NetworkEvent.destination_port,
        NetworkEvent.protocol,
    ).distinct()
    flow_subquery = apply_source(flow_subquery, NetworkEvent, source).subquery()
    connections = db.scalar(select(func.count()).select_from(flow_subquery)) or 0
    blocked = (
        db.scalar(
            apply_source(
                select(func.count(NetworkEvent.id)).where(NetworkEvent.status == "blocked"),
                NetworkEvent,
                source,
            )
        )
        or 0
    )
    return {"packets": int(packets), "connections": int(connections), "blocked": int(blocked)}


def security_score(db: Session, source: str) -> dict[str, Any]:
    since = utcnow() - timedelta(hours=24)
    severity_rows = db.execute(
        apply_source(
            select(Threat.severity, func.count(Threat.id))
            .where(Threat.timestamp >= since)
            .where(Threat.status.notin_(["resolved", "false_positive"]))
            .group_by(Threat.severity),
            Threat,
            source,
        )
    ).all()
    counts = {severity: int(count) for severity, count in severity_rows}
    total_threats = db.scalar(apply_source(select(func.count(Threat.id)), Threat, source)) or 0
    total_events = db.scalar(apply_source(select(func.count(NetworkEvent.id)), NetworkEvent, source)) or 0
    penalty = (
        counts.get("critical", 0) * 18
        + counts.get("high", 0) * 10
        + counts.get("medium", 0) * 5
        + counts.get("low", 0) * 2
    )
    available = total_events > 0 or total_threats > 0
    return {
        "score": max(0, 100 - min(100, penalty)) if available else 100,
        "available": available,
        "open_by_severity": counts,
        "calculation": "100 minus weighted unresolved indicators from the last 24 hours (capped at 0).",
    }


def alert_open_count(db: Session, source: str, severity: str | None = None) -> int:
    query = select(func.count(SecurityAlert.id)).where(
        SecurityAlert.status.notin_(["resolved", "dismissed"])
    )
    if severity:
        query = query.where(SecurityAlert.severity == severity)
    return int(db.scalar(apply_source(query, SecurityAlert, source)) or 0)


def threat_distribution(db: Session, source: str, since: datetime | None = None) -> dict[str, int]:
    query = select(Threat.severity, func.count(Threat.id)).group_by(Threat.severity)
    if since is not None:
        query = query.where(Threat.timestamp >= since)
    rows = db.execute(apply_source(query, Threat, source)).all()
    result = {"critical": 0, "high": 0, "medium": 0, "low": 0, "informational": 0}
    for severity, count in rows:
        result[severity] = int(count)
    return result


def attack_distribution(db: Session, source: str, since: datetime | None = None) -> list[dict]:
    query = select(Threat.category, func.count(Threat.id)).group_by(Threat.category)
    if since is not None:
        query = query.where(Threat.timestamp >= since)
    rows = db.execute(apply_source(query, Threat, source).order_by(func.count(Threat.id).desc())).all()
    return [{"name": category, "value": int(count)} for category, count in rows]


def protocol_distribution(db: Session, source: str, minutes: int = 1440) -> list[dict]:
    since = utcnow() - timedelta(minutes=minutes)
    query = (
        select(
            TrafficRecord.protocol,
            func.count(TrafficRecord.id),
            func.coalesce(func.sum(TrafficRecord.bytes), 0),
        )
        .where(TrafficRecord.timestamp >= since)
        .group_by(TrafficRecord.protocol)
        .order_by(func.count(TrafficRecord.id).desc())
    )
    rows = db.execute(apply_source(query, TrafficRecord, source)).all()
    return [
        {"name": protocol, "value": int(count), "bytes": int(byte_count)}
        for protocol, count, byte_count in rows
    ]


def trend_snapshot(db: Session, source: str) -> dict[str, Any]:
    now = utcnow()
    current_start = now - timedelta(hours=24)
    previous_start = now - timedelta(hours=48)

    def count_between(model, time_column, start, end) -> int:
        query = select(func.count()).select_from(model).where(
            time_column >= start, time_column < end
        )
        return int(db.scalar(apply_source(query, model, source)) or 0)

    current_packets = count_between(NetworkEvent, NetworkEvent.timestamp, current_start, now)
    previous_packets = count_between(NetworkEvent, NetworkEvent.timestamp, previous_start, current_start)
    current_threats = count_between(Threat, Threat.timestamp, current_start, now)
    previous_threats = count_between(Threat, Threat.timestamp, previous_start, current_start)
    current_alerts = count_between(SecurityAlert, SecurityAlert.created_at, current_start, now)
    previous_alerts = count_between(SecurityAlert, SecurityAlert.created_at, previous_start, current_start)
    return {
        "packets": {
            "current": current_packets,
            "previous": previous_packets,
            "change_percent": percent_change(current_packets, previous_packets),
        },
        "threats": {
            "current": current_threats,
            "previous": previous_threats,
            "change_percent": percent_change(current_threats, previous_threats),
        },
        "alerts": {
            "current": current_alerts,
            "previous": previous_alerts,
            "change_percent": percent_change(current_alerts, previous_alerts),
        },
    }


def threat_timeline(db: Session, days: int, source: str) -> list[dict]:
    since = (utcnow() - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    query = (
        select(
            func.strftime("%Y-%m-%d", Threat.timestamp),
            func.count(Threat.id),
        )
        .where(Threat.timestamp >= since)
        .group_by(func.strftime("%Y-%m-%d", Threat.timestamp))
    )
    rows = dict(db.execute(apply_source(query, Threat, source)).all())
    result = []
    for index in range(days):
        day = (since + timedelta(days=index)).strftime("%Y-%m-%d")
        result.append({"date": day, "threats": int(rows.get(day, 0))})
    return result


def recent_threats(db: Session, source: str, limit: int = 10) -> list[dict]:
    query = (
        select(Threat)
        .order_by(Threat.timestamp.desc())
        .limit(limit)
    )
    threats = db.scalars(apply_source(query, Threat, source)).all()
    return [
        {
            "id": threat.id,
            "timestamp": iso_utc(threat.timestamp),
            "source_ip": threat.source_ip,
            "destination_ip": threat.destination_ip,
            "protocol": threat.protocol,
            "event_type": threat.category,
            "severity": threat.severity,
            "status": threat.status,
            "source_mode": threat.source_mode,
            "alert_id": threat.alert_id,
            "risk_score": threat.risk_score,
        }
        for threat in threats
    ]
