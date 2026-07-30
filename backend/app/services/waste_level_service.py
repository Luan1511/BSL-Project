from __future__ import annotations

import asyncio
import logging
from typing import Any
from uuid import UUID

import cv2
import numpy as np

from app.ai.waste_level.checker import check_waste_level
from app.services.alert_service import AlertService

logger = logging.getLogger(__name__)


class WasteLevelService:
    """Service to execute AI vision checks on container images for waste level detection."""

    def __init__(self, alert_service: AlertService | None = None) -> None:
        self.alert_service = alert_service

    async def analyze_image_bytes(
        self,
        image_bytes: bytes,
        device_id: UUID | None = None,
        image_id: UUID | None = None,
    ) -> dict[str, Any]:
        """Decode image bytes and run OpenCV waste level analysis in a background thread.

        If waste level is full (is_full == True) and alert_service is provided,
        automatically creates an alert record in the database.
        """
        if not image_bytes:
            return {"is_full": False, "error": "Empty image bytes"}

        try:
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            if img is None:
                logger.warning("Could not decode image bytes for AI waste check")
                return {"is_full": False, "error": "Invalid image format"}

            # Run CPU-bound OpenCV vision check in thread pool
            result = await asyncio.to_thread(check_waste_level, img, print_message=False)

            # Auto-trigger Alert if container is full
            if result.get("is_full") and self.alert_service and device_id:
                try:
                    alert_msg = f"Cảnh báo: Thùng nuôi {device_id} đã đạt ngưỡng rác đầy!"
                    await self.alert_service.create_alert({
                        "device_id": device_id,
                        "severity": "warning",
                        "message": alert_msg,
                        "metadata_payload": {
                            "image_id": str(image_id) if image_id else None,
                            "visibility_ratio": result.get("visibility_ratio"),
                            "visibility_percent": result.get("visibility_percent"),
                            "is_full": True,
                        },
                    })
                    logger.info("Auto-triggered 'waste full' alert for device %s", device_id)
                except Exception as alert_exc:
                    logger.error("Failed to auto-create alert for device %s: %s", device_id, alert_exc)

            return result

        except Exception as exc:
            logger.error("Waste level analysis failed: %s", exc)
            return {"is_full": False, "error": str(exc)}
