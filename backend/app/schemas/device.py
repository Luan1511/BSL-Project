from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class DeviceBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    device_id: str
    firmware_version: str | None = None
    secret_hash: str | None = None
    location: str | None = None
    name: str | None = None
    lat: float | None = Field(default=None, ge=-90.0, le=90.0, description="Latitude (-90 to 90)")
    long: float | None = Field(default=None, ge=-180.0, le=180.0, description="Longitude (-180 to 180)")
    is_active: bool = True


class DeviceCreate(DeviceBase):
    pass


class DeviceUpdate(BaseModel):
    """All fields optional — only provided fields will be updated (PATCH semantics)."""

    model_config = ConfigDict(from_attributes=True)

    name: str | None = None
    location: str | None = None
    lat: float | None = Field(default=None, ge=-90.0, le=90.0, description="Latitude (-90 to 90)")
    long: float | None = Field(default=None, ge=-180.0, le=180.0, description="Longitude (-180 to 180)")
    firmware_version: str | None = None
    is_active: bool | None = None


class DeviceRead(DeviceBase):
    id: UUID
