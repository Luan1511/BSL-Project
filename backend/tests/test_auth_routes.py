from unittest.mock import AsyncMock
from fastapi.testclient import TestClient
from app.main import app
from app.api.routers.auth import get_auth_service

client = TestClient(app)

def test_login_success():
    class StubAuthService:
        async def login(self, email, password):
            return {"access_token": "mocked-token", "token_type": "bearer"}

    app.dependency_overrides[get_auth_service] = lambda: StubAuthService()
    try:
        response = client.post("/auth/login", json={"email": "test@example.com", "password": "password123"})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()["access_token"] == "mocked-token"
    assert response.json()["token_type"] == "bearer"

def test_register_success():
    class StubUser:
        id = "11111111-1111-1111-1111-111111111111"
        role = "operator"

    class StubAuthService:
        async def register(self, email, password, full_name):
            return StubUser()

    app.dependency_overrides[get_auth_service] = lambda: StubAuthService()
    try:
        response = client.post("/auth/register", json={"email": "newuser@example.com", "password": "password123", "full_name": "New User"})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert "access_token" in response.json()
    assert response.json()["token_type"] == "bearer"
