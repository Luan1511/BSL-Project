import uuid
from fastapi.testclient import TestClient
from app.main import app
from app.api.dependencies import get_current_user, get_device_service, get_command_service, get_telemetry_service, get_mqtt_publisher
from app.api.routers import devices, commands, telemetry, mqtt

client = TestClient(app)

def test_create_and_get_device():
    device_id_str = "11111111-1111-1111-1111-111111111111"
    
    class StubDevice:
        id = uuid.UUID(device_id_str)
        device_id = "BSFL_BIN_01"
        name = "Bin 1"
        location = "Sector A"
        is_active = True

    class StubDeviceService:
        async def create_device(self, payload):
            return StubDevice()
            
        async def get_device(self, device_id):
            return StubDevice()

    app.dependency_overrides[get_device_service] = lambda: StubDeviceService()
    app.dependency_overrides[get_current_user] = lambda: {"sub": "test", "role": "admin"}
    try:
        # Test POST /devices
        resp_create = client.post(
            "/devices",
            json={"device_id": "BSFL_BIN_01", "name": "Bin 1", "location": "Sector A", "is_active": True},
            headers={"Authorization": "Bearer test-token"}
        )
        assert resp_create.status_code == 201
        assert resp_create.json()["device_id"] == "BSFL_BIN_01"

        # Test GET /devices/{id}
        resp_get = client.get(
            f"/devices/{device_id_str}",
            headers={"Authorization": "Bearer test-token"}
        )
        assert resp_get.status_code == 200
        assert resp_get.json()["device_id"] == "BSFL_BIN_01"
    finally:
        app.dependency_overrides.clear()

def test_command_routes():
    device_id_str = "11111111-1111-1111-1111-111111111111"
    cmd_id_str = "22222222-2222-2222-2222-222222222222"

    class StubCommand:
        id = uuid.UUID(cmd_id_str)
        device_id = uuid.UUID(device_id_str)
        command = "relay_1"
        payload = {"state": "ON"}
        status = "pending"
        retry_count = 0
        idempotency_key = None
        qos = 1

    class StubCommandService:
        async def list_commands(self, device_id):
            return [StubCommand()]

        async def create_and_dispatch_command(self, payload, publisher=None):
            return StubCommand()

    class StubMQTTPublisher:
        def publish_command(self, device_id, command):
            pass

    app.dependency_overrides[get_command_service] = lambda: StubCommandService()
    app.dependency_overrides[get_mqtt_publisher] = lambda: StubMQTTPublisher()
    try:
        # Test GET /devices/{id}/commands
        resp_list = client.get(f"/devices/{device_id_str}/commands")
        assert resp_list.status_code == 200
        assert len(resp_list.json()) == 1
        assert resp_list.json()[0]["command"] == "relay_1"

        # Test POST /devices/{id}/commands
        resp_create = client.post(
            f"/devices/{device_id_str}/commands",
            json={"device_id": device_id_str, "command": "relay_1", "payload": {"state": "ON"}}
        )
        assert resp_create.status_code == 201
        assert resp_create.json()["command"] == "relay_1"
    finally:
        app.dependency_overrides.clear()

def test_telemetry_routes():
    device_id_str = "11111111-1111-1111-1111-111111111111"

    class StubTelemetry:
        id = uuid.UUID("33333333-3333-3333-3333-333333333333")
        timestamp = None
        weight = 12.5
        raw_weight = 1250
        nh3 = 0.05
        metrics = {"humidity": 70}

    class StubTelemetryService:
        async def list_telemetry(self, device_id):
            return [StubTelemetry()]

    app.dependency_overrides[get_telemetry_service] = lambda: StubTelemetryService()
    try:
        resp = client.get(f"/devices/{device_id_str}/telemetry")
        assert resp.status_code == 200
        assert resp.json()[0]["weight"] == 12.5
        assert resp.json()[0]["nh3"] == 0.05
    finally:
        app.dependency_overrides.clear()

def test_mqtt_routes():
    class StubMQTTPublisher:
        def publish_telemetry(self, device_id, payload):
            pass

    app.dependency_overrides[get_mqtt_publisher] = lambda: StubMQTTPublisher()
    app.dependency_overrides[get_current_user] = lambda: {"sub": "test", "role": "admin"}
    try:
        # Test GET /mqtt/status
        resp_status = client.get("/mqtt/status", headers={"Authorization": "Bearer test-token"})
        assert resp_status.status_code == 200
        assert resp_status.json()["status"] == "configured"

        # Test POST /mqtt/publish
        resp_pub = client.post(
            "/mqtt/publish",
            json={"device_id": "BSFL_BIN_01", "message": "ping"},
            headers={"Authorization": "Bearer test-token"}
        )
        assert resp_pub.status_code == 200
        assert resp_pub.json()["status"] == "published"
    finally:
        app.dependency_overrides.clear()
