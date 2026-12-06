"""Network scanner and settings schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ScanStartRequest(BaseModel):
    target: str = Field(min_length=3, max_length=255)
    scan_type: Literal["quick", "services", "custom"] = "quick"
    authorized_confirmed: bool = Field(
        default=False, description="Explicit confirmation of authorization to scan."
    )
    ports: list[int] | None = None


class ScanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    target: str
    scan_type: str
    status: str
    method: str
    authorized_confirmed: bool
    hosts_found: int
    open_ports: int
    results: list | None = None
    error: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime


class SettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    key: str
    value: str
    category: str
    description: str
    updated_at: datetime


class SettingsResponse(BaseModel):
    items: list[SettingOut]


class SettingsPatch(BaseModel):
    values: dict[str, str]
