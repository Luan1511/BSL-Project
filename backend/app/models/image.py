from __future__ import annotations

from datetime import date, datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, String, UniqueConstraint, false
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Image(Base):
    """Stored image metadata."""

    __tablename__ = "images"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    device_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("devices.id"), nullable=True)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    object_key: Mapped[str] = mapped_column(String(500), nullable=False)
    content_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    captured_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    timestamp_source: Mapped[str] = mapped_column(String(30), default='received', server_default='received', nullable=False)
    capture_event_id: Mapped[str | None] = mapped_column(String(100))
    analysis_requested: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    camera_day: Mapped[date | None] = mapped_column(Date)
    camera_digest: Mapped[str | None] = mapped_column(String(64))
    camera_source_key: Mapped[str | None] = mapped_column(String(500))
    __table_args__ = (UniqueConstraint('device_id', 'camera_day', name='uq_camera_device_day'),)
