from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AuthenticationError
from app.core.security import decode_access_token
from app.database import get_session
from app.repositories.alert_repository import AlertRepository
from app.repositories.command_repository import CommandRepository
from app.repositories.device_repository import DeviceRepository
from app.repositories.image_repository import ImageRepository
from app.repositories.telemetry_repository import TelemetryRepository
from app.repositories.user_repository import UserRepository
from app.services.alert_service import AlertService
from app.services.command_service import CommandService
from app.services.device_service import DeviceService
from app.services.image_service import ImageService
from app.services.telemetry_service import TelemetryService
from app.services.user_service import UserService
from app.mqtt.publisher import MQTTPublisher

security = HTTPBearer(auto_error=False)


def get_device_service(session: AsyncSession = Depends(get_session)) -> DeviceService:
    return DeviceService(DeviceRepository(session))


def get_telemetry_service(session: AsyncSession = Depends(get_session)) -> TelemetryService:
    return TelemetryService(TelemetryRepository(session))


def get_command_service(session: AsyncSession = Depends(get_session)) -> CommandService:
    return CommandService(CommandRepository(session))


from app.services.waste_level_service import WasteLevelService


def get_waste_level_service(session: AsyncSession = Depends(get_session)) -> WasteLevelService:
    alert_service = AlertService(AlertRepository(session))
    return WasteLevelService(alert_service=alert_service)


def get_image_service(session: AsyncSession = Depends(get_session)) -> ImageService:
    alert_service = AlertService(AlertRepository(session))
    waste_service = WasteLevelService(alert_service=alert_service)
    device_repo = DeviceRepository(session)
    return ImageService(
        ImageRepository(session),
        waste_level_service=waste_service,
        device_repository=device_repo,
    )


def get_alert_service(session: AsyncSession = Depends(get_session)) -> AlertService:
    return AlertService(AlertRepository(session))


def get_user_service(session: AsyncSession = Depends(get_session)) -> UserService:
    return UserService(UserRepository(session))


def get_mqtt_publisher() -> MQTTPublisher:
    return MQTTPublisher()


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)],
) -> dict[str, object]:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    try:
        payload = decode_access_token(credentials.credentials)
    except AuthenticationError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    return payload


async def require_admin(
    user: Annotated[dict[str, object], Depends(get_current_user)],
) -> dict[str, object]:
    if user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin privileges required")
    return user
