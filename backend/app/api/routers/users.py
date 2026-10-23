from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from app.api.dependencies import get_current_user, get_user_service, require_admin
from app.schemas.user import PasswordChange, UserCreate, UserRead, UserUpdate
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserRead])
async def list_users(
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(require_admin),
) -> list[UserRead]:
    users = await service.list_users()
    return [UserRead.model_validate(item) for item in users]


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def create_user(
    payload: UserCreate,
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(require_admin),
) -> UserRead:
    item = await service.create_user(payload)
    return UserRead.model_validate(item)


# /me routes are declared before /{user_id} so "me" is not parsed as a UUID
@router.get("/me", response_model=UserRead)
async def get_me(
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(get_current_user),
) -> UserRead:
    item = await service.get_user(UUID(str(user["sub"])))
    return UserRead.model_validate(item)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_my_password(
    payload: PasswordChange,
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(get_current_user),
) -> Response:
    await service.change_password(UUID(str(user["sub"])), payload.current_password, payload.new_password)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{user_id}", response_model=UserRead)
async def get_user(
    user_id: UUID,
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(require_admin),
) -> UserRead:
    item = await service.get_user(user_id)
    return UserRead.model_validate(item)


@router.patch("/{user_id}", response_model=UserRead)
async def update_user(
    user_id: UUID,
    payload: UserUpdate,
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(require_admin),
) -> UserRead:
    item = await service.update_user(user_id, payload, actor_id=str(user["sub"]))
    return UserRead.model_validate(item)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: UUID,
    service: UserService = Depends(get_user_service),
    user: dict[str, object] = Depends(require_admin),
) -> Response:
    await service.delete_user(user_id, actor_id=str(user["sub"]))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
