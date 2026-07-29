from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alert import Alert


class AlertRepository:
    """Repository for alert persistence."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self) -> list[Alert]:
        result = await self.session.execute(select(Alert).order_by(Alert.created_at.desc()))
        return list(result.scalars().all())

    async def create(self, alert: Alert) -> Alert:
        self.session.add(alert)
        await self.session.commit()
        await self.session.refresh(alert)
        return alert
