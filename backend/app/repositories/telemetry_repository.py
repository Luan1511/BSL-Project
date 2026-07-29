from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.telemetry import Telemetry


class TelemetryRepository:
    """Repository for telemetry persistence."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_by_device(self, device_id: UUID) -> list[Telemetry]:
        result = await self.session.execute(select(Telemetry).where(Telemetry.device_id == device_id).order_by(Telemetry.timestamp.desc()))
        return list(result.scalars().all())

    async def create(self, telemetry: Telemetry) -> Telemetry:
        self.session.add(telemetry)
        await self.session.commit()
        await self.session.refresh(telemetry)
        return telemetry
