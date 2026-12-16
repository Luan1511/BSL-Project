from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.device_access import active_account, can_view
from app.api.dependencies import get_alert_service, get_current_user, get_device_service, require_admin
from app.database import get_session
from app.models.device import Device
from app.models.rearing import DeviceAccess
from app.schemas.alert import AlertRead
from app.schemas.device import DeviceCreate, DeviceRead, DeviceUpdate, WasteStatusRead
from app.services.alert_service import AlertService
from app.services.device_service import DeviceService

router = APIRouter(prefix="/devices", tags=["devices"])


@router.get("", response_model=list[DeviceRead])
async def list_devices(
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> list[DeviceRead]:
    account = await active_account(session, user)
    if account.role == 'admin':
        devices = await service.list_devices()
    else:
        devices = (await session.scalars(select(Device).join(DeviceAccess, DeviceAccess.device_id == Device.id)
            .where(DeviceAccess.user_id == account.id).order_by(Device.created_at, Device.id))).all()
    return [DeviceRead.model_validate(device) for device in devices]


@router.get("/{device_id}", response_model=DeviceRead)
async def get_device(
    device_id: UUID,
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(can_view),
) -> DeviceRead:
    device = await service.get_device(device_id)
    return DeviceRead.model_validate(device)


@router.post("", response_model=DeviceRead, status_code=201)
async def create_device(
    payload: DeviceCreate,
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(require_admin),
) -> DeviceRead:
    device = await service.create_device(payload.model_dump())
    return DeviceRead.model_validate(device)


@router.patch("/{device_id}", response_model=DeviceRead)
async def update_device(
    device_id: UUID,
    payload: DeviceUpdate,
    service: DeviceService = Depends(get_device_service),
    user: dict[str, object] = Depends(require_admin),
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
    user: dict[str, object] = Depends(can_view),
) -> list[AlertRead]:
    """Get all alert notifications for a specific device."""
    alerts = await alert_service.list_alerts(device_id=device_id)
    return [AlertRead.model_validate(alert) for alert in alerts]


@router.get("/{device_id}/waste-status", response_model=WasteStatusRead)
async def get_device_waste_status(
    device_id: UUID,
    alert_service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(can_view),
) -> WasteStatusRead:
    """Dedicated status endpoint for Frontend Waste Level Card.
    Returns the latest waste level status (is_full, status_message, last_checked_at)
    derived from the device's latest vision inspection alerts.
    """
    alerts = await alert_service.list_alerts(device_id=device_id)
    # Search for the latest waste check alert
    waste_alert = None
    for alert in alerts:
        meta = alert.metadata_payload or {}
        if meta.get("is_full") is not None:
            waste_alert = alert
            break

    if waste_alert and waste_alert.metadata_payload:
        meta = waste_alert.metadata_payload
        return {
            "device_id": device_id,
            "is_full": meta.get("is_full", False),
            "status_message": "Rác đầy!" if meta.get("is_full") else "Chưa đầy",
            "visibility_percent": meta.get("visibility_percent"),
            "visibility_ratio": meta.get("visibility_ratio"),
            "last_checked_at": waste_alert.created_at,
            "image_id": meta.get("image_id"),
        }

    return {
        "device_id": device_id,
        "is_full": False,
        "status_message": "Chưa đầy (Chưa có dữ liệu camera)",
        "visibility_percent": None,
        "visibility_ratio": None,
        "last_checked_at": None,
        "image_id": None,
    }
