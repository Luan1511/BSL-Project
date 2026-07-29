from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CommandBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    command: str
    payload: dict[str, object] | None = None
    idempotency_key: str | None = None
    qos: int = Field(default=1, ge=0, le=2)


class CommandCreate(CommandBase):
    device_id: UUID


class CommandAck(BaseModel):
    command_id: UUID
    device_id: UUID
    status: str = "acked"
    payload: dict[str, object] | None = None


class CommandRead(CommandBase):
    id: UUID
    device_id: UUID
    status: str
    retry_count: int
