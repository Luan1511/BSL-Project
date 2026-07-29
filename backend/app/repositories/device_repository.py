from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.device import Device


class DeviceRepository:
    """Repository for device persistence."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self) -> list[Device]:
        result = await self.session.execute(select(Device).order_by(Device.created_at.desc()))
        return list(result.scalars().all())

    async def get_by_id(self, device_id: UUID) -> Device | None:
        result = await self.session.execute(select(Device).where(Device.id == device_id))
        return result.scalar_one_or_none()

    async def get_by_device_id(self, device_identifier: str) -> Device | None:
        result = await self.session.execute(select(Device).where(Device.device_id == device_identifier))
        return result.scalar_one_or_none()

    async def create(self, device: Device) -> Device:
        self.session.add(device)
        await self.session.commit()
        await self.session.refresh(device)
        return device

    async def update(self, device: Device) -> Device:
        await self.session.commit()
        await self.session.refresh(device)
        return device
