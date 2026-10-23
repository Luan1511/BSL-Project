from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

UserRole = Literal["admin", "viewer"]


class UserBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    email: str
    full_name: str | None = None
    role: str = "viewer"
    is_active: bool = True


class UserRead(UserBase):
    id: UUID
    created_at: datetime | None = None


class UserCreate(BaseModel):
    email: str
    full_name: str | None = None
    password: str = Field(min_length=8)
    role: UserRole = "viewer"
    is_active: bool = True

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        if "@" not in value or value.startswith("@") or value.endswith("@"):
            raise ValueError("Invalid email address")
        return value


class UserUpdate(BaseModel):
    """Admin update; only the fields that are sent are changed."""

    full_name: str | None = None
    role: UserRole | None = None
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8)


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)
