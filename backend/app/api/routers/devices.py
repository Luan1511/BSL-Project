from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.dependencies import get_alert_service, get_current_user, get_device_service
from app.schemas.alert import AlertRead
from app.schemas.device import DeviceCreate, DeviceRead, DeviceUpdate
from app.services.alert_service import AlertService
from app.services.device_service import DeviceService

router = APIRouter(prefix="/devices", tags=["devices"])


@router.get("", response_model=list[DeviceRead])
async def list_devices(
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(get_current_user),
) -> list[DeviceRead]:
    devices = await service.list_devices()
    return [DeviceRead.model_validate(device) for device in devices]


@router.get("/{device_id}", response_model=DeviceRead)
async def get_device(
    device_id: UUID,
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(get_current_user),
) -> DeviceRead:
    device = await service.get_device(device_id)
    return DeviceRead.model_validate(device)


@router.post("", response_model=DeviceRead, status_code=201)
async def create_device(
    payload: DeviceCreate,
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(get_current_user),
) -> DeviceRead:
    device = await service.create_device(payload.model_dump())
    return DeviceRead.model_validate(device)


@router.patch("/{device_id}", response_model=DeviceRead)
async def update_device(
    device_id: UUID,
    payload: DeviceUpdate,
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(get_current_user),
) -> DeviceRead:
    """Partial update — send only the fields you want to change.
    Commonly used to set / correct lat & long coordinates for a device.
    """
    device = await service.update_device(device_id, payload.model_dump(exclude_none=True))
    return DeviceRead.model_validate(device)


@router.get("/{device_id}/alerts", response_model=list[AlertRead])
async def list_device_alerts(
    device_id: UUID,
    alert_service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(get_current_user),
) -> list[AlertRead]:
    """Get all alert notifications for a specific device."""
    alerts = await alert_service.list_alerts(device_id=device_id)
    return [AlertRead.model_validate(alert) for alert in alerts]
