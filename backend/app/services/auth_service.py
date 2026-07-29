from __future__ import annotations

from app.core.exceptions import AuthenticationError
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository


DEFAULT_ADMIN_EMAIL = "admin@example.com"
DEFAULT_ADMIN_PASSWORD = "123456"


class AuthService:
    """Service for authentication operations."""

    def __init__(self, user_repository: UserRepository) -> None:
        self.user_repository = user_repository

    async def login(self, email: str, password: str) -> dict[str, str]:
        user = await self.user_repository.get_by_email(email)
        if user is None or not verify_password(password, user.password_hash):
            raise AuthenticationError("Invalid email or password")
        token = create_access_token(str(user.id), user.role)
        return {"access_token": token, "token_type": "bearer"}

    async def register(self, email: str, password: str, full_name: str | None = None) -> User:
        user = User(email=email, full_name=full_name, password_hash=hash_password(password), role="viewer")
        return await self.user_repository.create(user)

    async def ensure_seed_admin(self) -> User | None:
        existing = await self.user_repository.get_by_email(DEFAULT_ADMIN_EMAIL)
        if existing is not None:
            return existing
        admin = User(
            email=DEFAULT_ADMIN_EMAIL,
            full_name="System Administrator",
            password_hash=hash_password(DEFAULT_ADMIN_PASSWORD),
            role="admin",
        )
        return await self.user_repository.create(admin)
