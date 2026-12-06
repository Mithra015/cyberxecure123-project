"""Network monitoring, interface discovery and simulation endpoints."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select

from app.api.deps import AnalystUser, CurrentUser, DbSession
from app.models import NetworkEvent
from app.schemas.common import Page
from app.schemas.monitoring import (
    InterfaceOut,
    MonitoringStartRequest,
    MonitoringStatusOut,
    PacketOut,
    SimulationEventRequest,
)
from app.services.monitoring import monitoring_manager

router = APIRouter(prefix="/monitoring", tags=["Network Monitoring"])
Source = Literal["all", "live", "simulation"]


@router.get("/interfaces", response_model=list[InterfaceOut])
def interfaces(_user: CurrentUser) -> list[dict]:
    return monitoring_manager.interfaces()


@router.get("/status", response_model=MonitoringStatusOut)
def status(_user: CurrentUser) -> dict:
    return monitoring_manager.status()


@router.post("/start", response_model=MonitoringStatusOut)
async def start(payload: MonitoringStartRequest, user: AnalystUser) -> dict:
    if payload.mode == "live":
        if not payload.confirmed_authorized:
            raise HTTPException(
                status_code=400,
                detail=(
                    "You must confirm that you are authorized to capture traffic on the "
                    "selected interface before live monitoring can start."
                ),
            )
        if not payload.interface:
            raise HTTPException(status_code=422, detail="Select a network interface.")
    try:
        return await monitoring_manager.start(
            mode=payload.mode,
            interface=payload.interface,
            scenario=payload.scenario,
            intensity=payload.intensity,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/stop", response_model=MonitoringStatusOut)
async def stop(_user: AnalystUser) -> dict:
    return await monitoring_manager.stop()


@router.get("/packets", response_model=Page[PacketOut])
def packets(
    db: DbSession,
    _user: CurrentUser,
    source: Source = "all",
    protocol: str | None = None,
    search: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0, le=100000),
) -> Page[PacketOut]:
    query = select(NetworkEvent)
    count_query = select(func.count(NetworkEvent.id))
    if source in {"live", "simulation"}:
        query = query.where(NetworkEvent.source_mode == source)
        count_query = count_query.where(NetworkEvent.source_mode == source)
    if protocol:
        query = query.where(NetworkEvent.protocol == protocol.upper())
        count_query = count_query.where(NetworkEvent.protocol == protocol.upper())
    if search:
        pattern = f"%{search.strip()}%"
        query = query.where(
            NetworkEvent.source_ip.ilike(pattern)
            | NetworkEvent.destination_ip.ilike(pattern)
            | NetworkEvent.info.ilike(pattern)
        )
        count_query = count_query.where(
            NetworkEvent.source_ip.ilike(pattern)
            | NetworkEvent.destination_ip.ilike(pattern)
            | NetworkEvent.info.ilike(pattern)
        )
    total = int(db.scalar(count_query) or 0)
    events = db.scalars(
        query.order_by(NetworkEvent.timestamp.desc()).offset(offset).limit(limit)
    ).all()
    return Page(
        items=[PacketOut.model_validate(event) for event in events],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("/simulate")
async def simulate(payload: SimulationEventRequest, _user: AnalystUser) -> dict:
    if not payload.confirmed_simulation:
        raise HTTPException(status_code=400, detail="Simulation must be explicitly confirmed.")
    result = await monitoring_manager.generate_burst(payload.scenario)
    return {
        **result,
        "notice": (
            "Synthetic metadata only. No packets were transmitted and no real system was targeted."
        ),
    }
