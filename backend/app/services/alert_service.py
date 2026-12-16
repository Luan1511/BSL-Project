from __future__ import annotations

from uuid import UUID

from app.models.alert import Alert
from app.repositories.alert_repository import AlertRepository


class AlertService:
    """Business logic for alert operations."""

    def __init__(self, repository: AlertRepository) -> None:
        self.repository = repository

    async def list_alerts(self, device_id: UUID | None = None, severity: str | None = None,
                          visible_to: UUID | None = None) -> list[Alert]:
        return await self.repository.list(device_id=device_id, severity=severity, visible_to=visible_to)

    async def create_alert(self, alert_data: dict[str, object]) -> Alert:
        alert = Alert(**alert_data)
        return await self.repository.create(alert)
