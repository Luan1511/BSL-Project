from datetime import datetime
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


class WasteStatusRead(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "device_id": "f25e8f4b-46e0-446d-9491-d15bb308493e",
                "is_full": True,
                "status_message": "Rác đầy!",
                "visibility_percent": "3.5%",
                "visibility_ratio": 0.035,
                "last_checked_at": "2026-08-01T10:00:00Z",
                "image_id": "b680ce94-ed94-4c44-bff8-b8dc6aed1217",
            }
        },
    )

    device_id: UUID
    is_full: bool
    status_message: str
    visibility_percent: str | None = None
    visibility_ratio: float | None = None
    last_checked_at: datetime | None = None
    image_id: UUID | None = None
