"""Persistent rearing records. Profiles and observations retain their original versions."""
from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import Base

def now():
    return datetime.now(timezone.utc)

class LifecycleProfile(Base):
    __tablename__ = 'lifecycle_profiles'
    version: Mapped[str] = mapped_column(String(80), primary_key=True)
    definition: Mapped[dict] = mapped_column(JSONB, nullable=False)

class DeviceAccess(Base):
    __tablename__ = 'device_access'
    device_id: Mapped[UUID] = mapped_column(ForeignKey('devices.id'), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id'), primary_key=True)
    permission: Mapped[str] = mapped_column(String(20), nullable=False)
    __table_args__ = (CheckConstraint("permission IN ('view','operate')"),)

class RearingBatch(Base):
    __tablename__ = 'rearing_batches'
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    device_id: Mapped[UUID] = mapped_column(ForeignKey('devices.id'), nullable=False, index=True)
    created_by: Mapped[UUID] = mapped_column(ForeignKey('users.id'), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    batch_number: Mapped[int] = mapped_column(Integer, nullable=False)
    initial_larvae_kg: Mapped[float | None] = mapped_column(Float)
    scale_profile: Mapped[dict | None] = mapped_column(JSONB)
    archived_scale: Mapped[dict | None] = mapped_column(JSONB)
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    age_at_loading_days: Mapped[float] = mapped_column(Float, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default='active', nullable=False)
    harvest_goal: Mapped[str] = mapped_column(String(30), nullable=False)
    lifecycle_profile_version: Mapped[str] = mapped_column(ForeignKey('lifecycle_profiles.version'), nullable=False)
    optimistic_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    inference_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    audit: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    __table_args__ = (
        Index('one_active_batch_per_device', 'device_id', unique=True, postgresql_where=text("status = 'active'")),
        UniqueConstraint('device_id', 'batch_number', name='uq_rearing_device_number'),
        CheckConstraint('age_at_loading_days >= 0 AND age_at_loading_days <= 41'),
        CheckConstraint("(status = 'active' AND ended_at IS NULL) OR (status = 'ended' AND ended_at >= loaded_at)"),
    )


class DeviceScaleProfile(Base):
    __tablename__ = 'device_scale_profiles'
    device_id: Mapped[UUID] = mapped_column(ForeignKey('devices.id'), primary_key=True)
    definition: Mapped[dict] = mapped_column(JSONB, nullable=False)

class BatchObservation(Base):
    __tablename__ = 'batch_observations'
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    batch_id: Mapped[UUID | None] = mapped_column(ForeignKey('rearing_batches.id'), index=True)
    image_id: Mapped[UUID] = mapped_column(ForeignKey('images.id', ondelete='SET NULL'), nullable=True)
    source: Mapped[str] = mapped_column(String(20), default='image', nullable=False)
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    state: Mapped[str] = mapped_column(String(30), default='pending', nullable=False)
    model_version: Mapped[str] = mapped_column(String(100), nullable=False)
    config_version: Mapped[str] = mapped_column(String(80), nullable=False)
    result: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    quality_flags: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    content_hash: Mapped[str | None] = mapped_column(String(64))
    __table_args__ = (UniqueConstraint('image_id', 'model_version', 'config_version'),)

class InferenceJob(Base):
    __tablename__ = 'inference_jobs'
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    observation_id: Mapped[UUID] = mapped_column(ForeignKey('batch_observations.id'), unique=True, nullable=False)
    state: Mapped[str] = mapped_column(String(30), default='pending', nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    retry_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, nullable=False)
    lease_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(String(2000))

class HarvestEvent(Base):
    __tablename__ = 'harvest_events'
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    batch_id: Mapped[UUID] = mapped_column(ForeignKey('rearing_batches.id'), nullable=False, index=True)
    goal: Mapped[str] = mapped_column(String(30), nullable=False)
    event_type: Mapped[str] = mapped_column(String(30), nullable=False)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    recorded_by: Mapped[UUID] = mapped_column(ForeignKey('users.id'), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(100), nullable=False)
    data: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    __table_args__ = (UniqueConstraint('batch_id', 'idempotency_key'),)
