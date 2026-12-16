from __future__ import annotations

from uuid import UUID
from datetime import date, datetime, timezone
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator


class ImageBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    file_name: str
    object_key: str
    content_type: str | None = None
    captured_at: AwareDatetime | None = None
    timestamp_source: Literal['received', 'device', 'user'] = 'received'
    capture_event_id: str | None = Field(default=None, min_length=1, max_length=100)

class ImageCreate(ImageBase):
    @model_validator(mode='after')
    def validate_capture(self):
        if self.timestamp_source != 'received' and not self.captured_at:
            raise ValueError('Cần thời điểm chụp')
        if self.captured_at and self.captured_at > datetime.now(timezone.utc):
            raise ValueError('Thời điểm chụp không được ở tương lai')
        return self


class ImageRead(ImageBase):
    id: UUID
    created_at: datetime
    device_id: UUID | None = None
    camera_day: date | None = None


class ImagePredictionRead(BaseModel):
    state: Literal['pending', 'running', 'retry', 'failed', 'completed', 'not_analyzed']
    received_at: datetime
    captured_at: datetime | None
    batch_id: UUID | None = None
    model_version: str | None = None
    larvae_count: int | None = None
    prepupae_count: int | None = None
    detected_total: int | None = None
    quality_flags: list[str] = Field(default_factory=list)
    batch_report: dict | None = None
