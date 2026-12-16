from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.api.device_access import can_view
from app.api.dependencies import get_command_service, get_mqtt_publisher, require_admin
from app.schemas.command import CommandCreate, CommandRead
from app.mqtt.publisher import MQTTPublisher
from app.services.command_service import CommandService

router = APIRouter(prefix="/devices/{device_id}/commands", tags=["commands"])


@router.get("", response_model=list[CommandRead])
async def list_commands(
    device_id: UUID,
    service: CommandService = Depends(get_command_service),
    user: dict[str, object] = Depends(can_view),
) -> list[CommandRead]:
    commands = await service.list_commands(device_id)
    return [CommandRead.model_validate(item) for item in commands]


@router.post("", response_model=CommandRead, status_code=status.HTTP_201_CREATED)
async def create_command(
    device_id: UUID,
    payload: CommandCreate,
    service: CommandService = Depends(get_command_service),
    publisher: MQTTPublisher = Depends(get_mqtt_publisher),
    user: dict[str, object] = Depends(require_admin),
) -> CommandRead:
    command = await service.create_and_dispatch_command({"device_id": device_id, **payload.model_dump(exclude={"device_id"})}, publisher=publisher)
    return CommandRead.model_validate(command)
