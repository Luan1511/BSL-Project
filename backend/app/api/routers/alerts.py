from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.device_access import active_account, check_access
from app.api.dependencies import get_alert_service, get_current_user
from app.database import get_session
from app.schemas.alert import AlertCreate, AlertRead
from app.services.alert_service import AlertService

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertRead])
async def list_alerts(
    device_id: UUID | None = Query(None, description="Lọc cảnh báo theo ID thiết bị"),
    severity: str | None = Query(None, description="Lọc theo mức độ: info, warning, critical"),
    service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> list[AlertRead]:
    """Lấy danh sách tất cả cảnh báo hệ thống, hỗ trợ lọc theo thiết bị hoặc mức độ."""
    account = await active_account(session, user)
    alerts = await service.list_alerts(device_id=device_id, severity=severity,
        visible_to=account.id if account.role != 'admin' else None)
    return [AlertRead.model_validate(alert) for alert in alerts]


@router.post("", response_model=AlertRead, status_code=201)
async def create_alert(
    payload: AlertCreate,
    service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> AlertRead:
    if payload.device_id is not None:
        await check_access(session, user, payload.device_id, write=True)
    alert = await service.create_alert(payload.model_dump())
    return AlertRead.model_validate(alert)
