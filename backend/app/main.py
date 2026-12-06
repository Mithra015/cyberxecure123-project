"""CyberXecure FastAPI application entry point."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select
from starlette.middleware.base import BaseHTTPMiddleware

from app import __version__
from app.api import ai, alerts, auth, dashboard, incidents, ip_intel, monitoring, reports, scanner
from app.api import search as search_api
from app.api import settings as settings_api
from app.api import threats, traffic, users, ws
from app.core.config import FRONTEND_DIST, settings
from app.core.logging import configure_logging
from app.core.time import iso_utc, utcnow
from app.database import SessionLocal, init_database
from app.database.seed import seed_database
from app.models import NetworkEvent, SecurityAlert, Threat, TrafficRecord
from app.services.monitoring import monitoring_manager
from app.services.scanner import recover_interrupted_scans
from app.websocket.manager import realtime_manager

configure_logging()
logger = logging.getLogger(__name__)


async def _traffic_stats_loop() -> None:
    """Broadcast a lightweight aggregate every five seconds."""
    while True:
        try:
            await asyncio.sleep(5)
            since = utcnow() - timedelta(minutes=1)
            db = SessionLocal()
            try:
                packets = int(
                    db.scalar(
                        select(func.count(NetworkEvent.id)).where(NetworkEvent.timestamp >= since)
                    )
                    or 0
                )
                bytes_count = int(
                    db.scalar(
                        select(func.coalesce(func.sum(TrafficRecord.bytes), 0)).where(
                            TrafficRecord.timestamp >= since
                        )
                    )
                    or 0
                )
                threats = int(
                    db.scalar(
                        select(func.count(Threat.id)).where(Threat.timestamp >= since)
                    )
                    or 0
                )
                alerts = int(
                    db.scalar(
                        select(func.count(SecurityAlert.id)).where(
                            SecurityAlert.created_at >= since
                        )
                    )
                    or 0
                )
            finally:
                db.close()
            realtime_manager.broadcast(
                {
                    "type": "traffic_stats",
                    "data": {
                        "window_seconds": 60,
                        "packets": packets,
                        "bytes": bytes_count,
                        "threats": threats,
                        "alerts": alerts,
                        "monitoring": monitoring_manager.status(),
                        "generated_at": iso_utc(utcnow()),
                    },
                }
            )
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Traffic statistics broadcast failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_database()
    db = SessionLocal()
    try:
        seed_database(db)
        recover_interrupted_scans(db)
    finally:
        db.close()
    loop = asyncio.get_running_loop()
    monitoring_manager.bind_loop(loop)
    realtime_manager.bind_loop(loop)
    stats_task = asyncio.create_task(_traffic_stats_loop())
    logger.info("CyberXecure backend started (environment=%s)", settings.environment)
    yield
    stats_task.cancel()
    try:
        await stats_task
    except asyncio.CancelledError:
        pass
    await monitoring_manager.stop(silent=True)
    logger.info("CyberXecure backend stopped")


app = FastAPI(
    title="CyberXecure API",
    description=(
        "Real-Time Cyber Threat Detection and Monitoring Platform. "
        "Rule-based indicators are not confirmed attacks."
    ),
    version=__version__,
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
    expose_headers=["Content-Disposition", "X-Content-Type-Options"],
)
if settings.trusted_host_list and "*" not in settings.trusted_host_list:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_host_list)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        if not settings.debug:
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                "font-src 'self' data:; script-src 'self'; connect-src 'self' ws: wss:; "
                "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
            )
        return response


app.add_middleware(SecurityHeadersMiddleware)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred. Check the backend logs."},
    )


api_prefix = settings.api_prefix
app.include_router(auth.router, prefix=api_prefix)
app.include_router(users.router, prefix=api_prefix)
app.include_router(dashboard.router, prefix=api_prefix)
app.include_router(monitoring.router, prefix=api_prefix)
app.include_router(threats.router, prefix=api_prefix)
app.include_router(alerts.router, prefix=api_prefix)
app.include_router(incidents.router, prefix=api_prefix)
app.include_router(traffic.router, prefix=api_prefix)
app.include_router(ip_intel.router, prefix=api_prefix)
app.include_router(scanner.router, prefix=api_prefix)
app.include_router(reports.router, prefix=api_prefix)
app.include_router(settings_api.router, prefix=api_prefix)
app.include_router(search_api.router, prefix=api_prefix)
app.include_router(ai.router, prefix=api_prefix)
app.include_router(ws.router)


@app.get(f"{api_prefix}/health", tags=["System"])
def health() -> dict:
    db = SessionLocal()
    try:
        db.execute(select(1))
        database = "connected"
    except Exception:
        database = "unavailable"
    finally:
        db.close()
    return {
        "status": "operational" if database == "connected" else "degraded",
        "service": "CyberXecure API",
        "version": __version__,
        "database": database,
        "monitoring": monitoring_manager.status(),
        "server_time": iso_utc(utcnow()),
    }


if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/", include_in_schema=False)
    def serve_index():
        return FileResponse(FRONTEND_DIST / "index.html")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith(("api/", "ws/")):
            return JSONResponse(status_code=404, content={"detail": "Not found"})
        candidate = FRONTEND_DIST / full_path
        if candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")

else:

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {
            "name": "CyberXecure API",
            "version": __version__,
            "message": "Frontend build not found. Run the Vite dev server or build the frontend.",
            "docs": "/api/docs",
        }
