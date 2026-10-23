from __future__ import annotations

from uuid import UUID

from app.core.exceptions import NotFoundError, ValidationError
from app.core.security import hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.user import UserCreate, UserUpdate


class UserService:
    """Business logic for user operations."""

    def __init__(self, repository: UserRepository) -> None:
        self.repository = repository

    async def list_users(self) -> list[User]:
        return await self.repository.list()

    async def get_user(self, user_id: UUID) -> User:
        user = await self.repository.get_by_id(user_id)
        if user is None:
            raise NotFoundError("User not found")
        return user

    async def create_user(self, data: UserCreate) -> User:
        if await self.repository.get_by_email(data.email) is not None:
            raise ValidationError("Email đã được sử dụng")
        user = User(
            email=data.email,
            full_name=data.full_name,
            password_hash=hash_password(data.password),
            role=data.role,
            is_active=data.is_active,
        )
        return await self.repository.create(user)

    async def update_user(self, user_id: UUID, data: UserUpdate, actor_id: str) -> User:
        user = await self.get_user(user_id)
        changes = data.model_dump(exclude_unset=True)
        loses_admin = user.role == "admin" and user.is_active and (
            changes.get("role", "admin") != "admin" or changes.get("is_active", True) is False
        )
        if loses_admin:
            await self._guard_admin_removal(user, actor_id)

        if "full_name" in changes:
            user.full_name = changes["full_name"]
        if changes.get("role") is not None:
            user.role = changes["role"]
        if changes.get("is_active") is not None:
            user.is_active = changes["is_active"]
        if changes.get("password"):
            user.password_hash = hash_password(changes["password"])
        return await self.repository.save(user)

    async def delete_user(self, user_id: UUID, actor_id: str) -> None:
        user = await self.get_user(user_id)
        if str(user.id) == actor_id:
            raise ValidationError("Không thể xóa tài khoản đang đăng nhập")
        if user.role == "admin" and user.is_active:
            await self._guard_admin_removal(user, actor_id)
        await self.repository.delete(user)

    async def change_password(self, user_id: UUID, current_password: str, new_password: str) -> None:
        user = await self.get_user(user_id)
        # 400 rather than 401 so the frontend does not treat it as an expired session
        if not verify_password(current_password, user.password_hash):
            raise ValidationError("Mật khẩu hiện tại không đúng")
        user.password_hash = hash_password(new_password)
        await self.repository.save(user)

    async def _guard_admin_removal(self, user: User, actor_id: str) -> None:
        """Block changes that would demote/deactivate yourself or the last active admin."""
        if str(user.id) == actor_id:
            raise ValidationError("Không thể tự hạ quyền hoặc khóa tài khoản đang đăng nhập")
        if await self.repository.count_active_admins() <= 1:
            raise ValidationError("Hệ thống phải còn ít nhất một quản trị viên đang hoạt động")
