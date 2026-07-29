from __future__ import annotations

from uuid import UUID

from fastapi.encoders import jsonable_encoder

from app.models.telemetry import Telemetry
from app.repositories.telemetry_repository import TelemetryRepository


class TelemetryService:
    """Business logic for telemetry operations."""

    def __init__(self, repository: TelemetryRepository) -> None:
        self.repository = repository

    async def list_telemetry(self, device_id: UUID) -> list[Telemetry]:
        return await self.repository.list_by_device(device_id)

    async def create_telemetry(self, telemetry_data: dict[str, object]) -> Telemetry:
        telemetry = Telemetry(**jsonable_encoder(telemetry_data))
        return await self.repository.create(telemetry)
