from types import SimpleNamespace
from fastapi.testclient import TestClient

from app.main import app
from app.api.dependencies import get_current_user
from app.api.device_access import can_view
from app.api.routers import alerts, devices, users


client = TestClient(app)


async def admin_account(session, user):
    return SimpleNamespace(role='admin')


def test_list_devices_endpoint(monkeypatch) -> None:
    async def fake_list_devices() -> list[dict[str, object]]:
        return [
            {
                "id": "11111111-1111-1111-1111-111111111111",
                "device_id": "DEV-001",
                "name": "Farm A",
                "is_active": True,
            }
        ]

    class StubDeviceService:
        async def list_devices(self) -> list[dict[str, object]]:
            return await fake_list_devices()

    app.dependency_overrides[devices.get_device_service] = lambda: StubDeviceService()
    app.dependency_overrides[devices.get_current_user] = lambda: {"sub": "test", "role": "admin"}
    monkeypatch.setattr(devices, 'active_account', admin_account)
    try:
        response = client.get("/devices", headers={"Authorization": "Bearer test-token"})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()[0]["device_id"] == "DEV-001"


def test_list_alerts_endpoint(monkeypatch) -> None:
    class StubAlertService:
        async def list_alerts(self, device_id=None, severity=None, visible_to=None) -> list[dict[str, object]]:
            return [{"id": "22222222-2222-2222-2222-222222222222", "message": "High NH3", "severity": "high"}]

    app.dependency_overrides[alerts.get_alert_service] = lambda: StubAlertService()
    app.dependency_overrides[alerts.get_current_user] = lambda: {"sub": "test", "role": "admin"}
    monkeypatch.setattr(alerts, 'active_account', admin_account)
    try:
        response = client.get("/alerts", headers={"Authorization": "Bearer test-token"})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()[0]["message"] == "High NH3"


def test_list_users_endpoint() -> None:
    class StubUserService:
        async def list_users(self) -> list[dict[str, object]]:
            return [{"id": "33333333-3333-3333-3333-333333333333", "email": "user@example.com", "full_name": "Test User", "role": "viewer", "is_active": True}]

    app.dependency_overrides[users.get_user_service] = lambda: StubUserService()
    app.dependency_overrides[get_current_user] = lambda: {"sub": "test", "role": "admin"}
    try:
        response = client.get("/users", headers={"Authorization": "Bearer test-token"})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()[0]["email"] == "user@example.com"


def test_get_device_waste_status_endpoint() -> None:
    dev_id_str = "11111111-1111-1111-1111-111111111111"

    class StubAlert:
        metadata_payload = {"is_full": True, "visibility_percent": "3.5%", "image_id": "44444444-4444-4444-4444-444444444444"}
        created_at = "2026-08-01T10:00:00Z"

    class StubAlertService:
        async def list_alerts(self, device_id=None, severity=None):
            return [StubAlert()]

    app.dependency_overrides[devices.get_alert_service] = lambda: StubAlertService()
    app.dependency_overrides[can_view] = lambda: {"sub": "test", "role": "admin"}
    try:
        response = client.get(f"/devices/{dev_id_str}/waste-status", headers={"Authorization": "Bearer test-token"})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    res = response.json()
    assert res["is_full"] is True
    assert res["status_message"] == "Rác đầy!"
    assert res["visibility_percent"] == "3.5%"
