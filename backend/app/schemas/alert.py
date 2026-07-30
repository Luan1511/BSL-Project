from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AlertBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    severity: str = "info"
    message: str
    metadata_payload: dict | None = None


class AlertCreate(AlertBase):
    device_id: UUID | None = None


class AlertRead(AlertBase):
    id: UUID
    device_id: UUID | None = None
    created_at: datetime | None = None
