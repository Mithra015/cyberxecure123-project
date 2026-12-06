"""Authenticated real-time monitoring WebSocket."""

import asyncio
import logging
from urllib.parse import urlparse

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.config import settings
from app.core.security import decode_access_token
from app.core.time import iso_utc, utcnow
from app.database import SessionLocal
from app.models import User
from app.services.monitoring import monitoring_manager
from app.websocket.manager import realtime_manager

router = APIRouter(tags=["Real-time"])
logger = logging.getLogger(__name__)


def _origin_allowed(websocket: WebSocket) -> bool:
    origin = websocket.headers.get("origin")
    if not origin:
        return True
    if origin in settings.cors_origin_list:
        return True
    host = websocket.headers.get("host", "")
    return bool(host and urlparse(origin).netloc == host)


@router.websocket("/ws/monitoring")
async def monitoring_socket(websocket: WebSocket) -> None:
    if not _origin_allowed(websocket):
        await websocket.close(code=4403, reason="Origin not allowed")
        return
    await websocket.accept()
    try:
        first_message = await asyncio.wait_for(websocket.receive_json(), timeout=10)
    except (asyncio.TimeoutError, WebSocketDisconnect, ValueError):
        await websocket.close(code=4408, reason="Authentication timeout")
        return
    if first_message.get("type") != "auth" or not isinstance(first_message.get("token"), str):
        await websocket.close(code=4401, reason="Authentication required")
        return

    try:
        payload = decode_access_token(first_message["token"])
        user_id = int(payload["sub"])
    except Exception:
        await websocket.close(code=4401, reason="Invalid authentication token")
        return

    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        if user is None or not user.is_active:
            await websocket.close(code=4401, reason="Account unavailable")
            return
        await realtime_manager.register(websocket, user)
        realtime_manager.bind_loop(asyncio.get_running_loop())
        await websocket.send_json(
            {
                "type": "connected",
                "data": {
                    "user": user.username,
                    "role": user.role,
                    "server_time": iso_utc(utcnow()),
                    "monitoring": monitoring_manager.status(),
                },
            }
        )
        while True:
            message = await websocket.receive_json()
            message_type = message.get("type")
            if message_type == "ping":
                await websocket.send_json(
                    {"type": "pong", "data": {"server_time": iso_utc(utcnow())}}
                )
            elif message_type == "status":
                await websocket.send_json(
                    {"type": "monitoring_status", "data": monitoring_manager.status()}
                )
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.debug("WebSocket closed after an unexpected error", exc_info=True)
    finally:
        await realtime_manager.unregister(websocket)
        db.close()
