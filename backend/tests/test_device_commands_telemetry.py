import uuid
from fastapi.testclient import TestClient
from app.main import app
from app.api.device_access import can_view
from app.api.dependencies import get_current_user, get_device_service, get_command_service, get_telemetry_service, get_mqtt_publisher
from app.api.routers import devices, commands, telemetry, mqtt
from app.core.security import create_access_token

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
    app.dependency_overrides[can_view] = app.dependency_overrides[get_current_user]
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
    app.dependency_overrides[get_current_user] = lambda: {"sub": "test", "role": "admin"}
    app.dependency_overrides[can_view] = app.dependency_overrides[get_current_user]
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
        time = None
        weight = 12.5
        raw_weight = 1250
        nh3 = 0.05
        metrics = {"humidity": 70}

    class StubTelemetryService:
        async def list_telemetry(self, device_id):
            return [StubTelemetry()]

    app.dependency_overrides[get_telemetry_service] = lambda: StubTelemetryService()
    app.dependency_overrides[can_view] = lambda: {"sub": "test", "role": "viewer"}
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

def test_commands_and_telemetry_require_login():
    device_id_str = "11111111-1111-1111-1111-111111111111"

    class StubCommandService:
        async def list_commands(self, device_id):
            return []

        async def create_and_dispatch_command(self, payload, publisher=None):
            raise AssertionError("command must not be dispatched without login")

    class StubTelemetryService:
        async def list_telemetry(self, device_id):
            return []

    app.dependency_overrides[get_command_service] = lambda: StubCommandService()
    app.dependency_overrides[get_telemetry_service] = lambda: StubTelemetryService()
    app.dependency_overrides[get_mqtt_publisher] = lambda: object()
    try:
        assert client.get(f"/devices/{device_id_str}/commands").status_code == 401
        assert client.post(
            f"/devices/{device_id_str}/commands",
            json={"device_id": device_id_str, "command": "fan_on", "payload": {}},
        ).status_code == 401
        assert client.get(f"/devices/{device_id_str}/telemetry").status_code == 401
    finally:
        app.dependency_overrides.clear()

def test_admin_routes_reject_viewer_token():
    device_id_str = "11111111-1111-1111-1111-111111111111"
    image_id_str = "44444444-4444-4444-4444-444444444444"

    class StubCommandService:
        async def list_commands(self, device_id):
            return []

        async def create_and_dispatch_command(self, payload, publisher=None):
            raise AssertionError("viewer must not dispatch commands")

    class StubDeviceService:
        async def create_device(self, payload):
            raise AssertionError("viewer must not create devices")

        async def update_device(self, device_id, payload):
            raise AssertionError("viewer must not update devices")

    app.dependency_overrides[get_command_service] = lambda: StubCommandService()
    app.dependency_overrides[get_device_service] = lambda: StubDeviceService()
    app.dependency_overrides[get_mqtt_publisher] = lambda: object()
    # Real signed token, so the full JWT -> role check path is exercised
    headers = {"Authorization": f"Bearer {create_access_token('viewer-id', 'viewer')}"}
    try:
        assert client.get(f"/devices/{device_id_str}/commands", headers=headers).status_code == 401
        assert client.post(
            f"/devices/{device_id_str}/commands",
            json={"device_id": device_id_str, "command": "fan_on", "payload": {}},
            headers=headers,
        ).status_code == 403
        assert client.post(
            "/devices",
            json={"device_id": "BSFL_BIN_02", "name": "Bin 2", "is_active": True},
            headers=headers,
        ).status_code == 403
        assert client.patch(f"/devices/{device_id_str}", json={"lat": 10.0}, headers=headers).status_code == 403
        assert client.post("/mqtt/publish", json={"device_id": "x"}, headers=headers).status_code == 403
        assert client.get("/users", headers=headers).status_code == 403
        assert client.delete(f"/devices/{device_id_str}/images/{image_id_str}", headers=headers).status_code == 403
    finally:
        app.dependency_overrides.clear()
