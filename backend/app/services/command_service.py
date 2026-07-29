from __future__ import annotations

from uuid import UUID

from fastapi.encoders import jsonable_encoder

from app.core.exceptions import NotFoundError
from app.models.command import Command
from app.repositories.command_repository import CommandRepository
from app.mqtt.publisher import MQTTPublisher


COMMAND_PENDING = "pending"
COMMAND_SENT = "sent"
COMMAND_ACKED = "acked"
COMMAND_TIMEOUT = "timeout"
COMMAND_FAILED = "failed"


class CommandService:
    """Business logic for command operations."""

    def __init__(self, repository: CommandRepository) -> None:
        self.repository = repository

    async def list_commands(self, device_id: UUID) -> list[Command]:
        return await self.repository.list_by_device(device_id)

    async def create_command(self, command_data: dict[str, object]) -> Command:
        command_data = jsonable_encoder(command_data)
        idempotency_key = command_data.get("idempotency_key")
        if isinstance(idempotency_key, str) and idempotency_key:
            existing = await self.repository.get_by_idempotency_key(idempotency_key)
            if existing is not None:
                return existing

        command = Command(status=COMMAND_PENDING, retry_count=0, **command_data)
        return await self.repository.create(command)

    async def dispatch_command(self, command: Command, publisher: MQTTPublisher | None = None) -> Command:
        if publisher is not None:
            publisher.publish_command(
                str(command.device_id),
                jsonable_encoder({
                    "command_id": str(command.id),
                    "command": command.command,
                    "payload": command.payload,
                    "idempotency_key": command.idempotency_key,
                    "qos": command.qos,
                }),
            )
        command.status = COMMAND_SENT
        return await self.repository.update(command)

    async def create_and_dispatch_command(self, command_data: dict[str, object], publisher: MQTTPublisher | None = None) -> Command:
        command = await self.create_command(command_data)
        if command.status == COMMAND_SENT:
            return command
        return await self.dispatch_command(command, publisher=publisher)

    async def mark_acked(self, command_id: UUID, payload: dict[str, object] | None = None) -> Command:
        command = await self.repository.get_by_id(command_id)
        if command is None:
            raise NotFoundError("Command not found")
        command.status = COMMAND_ACKED
        if payload is not None:
            command.payload = jsonable_encoder(payload)
        return await self.repository.update(command)

    async def mark_timeout(self, command_id: UUID) -> Command:
        command = await self.repository.get_by_id(command_id)
        if command is None:
            raise NotFoundError("Command not found")
        command.status = COMMAND_TIMEOUT
        return await self.repository.update(command)

    async def mark_failed(self, command_id: UUID) -> Command:
        command = await self.repository.get_by_id(command_id)
        if command is None:
            raise NotFoundError("Command not found")
        command.status = COMMAND_FAILED
        return await self.repository.update(command)

    async def retry_command(self, command_id: UUID) -> Command:
        command = await self.repository.get_by_id(command_id)
        if command is None:
            raise NotFoundError("Command not found")
        command.retry_count += 1
        command.status = COMMAND_PENDING
        return await self.repository.update(command)
