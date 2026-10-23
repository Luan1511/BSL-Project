from __future__ import annotations

from fastapi import APIRouter, Depends

from uuid import UUID

from app.api.dependencies import get_command_service, get_current_user, get_mqtt_publisher, require_admin
from app.schemas.command import CommandAck
from app.mqtt.publisher import MQTTPublisher
from app.services.command_service import CommandService

router = APIRouter(prefix="/mqtt", tags=["mqtt"])


@router.get("/status")
async def mqtt_status(user: dict[str, object] = Depends(get_current_user)) -> dict[str, str]:
    return {"status": "configured"}


@router.post("/publish")
async def publish_test_message(
    payload: dict[str, object],
    publisher: MQTTPublisher = Depends(get_mqtt_publisher),
    user: dict[str, object] = Depends(require_admin),
) -> dict[str, object]:
    device_id = str(payload.get("device_id", "demo"))
    message = str(payload.get("message", "hello"))
    publisher.publish_telemetry(device_id, {"message": message, "sent_by": "api"})
    return {"status": "published", "device_id": device_id, "message": message}


@router.post("/devices/{device_id}/cmd/ack")
async def acknowledge_command(
    device_id: UUID,
    payload: CommandAck,
    service: CommandService = Depends(get_command_service),
) -> dict[str, object]:
    command = await service.mark_acked(payload.command_id, payload=payload.model_dump())
    return {"status": command.status, "command_id": str(command.id), "device_id": str(device_id)}
