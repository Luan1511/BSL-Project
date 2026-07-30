from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import get_alert_service, get_current_user
from app.schemas.alert import AlertCreate, AlertRead
from app.services.alert_service import AlertService

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertRead])
async def list_alerts(
    device_id: UUID | None = Query(None, description="Lọc cảnh báo theo ID thiết bị"),
    severity: str | None = Query(None, description="Lọc theo mức độ: info, warning, critical"),
    service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(get_current_user),
) -> list[AlertRead]:
    """Lấy danh sách tất cả cảnh báo hệ thống, hỗ trợ lọc theo thiết bị hoặc mức độ."""
    alerts = await service.list_alerts(device_id=device_id, severity=severity)
    return [AlertRead.model_validate(alert) for alert in alerts]


@router.post("", response_model=AlertRead, status_code=201)
async def create_alert(
    payload: AlertCreate,
    service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(get_current_user),
) -> AlertRead:
    alert = await service.create_alert(payload.model_dump())
    return AlertRead.model_validate(alert)
