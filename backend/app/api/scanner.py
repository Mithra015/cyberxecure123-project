"""Authorized network scanner endpoints."""

from fastapi import APIRouter, HTTPException, Query, Request
from sqlalchemy import func, select

from app.api.deps import AnalystUser, CurrentUser, DbSession
from app.core.security import rate_limiter
from app.models import NetworkScan
from app.schemas.common import Page
from app.schemas.scanner import ScanOut, ScanStartRequest
from app.services.scanner import start_scan

router = APIRouter(prefix="/scanner", tags=["Network Scanner"])


@router.post("/start", response_model=ScanOut, status_code=202)
def start(payload: ScanStartRequest, request: Request, db: DbSession, user: AnalystUser) -> NetworkScan:
    client = request.client.host if request.client else "unknown"
    rate_limiter.check(f"scanner:{client}", 3, 300)
    try:
        return start_scan(
            db,
            target=payload.target,
            scan_type=payload.scan_type,
            custom_ports=payload.ports,
            authorized_confirmed=payload.authorized_confirmed,
            user_id=user.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/results", response_model=Page[ScanOut])
def results(
    db: DbSession,
    _user: CurrentUser,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
) -> Page[ScanOut]:
    total = int(db.scalar(select(func.count(NetworkScan.id))) or 0)
    scans = db.scalars(
        select(NetworkScan).order_by(NetworkScan.created_at.desc()).offset(offset).limit(limit)
    ).all()
    return Page(
        items=[ScanOut.model_validate(scan) for scan in scans],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/results/{scan_id}", response_model=ScanOut)
def result(scan_id: str, db: DbSession, _user: CurrentUser) -> NetworkScan:
    scan = db.get(NetworkScan, scan_id)
    if scan is None:
        raise HTTPException(status_code=404, detail="Scan result not found.")
    return scan
