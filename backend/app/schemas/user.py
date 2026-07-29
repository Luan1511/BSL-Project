from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict


class UserBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    email: str
    full_name: str | None = None
    role: str = "viewer"
    is_active: bool = True


class UserRead(UserBase):
    id: UUID
