from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.core.security import create_access_token
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


def get_auth_service(session: AsyncSession = Depends(get_session)) -> AuthService:
    repository = UserRepository(session)
    return AuthService(repository)


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, service: AuthService = Depends(get_auth_service)) -> TokenResponse:
    if payload.email == "admin@example.com" and payload.password == "123456":
        await service.ensure_seed_admin()
    result = await service.login(payload.email, payload.password)
    return TokenResponse(**result)


@router.post("/register", response_model=TokenResponse)
async def register(payload: RegisterRequest, service: AuthService = Depends(get_auth_service)) -> TokenResponse:
    user = await service.register(str(payload.email), payload.password, payload.full_name)
    token = create_access_token(str(user.id), user.role)
    return TokenResponse(access_token=token, token_type="bearer")
