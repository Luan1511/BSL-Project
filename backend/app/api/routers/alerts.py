from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.dependencies import get_alert_service, get_current_user
from app.schemas.alert import AlertCreate, AlertRead
from app.services.alert_service import AlertService

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertRead])
async def list_alerts(
    service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(get_current_user),
) -> list[AlertRead]:
    alerts = await service.list_alerts()
    return [AlertRead.model_validate(alert) for alert in alerts]


@router.post("", response_model=AlertRead, status_code=201)
async def create_alert(
    payload: AlertCreate,
    service: AlertService = Depends(get_alert_service),
    user: dict[str, object] = Depends(get_current_user),
) -> AlertRead:
    alert = await service.create_alert(payload.model_dump())
    return AlertRead.model_validate(alert)
