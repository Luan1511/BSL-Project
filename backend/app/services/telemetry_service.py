from __future__ import annotations

from uuid import UUID

from pydantic import AwareDatetime, TypeAdapter

from app.models.telemetry import Telemetry
from app.repositories.telemetry_repository import TelemetryRepository

telemetry_time = TypeAdapter(AwareDatetime)


class TelemetryService:
    """Business logic for telemetry operations."""

    def __init__(self, repository: TelemetryRepository) -> None:
        self.repository = repository

    async def list_telemetry(self, device_id: UUID) -> list[Telemetry]:
        return await self.repository.list_by_device(device_id)

    async def create_telemetry(self, telemetry_data: dict[str, object]) -> Telemetry:
        values = dict(telemetry_data)
        if values.get('time') is not None:
            values['time'] = telemetry_time.validate_python(values['time'])
        telemetry = Telemetry(**values)
        return await self.repository.create(telemetry)
