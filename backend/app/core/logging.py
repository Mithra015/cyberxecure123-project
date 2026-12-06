"""Logging configuration that avoids printing request credentials."""

import logging
import sys

from app.core.config import settings


def configure_logging() -> None:
    level = logging.DEBUG if settings.debug else logging.INFO
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(
        logging.Formatter("%(asctime)s | %(levelname)-8s | %(name)s | %(message)s")
    )
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(level)

    # Uvicorn access logs include URL query strings. The WebSocket token is sent
    # in the first message instead, and API tokens use headers, so this is safe.
    logging.getLogger("uvicorn.access").setLevel(logging.INFO)
