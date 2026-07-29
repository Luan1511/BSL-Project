from __future__ import annotations

DEVICE_TELEMETRY_TOPIC = "bsl/{device_id}/telemetry"
DEVICE_HEARTBEAT_TOPIC = "bsl/{device_id}/heartbeat"
DEVICE_STATUS_TOPIC = "bsl/{device_id}/status"
DEVICE_COMMAND_TOPIC = "bsl/{device_id}/cmd"
DEVICE_COMMAND_ACK_TOPIC = "bsl/{device_id}/cmd/ack"
DEVICE_OTA_TOPIC = "bsl/{device_id}/ota"

# Wildcard subscriptions (for broker-side subscribe)
WILDCARD_TELEMETRY = "bsl/+/telemetry"
WILDCARD_HEARTBEAT = "bsl/+/heartbeat"
WILDCARD_STATUS = "bsl/+/status"
WILDCARD_COMMAND_ACK = "bsl/+/cmd/ack"


def telemetry_topic(device_id: str) -> str:
    return DEVICE_TELEMETRY_TOPIC.format(device_id=device_id)


def heartbeat_topic(device_id: str) -> str:
    return DEVICE_HEARTBEAT_TOPIC.format(device_id=device_id)


def status_topic(device_id: str) -> str:
    return DEVICE_STATUS_TOPIC.format(device_id=device_id)


def command_topic(device_id: str) -> str:
    return DEVICE_COMMAND_TOPIC.format(device_id=device_id)


def command_ack_topic(device_id: str) -> str:
    return DEVICE_COMMAND_ACK_TOPIC.format(device_id=device_id)


def ota_topic(device_id: str) -> str:
    return DEVICE_OTA_TOPIC.format(device_id=device_id)


def extract_device_id(topic: str) -> str | None:
    """Extract device_id from a topic string like ``bsl/<device_id>/...``.

    Returns ``None`` if the topic does not match the expected pattern.
    """
    parts = topic.split("/")
    if len(parts) >= 2 and parts[0] == "bsl":
        return parts[1]
    return None
