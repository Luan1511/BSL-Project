from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from app.mqtt.client import MQTTClient
from app.mqtt.topics import (
    WILDCARD_COMMAND_ACK,
    WILDCARD_HEARTBEAT,
    WILDCARD_STATUS,
    WILDCARD_TELEMETRY,
    extract_device_id,
)
from app.services.command_service import CommandService
from app.services.telemetry_service import TelemetryService

logger = logging.getLogger(__name__)


class MQTTConsumer:
    """Production MQTT consumer.

    Subscribes to all device topics and dispatches messages to the
    appropriate service.  Message handling is fully async — the paho
    ``on_message`` callback schedules coroutines on the running
    asyncio event loop so the network thread is never blocked.

    Handles:
        - ``bsl/+/telemetry``  → persist telemetry record
        - ``bsl/+/heartbeat``  → log heartbeat (extensible)
        - ``bsl/+/status``     → log device status change (extensible)
        - ``bsl/+/cmd/ack``    → mark command as ACKED in DB
    """

    def __init__(
        self,
        client: MQTTClient | None = None,
        telemetry_service: TelemetryService | None = None,
        command_service: CommandService | None = None,
    ) -> None:
        self.client = client or MQTTClient()
        self.telemetry_service = telemetry_service
        self.command_service = command_service
        self._loop: asyncio.AbstractEventLoop | None = None

        # Register our dispatcher as the message handler
        self.client.set_message_callback(self._on_message)
        # Re-subscribe after reconnect
        self.client.add_reconnect_callback(self._resubscribe)

    # ------------------------------------------------------------------
    # Subscriptions
    # ------------------------------------------------------------------

    def start(self) -> None:
        """Connect to broker and subscribe to all device topics."""
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            self._loop = None
        self.client.connect()
        self._resubscribe()

    def stop(self) -> None:
        """Gracefully disconnect from broker."""
        self.client.disconnect()

    def _resubscribe(self) -> None:
        """Subscribe / re-subscribe to all wildcard topics."""
        for topic in (
            WILDCARD_TELEMETRY,
            WILDCARD_HEARTBEAT,
            WILDCARD_STATUS,
            WILDCARD_COMMAND_ACK,
        ):
            self.client.subscribe(topic, qos=1)
        logger.info("MQTT consumer subscribed to all device topics")

    # ------------------------------------------------------------------
    # Message dispatch
    # ------------------------------------------------------------------

    def _on_message(self, client: Any, userdata: Any, message: Any) -> None:
        """Paho callback — runs in the MQTT network thread."""
        topic: str = getattr(message, "topic", "")
        raw: bytes = getattr(message, "payload", b"")
        payload = self._decode_payload(raw)
        device_id = extract_device_id(topic)

        if device_id is None:
            logger.debug("Ignoring MQTT message on unknown topic: %s", topic)
            return

        if topic.endswith("/telemetry"):
            self._schedule(self.handle_telemetry(device_id, payload))
        elif topic.endswith("/cmd/ack"):
            self._schedule(self.handle_command_ack(device_id, payload))
        elif topic.endswith("/heartbeat"):
            self._schedule(self.handle_heartbeat(device_id, payload))
        elif topic.endswith("/status"):
            self._schedule(self.handle_device_status(device_id, payload))

    def _decode_payload(self, raw: Any) -> dict[str, Any]:
        """Safely decode a raw MQTT payload to a Python dict."""
        if isinstance(raw, dict):
            return raw
        text = raw.decode("utf-8") if isinstance(raw, bytes) else str(raw)
        try:
            decoded = json.loads(text)
        except (json.JSONDecodeError, ValueError):
            return {"raw": text}
        return decoded if isinstance(decoded, dict) else {"raw": decoded}

    def _schedule(self, coroutine: Any) -> None:
        """Thread-safely schedule a coroutine on the asyncio event loop."""
        if self._loop is None or self._loop.is_closed():
            # Try to pick up a loop that may have started after __init__
            try:
                self._loop = asyncio.get_running_loop()
            except RuntimeError:
                logger.warning("No running asyncio loop; dropping MQTT message")
                return
        asyncio.run_coroutine_threadsafe(coroutine, self._loop)

    # ------------------------------------------------------------------
    # Handlers
    # ------------------------------------------------------------------

    async def handle_telemetry(self, device_id: str, payload: dict[str, Any]) -> None:
        """Persist a telemetry record from device data."""
        if self.telemetry_service is None:
            return
        try:
            from app.repositories.device_repository import DeviceRepository
            # device_id here is the string identifier (e.g. "BSFL_BIN_01")
            # We need the UUID primary key from the devices table
            session = self.telemetry_service.repository.session
            device_repo = DeviceRepository(session)
            device = await device_repo.get_by_device_id(device_id)
            if device is None:
                logger.warning("Telemetry received for unknown device_id: %s — ignored", device_id)
                return
            telemetry_data = dict(payload)
            telemetry_data["device_id"] = device.id
            # Whitelist only valid Telemetry columns — drop unknown fields (e.g. "raw")
            VALID_FIELDS = {"device_id", "weight", "raw_weight", "nh3", "metrics", "time"}
            telemetry_data = {k: v for k, v in telemetry_data.items() if k in VALID_FIELDS}
            await self.telemetry_service.create_telemetry(telemetry_data)
            logger.info("Telemetry persisted for device %s: %s", device_id, telemetry_data)
        except Exception as exc:
            logger.error("Error persisting telemetry for device %s: %s", device_id, exc)

    async def handle_command_ack(self, device_id: str, payload: dict[str, Any]) -> None:
        """Mark a command as ACKED based on the ACK message from the device."""
        if self.command_service is None:
            return
        raw_id = payload.get("command_id")
        if raw_id is None:
            logger.warning("ACK message for device %s missing command_id", device_id)
            return
        try:
            command_id = UUID(str(raw_id))
            await self.command_service.mark_acked(command_id, payload=payload)
            logger.info("Command %s ACKed by device %s", command_id, device_id)
        except Exception as exc:
            logger.error("Error marking command ACK for device %s: %s", device_id, exc)

    async def handle_heartbeat(self, device_id: str, payload: dict[str, Any]) -> None:
        """Handle a heartbeat message — currently logs; hook for future device_status upsert."""
        logger.info(
            "Heartbeat received: device=%s uptime=%s rssi=%s",
            device_id,
            payload.get("uptime"),
            payload.get("rssi"),
        )

    async def handle_device_status(self, device_id: str, payload: dict[str, Any]) -> None:
        """Handle a status change message — currently logs; hook for future upsert."""
        logger.info(
            "Device status update: device=%s status=%s",
            device_id,
            payload.get("status"),
        )
