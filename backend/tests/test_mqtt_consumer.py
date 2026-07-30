"""Tests for MQTT consumer message handling and command lifecycle."""
from __future__ import annotations

import asyncio
import json
import unittest.mock as mock
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest

# ---------------------------------------------------------------------------
# Helper: fake MQTT message
# ---------------------------------------------------------------------------

def _make_message(topic: str, payload: dict) -> SimpleNamespace:
    return SimpleNamespace(topic=topic, payload=json.dumps(payload).encode())


# ---------------------------------------------------------------------------
# MQTTClient no-op mode
# ---------------------------------------------------------------------------

def test_mqtt_client_noop_without_paho():
    """MQTTClient should work as a no-op if paho is absent."""
    from app.mqtt.client import MQTTClient
    client = MQTTClient()
    # Should not raise even if paho is not installed
    client.connect()
    client.disconnect()
    ok = client.publish("bsl/test/telemetry", {"weight": 10})
    assert ok is False or ok is True  # just should not raise


# ---------------------------------------------------------------------------
# Topic helpers
# ---------------------------------------------------------------------------

def test_topic_helpers():
    from app.mqtt.topics import (
        telemetry_topic, command_topic, command_ack_topic,
        heartbeat_topic, ota_topic, status_topic, extract_device_id,
    )
    device_id = "BSFL_BIN_01"
    assert telemetry_topic(device_id) == "bsl/BSFL_BIN_01/telemetry"
    assert command_topic(device_id) == "bsl/BSFL_BIN_01/cmd"
    assert command_ack_topic(device_id) == "bsl/BSFL_BIN_01/cmd/ack"
    assert heartbeat_topic(device_id) == "bsl/BSFL_BIN_01/heartbeat"
    assert ota_topic(device_id) == "bsl/BSFL_BIN_01/ota"
    assert status_topic(device_id) == "bsl/BSFL_BIN_01/status"

    assert extract_device_id("bsl/BSFL_BIN_01/telemetry") == "BSFL_BIN_01"
    assert extract_device_id("bsl/BSFL_BIN_01/cmd/ack") == "BSFL_BIN_01"
    assert extract_device_id("invalid/topic") is None


# ---------------------------------------------------------------------------
# Consumer _decode_payload
# ---------------------------------------------------------------------------

def test_consumer_decode_payload_valid_json():
    from app.mqtt.consumer import MQTTConsumer
    consumer = MQTTConsumer()
    result = consumer._decode_payload(json.dumps({"weight": 12.5}).encode())
    assert result == {"weight": 12.5}


def test_consumer_decode_payload_invalid_json():
    from app.mqtt.consumer import MQTTConsumer
    consumer = MQTTConsumer()
    result = consumer._decode_payload(b"not-json")
    assert "raw" in result


def test_consumer_decode_payload_dict():
    from app.mqtt.consumer import MQTTConsumer
    consumer = MQTTConsumer()
    result = consumer._decode_payload({"key": "value"})
    assert result == {"key": "value"}


# ---------------------------------------------------------------------------
# Consumer handle_telemetry
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_handle_telemetry_calls_service():
    """handle_telemetry should call telemetry_service.create_telemetry."""
    from app.mqtt.consumer import MQTTConsumer

    device_uuid = uuid4()
    mock_device = SimpleNamespace(id=device_uuid)
    mock_service = mock.AsyncMock()
    consumer = MQTTConsumer(telemetry_service=mock_service)

    with mock.patch("app.repositories.device_repository.DeviceRepository.get_by_device_id", new_callable=mock.AsyncMock) as mock_get_device:
        mock_get_device.return_value = mock_device
        await consumer.handle_telemetry("BSFL_BIN_01", {"weight": 12.5, "nh3": 0.05})

    mock_service.create_telemetry.assert_called_once()
    call_arg = mock_service.create_telemetry.call_args[0][0]
    assert call_arg["weight"] == 12.5
    assert call_arg["device_id"] == device_uuid


@pytest.mark.asyncio
async def test_handle_telemetry_without_service():
    """handle_telemetry should silently return when no service is configured."""
    from app.mqtt.consumer import MQTTConsumer
    consumer = MQTTConsumer(telemetry_service=None)
    # Should not raise
    await consumer.handle_telemetry("BSFL_BIN_01", {"weight": 10.0})


# ---------------------------------------------------------------------------
# Consumer handle_command_ack
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_handle_command_ack_marks_acked():
    """handle_command_ack should call command_service.mark_acked with correct ID."""
    from app.mqtt.consumer import MQTTConsumer

    cmd_id = str(uuid4())
    mock_service = mock.AsyncMock()
    consumer = MQTTConsumer(command_service=mock_service)

    await consumer.handle_command_ack("BSFL_BIN_01", {"command_id": cmd_id, "status": "acked"})

    mock_service.mark_acked.assert_called_once_with(UUID(cmd_id), payload={"command_id": cmd_id, "status": "acked"})


@pytest.mark.asyncio
async def test_handle_command_ack_missing_command_id():
    """handle_command_ack should log a warning and not crash on missing command_id."""
    from app.mqtt.consumer import MQTTConsumer

    mock_service = mock.AsyncMock()
    consumer = MQTTConsumer(command_service=mock_service)

    await consumer.handle_command_ack("BSFL_BIN_01", {"status": "acked"})  # no command_id

    mock_service.mark_acked.assert_not_called()


# ---------------------------------------------------------------------------
# CommandService lifecycle
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_command_service_idempotency():
    """Creating a command with an existing idempotency key should return existing command."""
    from app.services.command_service import CommandService

    existing_cmd = mock.MagicMock()
    existing_cmd.status = "sent"
    existing_cmd.id = uuid4()

    mock_repo = mock.AsyncMock()
    mock_repo.get_by_idempotency_key.return_value = existing_cmd

    svc = CommandService(mock_repo)
    result = await svc.create_command({
        "device_id": str(uuid4()),
        "command": "relay_1",
        "idempotency_key": "idem-key-abc",
    })
    assert result is existing_cmd
    mock_repo.create.assert_not_called()


@pytest.mark.asyncio
async def test_command_service_mark_timeout():
    """mark_timeout should set command status to timeout."""
    from app.services.command_service import CommandService, COMMAND_TIMEOUT

    cmd = mock.MagicMock()
    cmd.id = uuid4()
    cmd.status = "sent"

    mock_repo = mock.AsyncMock()
    mock_repo.get_by_id.return_value = cmd
    mock_repo.update.return_value = cmd

    svc = CommandService(mock_repo)
    result = await svc.mark_timeout(cmd.id)
    assert cmd.status == COMMAND_TIMEOUT
    mock_repo.update.assert_called_once()


@pytest.mark.asyncio
async def test_command_service_retry_increments_count():
    """retry_command should increment retry_count and reset to pending."""
    from app.services.command_service import CommandService, COMMAND_PENDING

    cmd = mock.MagicMock()
    cmd.id = uuid4()
    cmd.status = "timeout"
    cmd.retry_count = 1

    mock_repo = mock.AsyncMock()
    mock_repo.get_by_id.return_value = cmd
    mock_repo.update.return_value = cmd

    svc = CommandService(mock_repo)
    await svc.retry_command(cmd.id)
    assert cmd.retry_count == 2
    assert cmd.status == COMMAND_PENDING


@pytest.mark.asyncio
async def test_command_service_mark_failed():
    """mark_failed should set command status to failed."""
    from app.services.command_service import CommandService, COMMAND_FAILED

    cmd = mock.MagicMock()
    cmd.id = uuid4()
    cmd.status = "timeout"

    mock_repo = mock.AsyncMock()
    mock_repo.get_by_id.return_value = cmd
    mock_repo.update.return_value = cmd

    svc = CommandService(mock_repo)
    await svc.mark_failed(cmd.id)
    assert cmd.status == COMMAND_FAILED
