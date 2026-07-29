from __future__ import annotations

import logging
from typing import Any

from fastapi.encoders import jsonable_encoder

from app.mqtt.client import MQTTClient
from app.mqtt.topics import (
    command_topic,
    command_ack_topic,
    heartbeat_topic,
    ota_topic,
    status_topic,
    telemetry_topic,
)

logger = logging.getLogger(__name__)


class MQTTPublisher:
    """High-level publisher service.

    Each public method encodes the payload as JSON and delegates to the
    underlying ``MQTTClient``, applying the correct topic and QoS level.
    """

    def __init__(self, client: MQTTClient | None = None) -> None:
        self.client = client or MQTTClient()

    # ------------------------------------------------------------------
    # Telemetry
    # ------------------------------------------------------------------

    def publish_telemetry(self, device_id: str, payload: dict[str, Any]) -> bool:
        """Publish sensor data on ``bsl/{device_id}/telemetry``."""
        topic = telemetry_topic(device_id)
        ok = self.client.publish(topic, jsonable_encoder(payload), qos=1)
        if not ok:
            logger.warning("Failed to publish telemetry for device %s", device_id)
        return ok

    # ------------------------------------------------------------------
    # Commands
    # ------------------------------------------------------------------

    def publish_command(self, device_id: str, payload: dict[str, Any]) -> bool:
        """Publish a command on ``bsl/{device_id}/cmd`` (QoS 1 for delivery guarantee).

        Expected payload keys:
            command_id (str)  – UUID of the Command record
            command    (str)  – e.g. "relay_1"
            payload    (dict) – arbitrary command parameters
            idempotency_key (str | None)
            qos        (int)
        """
        topic = command_topic(device_id)
        qos = int(payload.get("qos", 1))
        ok = self.client.publish(topic, jsonable_encoder(payload), qos=qos)
        if ok:
            logger.info(
                "Command published: device=%s command=%s command_id=%s",
                device_id,
                payload.get("command"),
                payload.get("command_id"),
            )
        else:
            logger.error(
                "Failed to publish command: device=%s command_id=%s",
                device_id,
                payload.get("command_id"),
            )
        return ok

    # ------------------------------------------------------------------
    # Heartbeat / Status
    # ------------------------------------------------------------------

    def publish_heartbeat(self, device_id: str, payload: dict[str, Any]) -> bool:
        """Publish a heartbeat on ``bsl/{device_id}/heartbeat``."""
        topic = heartbeat_topic(device_id)
        return self.client.publish(topic, jsonable_encoder(payload), qos=0)

    def publish_status(self, device_id: str, payload: dict[str, Any]) -> bool:
        """Publish a status update on ``bsl/{device_id}/status``."""
        topic = status_topic(device_id)
        return self.client.publish(topic, jsonable_encoder(payload), qos=1)

    # ------------------------------------------------------------------
    # OTA
    # ------------------------------------------------------------------

    def publish_ota(self, device_id: str, payload: dict[str, Any]) -> bool:
        """Publish an OTA update notification on ``bsl/{device_id}/ota``."""
        topic = ota_topic(device_id)
        ok = self.client.publish(topic, jsonable_encoder(payload), qos=1)
        if ok:
            logger.info("OTA published: device=%s version=%s", device_id, payload.get("version"))
        return ok
