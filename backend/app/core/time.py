"""Consistent UTC timestamps for storage and JSON responses."""

from datetime import datetime, timezone


def utcnow() -> datetime:
    """Return a naive UTC datetime, which SQLite stores consistently."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso_utc(value: datetime | None) -> str | None:
    """Serialize a stored UTC datetime with an explicit Z suffix."""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
