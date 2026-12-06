"""Traffic analysis endpoints with time-range filtering."""

from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession
from app.core.time import iso_utc, utcnow
from app.models import TrafficRecord
from app.services.analytics import (
    apply_source,
    protocol_distribution,
    traffic_series,
    traffic_series_between,
    traffic_totals,
    traffic_totals_between,
)
from app.services.monitoring import monitoring_manager

router = APIRouter(prefix="/traffic", tags=["Traffic Analysis"])
Source = Literal["all", "live", "simulation"]


def _normalize_custom(start: datetime, end: datetime) -> tuple[datetime, datetime]:
    if start.tzinfo is not None:
        start = start.astimezone(timezone.utc).replace(tzinfo=None)
    if end.tzinfo is not None:
        end = end.astimezone(timezone.utc).replace(tzinfo=None)
    if end <= start:
        raise HTTPException(status_code=422, detail="End time must be after start time.")
    if end - start > timedelta(days=31):
        raise HTTPException(status_code=422, detail="Custom range is limited to 31 days.")
    return start, end


@router.get("/analysis")
def analysis(
    db: DbSession,
    _user: CurrentUser,
    source: Source = "all",
    minutes: int = Query(default=60, ge=5, le=43200),
    start: datetime | None = None,
    end: datetime | None = None,
) -> dict:
    custom = start is not None and end is not None
    if (start is None) != (end is None):
        raise HTTPException(status_code=422, detail="Provide both start and end for a custom range.")
    if custom:
        range_start, range_end = _normalize_custom(start, end)
        series = traffic_series_between(db, range_start, range_end, source)
        totals = traffic_totals_between(db, range_start, range_end, source)
    else:
        range_end = utcnow()
        range_start = range_end - timedelta(minutes=minutes)
        series = traffic_series(db, minutes, source)
        totals = traffic_totals(db, minutes, source)

    inbound = sum(item["inbound_bytes"] for item in series)
    outbound = sum(item["outbound_bytes"] for item in series)

    source_query = (
        select(
            TrafficRecord.source_ip,
            func.count(TrafficRecord.id),
            func.coalesce(func.sum(TrafficRecord.bytes), 0),
        )
        .where(TrafficRecord.timestamp >= range_start, TrafficRecord.timestamp <= range_end)
        .group_by(TrafficRecord.source_ip)
        .order_by(func.count(TrafficRecord.id).desc())
        .limit(8)
    )
    destination_query = (
        select(
            TrafficRecord.destination_ip,
            func.count(TrafficRecord.id),
            func.coalesce(func.sum(TrafficRecord.bytes), 0),
        )
        .where(TrafficRecord.timestamp >= range_start, TrafficRecord.timestamp <= range_end)
        .group_by(TrafficRecord.destination_ip)
        .order_by(func.count(TrafficRecord.id).desc())
        .limit(8)
    )
    port_query = (
        select(
            TrafficRecord.destination_port,
            TrafficRecord.protocol,
            func.count(TrafficRecord.id),
        )
        .where(
            TrafficRecord.timestamp >= range_start,
            TrafficRecord.timestamp <= range_end,
            TrafficRecord.destination_port.is_not(None),
        )
        .group_by(TrafficRecord.destination_port, TrafficRecord.protocol)
        .order_by(func.count(TrafficRecord.id).desc())
        .limit(10)
    )
    flow_query = (
        select(
            TrafficRecord.source_ip,
            TrafficRecord.destination_ip,
            TrafficRecord.destination_port,
            TrafficRecord.protocol,
            func.count(TrafficRecord.id),
        )
        .where(TrafficRecord.timestamp >= range_start, TrafficRecord.timestamp <= range_end)
        .group_by(
            TrafficRecord.source_ip,
            TrafficRecord.destination_ip,
            TrafficRecord.destination_port,
            TrafficRecord.protocol,
        )
        .order_by(func.count(TrafficRecord.id).desc())
        .limit(10)
    )

    source_rows = db.execute(apply_source(source_query, TrafficRecord, source)).all()
    destination_rows = db.execute(apply_source(destination_query, TrafficRecord, source)).all()
    port_rows = db.execute(apply_source(port_query, TrafficRecord, source)).all()
    flow_rows = db.execute(apply_source(flow_query, TrafficRecord, source)).all()

    if custom:
        protocols = db.execute(
            apply_source(
                select(
                    TrafficRecord.protocol,
                    func.count(TrafficRecord.id),
                    func.coalesce(func.sum(TrafficRecord.bytes), 0),
                )
                .where(TrafficRecord.timestamp >= range_start, TrafficRecord.timestamp <= range_end)
                .group_by(TrafficRecord.protocol)
                .order_by(func.count(TrafficRecord.id).desc()),
                TrafficRecord,
                source,
            )
        ).all()
        protocol_data = [
            {"name": protocol, "value": int(count), "bytes": int(byte_count)}
            for protocol, count, byte_count in protocols
        ]
    else:
        protocol_data = protocol_distribution(db, source, minutes)

    seconds = max((range_end - range_start).total_seconds(), 1)
    return {
        "source_filter": source,
        "range": {
            "start": iso_utc(range_start),
            "end": iso_utc(range_end),
            "minutes": minutes if not custom else round(seconds / 60),
            "custom": custom,
        },
        "series": series,
        "total_bytes": totals["total_bytes"],
        "total_packets": totals["total_packets"],
        "inbound_bytes": inbound,
        "outbound_bytes": outbound,
        "average_bandwidth_bps": round((totals["total_bytes"] * 8) / seconds, 2),
        "protocols": protocol_data,
        "top_sources": [
            {"ip": ip, "packets": int(count), "bytes": int(byte_count)}
            for ip, count, byte_count in source_rows
        ],
        "top_destinations": [
            {"ip": ip, "packets": int(count), "bytes": int(byte_count)}
            for ip, count, byte_count in destination_rows
        ],
        "top_ports": [
            {"port": int(port), "protocol": protocol, "packets": int(count)}
            for port, protocol, count in port_rows
        ],
        "top_flows": [
            {
                "source_ip": src,
                "destination_ip": dst,
                "destination_port": port,
                "protocol": protocol,
                "packets": int(count),
            }
            for src, dst, port, protocol, count in flow_rows
        ],
        "monitoring": monitoring_manager.status(),
        "generated_at": iso_utc(utcnow()),
    }
