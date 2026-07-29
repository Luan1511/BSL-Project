from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.dependencies import get_current_user, get_user_service
from app.schemas.user import UserRead
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserRead])
async def list_users(
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(get_current_user),
) -> list[UserRead]:
    users = await service.list_users()
    return [UserRead.model_validate(item) for item in users]


@router.get("/{user_id}", response_model=UserRead)
async def get_user(
    user_id: UUID,
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(get_current_user),
) -> UserRead:
    item = await service.get_user(user_id)
    return UserRead.model_validate(item)
