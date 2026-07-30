from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alert import Alert


class AlertRepository:
    """Repository for alert persistence."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self, device_id: UUID | None = None, severity: str | None = None) -> list[Alert]:
        query = select(Alert).order_by(Alert.created_at.desc())
        if device_id is not None:
            query = query.where(Alert.device_id == device_id)
        if severity is not None:
            query = query.where(Alert.severity == severity)
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def create(self, alert: Alert) -> Alert:
        self.session.add(alert)
        await self.session.commit()
        await self.session.refresh(alert)
        return alert
