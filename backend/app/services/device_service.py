from __future__ import annotations

from uuid import UUID

from app.core.exceptions import NotFoundError
from app.models.device import Device
from app.repositories.device_repository import DeviceRepository


class DeviceService:
    """Business logic for device operations."""

    def __init__(self, repository: DeviceRepository) -> None:
        self.repository = repository

    async def list_devices(self) -> list[Device]:
        return await self.repository.list()

    async def get_device(self, device_id: UUID) -> Device:
        device = await self.repository.get_by_id(device_id)
        if device is None:
            raise NotFoundError("Device not found")
        return device

    async def create_device(self, device_data: dict[str, object]) -> Device:
        device = Device(**device_data)
        return await self.repository.create(device)

    async def update_device(self, device_id: UUID, update_data: dict[str, object]) -> Device:
        """Apply partial update — only fields explicitly provided are written."""
        device = await self.get_device(device_id)  # raises NotFoundError if not found
        for field, value in update_data.items():
            if value is not None:
                setattr(device, field, value)
        from datetime import datetime, timezone
        device.updated_at = datetime.now(timezone.utc)
        return await self.repository.update(device)
