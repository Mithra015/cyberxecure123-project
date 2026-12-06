"""WebSocket connection registry with safe broadcast support.

The capture worker calls ``broadcast`` from a background thread. The manager
schedules delivery on the FastAPI event loop and drops clients that cannot keep
up, preventing one slow dashboard from blocking monitoring.
"""

import asyncio
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone

from fastapi import WebSocket

logger = logging.getLogger(__name__)


@dataclass
class Client:
    websocket: WebSocket
    user_id: int
    username: str
    role: str
    connected_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class RealtimeManager:
    def __init__(self) -> None:
        self._clients: dict[WebSocket, Client] = {}
        self._loop: asyncio.AbstractEventLoop | None = None
        self._lock = asyncio.Lock()

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    @property
    def connection_count(self) -> int:
        return len(self._clients)

    async def register(self, websocket: WebSocket, user) -> None:
        async with self._lock:
            self._clients[websocket] = Client(
                websocket=websocket,
                user_id=user.id,
                username=user.username,
                role=user.role,
            )

    async def unregister(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._clients.pop(websocket, None)

    async def broadcast_async(self, payload: dict) -> None:
        if not self._clients:
            return
        stale: list[WebSocket] = []
        for websocket, client in list(self._clients.items()):
            try:
                await asyncio.wait_for(websocket.send_json(payload), timeout=2.0)
            except Exception:
                stale.append(websocket)
                logger.debug("Dropping stale WebSocket client %s", client.username)
        for websocket in stale:
            await self.unregister(websocket)

    def broadcast(self, payload: dict) -> None:
        """Thread-safe fire-and-forget broadcast."""
        if not self._clients:
            return
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            running = asyncio.get_running_loop()
        except RuntimeError:
            running = None

        if running is loop:
            loop.create_task(self.broadcast_async(payload))
        else:
            asyncio.run_coroutine_threadsafe(self.broadcast_async(payload), loop)


realtime_manager = RealtimeManager()
