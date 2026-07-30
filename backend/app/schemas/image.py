from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ImageBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    file_name: str
    object_key: str
    content_type: str | None = None


class ImageCreate(ImageBase):
    pass


class ImageRead(ImageBase):
    id: UUID
    device_id: UUID | None = None
    waste_analysis: dict | None = None
