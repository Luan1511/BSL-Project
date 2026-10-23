from __future__ import annotations

from app.core.exceptions import AuthenticationError
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository


class AuthService:
    """Service for authentication operations."""

    def __init__(self, user_repository: UserRepository) -> None:
        self.user_repository = user_repository

    async def login(self, email: str, password: str) -> dict[str, str]:
        user = await self.user_repository.get_by_email(email.strip().lower())
        if user is None or not verify_password(password, user.password_hash):
            raise AuthenticationError("Invalid email or password")
        if not user.is_active:
            raise AuthenticationError("Tài khoản đã bị khóa")
        token = create_access_token(str(user.id), user.role)
        return {"access_token": token, "token_type": "bearer"}

    async def register(self, email: str, password: str, full_name: str | None = None) -> User:
        user = User(email=email.strip().lower(), full_name=full_name, password_hash=hash_password(password), role="viewer")
        return await self.user_repository.create(user)
