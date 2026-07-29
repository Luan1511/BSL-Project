from __future__ import annotations

import json
import logging
import threading
import time
from typing import Any, Callable

try:
    import paho.mqtt.client as _mqtt
    from paho.mqtt.enums import CallbackAPIVersion
    _PAHO_AVAILABLE = True
except ModuleNotFoundError:  # pragma: no cover
    _mqtt = None  # type: ignore[assignment]
    _PAHO_AVAILABLE = False

from app.core.config import settings

logger = logging.getLogger(__name__)

ReconnectCallback = Callable[[], None]


class MQTTClient:
    """Production-grade MQTT client wrapper.

    Features:
    - Automatic reconnection with exponential back-off.
    - Last-Will-and-Testament (LWT) published on unexpected disconnects.
    - Thread-safe publish from any context.
    - Graceful shutdown.
    - Transparent no-op when ``paho-mqtt`` is not installed (test mode).
    """

    _MAX_BACKOFF: float = 60.0
    _INITIAL_BACKOFF: float = 1.0

    def __init__(self, client_id: str = "bsl-backend") -> None:
        self._client_id = client_id
        self._connected = False
        self._reconnect_backoff = self._INITIAL_BACKOFF
        self._on_reconnect_callbacks: list[ReconnectCallback] = []
        self._lock = threading.Lock()
        self._client: Any | None = None

        if not _PAHO_AVAILABLE:
            logger.warning("paho-mqtt not available – MQTT client running in no-op mode")
            return

        self._client = _mqtt.Client(
            callback_api_version=CallbackAPIVersion.VERSION2,
            client_id=client_id,
            clean_session=False,
        )
        self._client.on_connect = self._on_connect
        self._client.on_disconnect = self._on_disconnect
        self._client.on_message = self._on_message_stub

        # LWT — backend offline marker
        lwt_topic = f"bsl/backend/status"
        lwt_payload = json.dumps({"status": "offline", "client_id": client_id})
        self._client.will_set(lwt_topic, lwt_payload, qos=1, retain=True)

    # ------------------------------------------------------------------
    # Callbacks
    # ------------------------------------------------------------------

    def _on_connect(
        self, client: Any, userdata: Any, flags: Any, reason_code: Any, properties: Any = None
    ) -> None:
        if reason_code == 0:
            self._connected = True
            self._reconnect_backoff = self._INITIAL_BACKOFF
            logger.info("MQTT connected to %s:%d", settings.mqtt_broker_host, settings.mqtt_broker_port)
            # Publish online status
            client.publish(
                "bsl/backend/status",
                json.dumps({"status": "online", "client_id": self._client_id}),
                qos=1,
                retain=True,
            )
            for cb in self._on_reconnect_callbacks:
                try:
                    cb()
                except Exception as exc:
                    logger.error("Reconnect callback error: %s", exc)
        else:
            self._connected = False
            logger.error("MQTT connection refused: reason_code=%s", reason_code)

    def _on_disconnect(
        self, client: Any, userdata: Any, flags: Any, reason_code: Any, properties: Any = None
    ) -> None:
        self._connected = False
        if reason_code != 0:
            logger.warning("MQTT unexpectedly disconnected: reason_code=%s – reconnecting", reason_code)
            self._schedule_reconnect()

    def _on_message_stub(self, client: Any, userdata: Any, message: Any) -> None:
        """Default no-op message handler; overridden by MQTTConsumer."""

    # ------------------------------------------------------------------
    # Reconnect
    # ------------------------------------------------------------------

    def _schedule_reconnect(self) -> None:
        """Reconnect in a daemon thread with exponential back-off."""
        def _reconnect_loop() -> None:
            while not self._connected:
                delay = self._reconnect_backoff
                logger.info("MQTT reconnecting in %.1fs …", delay)
                time.sleep(delay)
                self._reconnect_backoff = min(self._reconnect_backoff * 2, self._MAX_BACKOFF)
                try:
                    if self._client is not None:
                        self._client.reconnect()
                    break
                except Exception as exc:
                    logger.warning("MQTT reconnect attempt failed: %s", exc)

        thread = threading.Thread(target=_reconnect_loop, daemon=True, name="mqtt-reconnect")
        thread.start()

    def add_reconnect_callback(self, cb: ReconnectCallback) -> None:
        """Register a callback executed after each successful reconnection."""
        self._on_reconnect_callbacks.append(cb)

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def connect(self) -> None:
        """Start the MQTT connection and background network loop."""
        if self._client is None:
            return
        try:
            self._client.connect(
                settings.mqtt_broker_host,
                settings.mqtt_broker_port,
                keepalive=60,
            )
            self._client.loop_start()
        except Exception as exc:
            logger.error("MQTT initial connect failed: %s", exc)

    def disconnect(self) -> None:
        """Gracefully stop the connection."""
        if self._client is None:
            return
        self._client.loop_stop()
        self._client.disconnect()
        self._connected = False
        logger.info("MQTT disconnected gracefully")

    @property
    def is_connected(self) -> bool:
        return self._connected

    # ------------------------------------------------------------------
    # Publish / Subscribe
    # ------------------------------------------------------------------

    def publish(self, topic: str, payload: dict[str, Any], qos: int = 1) -> bool:
        """Publish a JSON message. Returns True if the message was queued."""
        if self._client is None:
            return False
        with self._lock:
            try:
                result = self._client.publish(topic, json.dumps(payload), qos=qos)
                return result.rc == 0
            except Exception as exc:
                logger.error("MQTT publish error on topic '%s': %s", topic, exc)
                return False

    def publish_raw(self, topic: str, payload: str, qos: int = 1) -> bool:
        """Publish a raw string payload. Returns True if queued."""
        if self._client is None:
            return False
        with self._lock:
            try:
                result = self._client.publish(topic, payload, qos=qos)
                return result.rc == 0
            except Exception as exc:
                logger.error("MQTT publish_raw error on topic '%s': %s", topic, exc)
                return False

    def subscribe(self, topic: str, qos: int = 1) -> None:
        """Subscribe to a topic."""
        if self._client is None:
            return
        self._client.subscribe(topic, qos=qos)
        logger.debug("Subscribed to MQTT topic: %s", topic)

    def set_message_callback(self, callback: Callable) -> None:
        """Override the default on_message handler (used by MQTTConsumer)."""
        if self._client is not None:
            self._client.on_message = callback
