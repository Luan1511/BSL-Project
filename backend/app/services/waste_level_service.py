from __future__ import annotations

import asyncio
import logging
from typing import Any
from uuid import UUID

import cv2
import numpy as np

from app.ai.waste_level.checker import check_waste_level
from app.mqtt.publisher import MQTTPublisher
from app.services.alert_service import AlertService

logger = logging.getLogger(__name__)


class WasteLevelService:
    """Service to execute AI vision checks on container images for waste level detection."""

    def __init__(
        self,
        alert_service: AlertService | None = None,
        mqtt_publisher: MQTTPublisher | None = None,
    ) -> None:
        self.alert_service = alert_service
        self.mqtt_publisher = mqtt_publisher or MQTTPublisher()

    async def analyze_image_bytes(
        self,
        image_bytes: bytes,
        device_id: UUID | None = None,
        image_id: UUID | None = None,
    ) -> dict[str, Any]:
        """Decode image bytes and run OpenCV waste level analysis in a background thread.

        If waste level is full (is_full == True) and alert_service is provided,
        automatically creates an alert record in the database and publishes an MQTT status event.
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

            # Always record Waste Inspection status and publish MQTT event for every uploaded image
            if device_id:
                is_full = bool(result.get("is_full", False))
                visibility_percent = result.get("visibility_percent", "0%")
                if is_full:
                    severity = "warning"
                    alert_msg = f"Cảnh báo: Thùng nuôi {device_id} đã đạt ngưỡng rác đầy!"
                    mqtt_event = "waste_full_warning"
                else:
                    severity = "info"
                    alert_msg = f"Kiểm tra mức rác {device_id}: Chưa đầy (Tỉ lệ băng keo: {visibility_percent})"
                    mqtt_event = "waste_level_normal"

                if self.alert_service:
                    try:
                        await self.alert_service.create_alert({
                            "device_id": device_id,
                            "severity": severity,
                            "message": alert_msg,
                            "metadata_payload": {
                                "image_id": str(image_id) if image_id else None,
                                "visibility_ratio": result.get("visibility_ratio"),
                                "visibility_percent": visibility_percent,
                                "is_full": is_full,
                            },
                        })
                        logger.info("Recorded waste inspection record (is_full=%s) for device %s", is_full, device_id)
                    except Exception as alert_exc:
                        logger.error("Failed to record waste inspection for device %s: %s", device_id, alert_exc)

                if self.mqtt_publisher:
                    try:
                        self.mqtt_publisher.publish_status(
                            str(device_id),
                            {
                                "is_full": is_full,
                                "event": mqtt_event,
                                "message": alert_msg,
                                "visibility_percent": visibility_percent,
                                "image_id": str(image_id) if image_id else None,
                            },
                        )
                        logger.info("Published MQTT %s status for device %s", mqtt_event, device_id)
                    except Exception as mqtt_exc:
                        logger.error("Failed to publish MQTT status for device %s: %s", device_id, mqtt_exc)

            return result

        except Exception as exc:
            logger.error("Waste level analysis failed: %s", exc)
            return {"is_full": False, "error": str(exc)}
