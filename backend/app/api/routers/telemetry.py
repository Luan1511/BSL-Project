from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.dependencies import get_telemetry_service
from app.api.device_access import can_view
from app.services.telemetry_service import TelemetryService

router = APIRouter(prefix="/devices/{device_id}/telemetry", tags=["telemetry"])


@router.get("")
async def list_telemetry(
    device_id: UUID,
    service: TelemetryService = Depends(get_telemetry_service),
    user: dict[str, object] = Depends(can_view),
) -> list[dict[str, object]]:
    telemetry = await service.list_telemetry(device_id)
    return [
        {
            "id": str(item.id),
            "timestamp": item.time.isoformat() if item.time else None,
            "weight": item.weight,
            "raw_weight": item.raw_weight,
            "nh3": item.nh3,
            "metrics": item.metrics,
        }
        for item in telemetry
    ]
