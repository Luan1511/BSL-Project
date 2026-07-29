from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.command import Command


class CommandRepository:
    """Repository for command persistence."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_by_device(self, device_id: UUID) -> list[Command]:
        result = await self.session.execute(select(Command).where(Command.device_id == device_id).order_by(Command.created_at.desc()))
        return list(result.scalars().all())

    async def get_by_id(self, command_id: UUID) -> Command | None:
        result = await self.session.execute(select(Command).where(Command.id == command_id))
        return result.scalar_one_or_none()

    async def get_by_idempotency_key(self, idempotency_key: str) -> Command | None:
        result = await self.session.execute(select(Command).where(Command.idempotency_key == idempotency_key))
        return result.scalar_one_or_none()

    async def create(self, command: Command) -> Command:
        self.session.add(command)
        await self.session.commit()
        await self.session.refresh(command)
        return command

    async def update(self, command: Command) -> Command:
        await self.session.commit()
        await self.session.refresh(command)
        return command
