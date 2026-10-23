from datetime import datetime, timezone
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.routers import users
from app.core.exceptions import ValidationError
from app.core.security import hash_password, verify_password
from app.main import app
from app.models.user import User
from app.schemas.user import UserCreate, UserUpdate
from app.services.user_service import UserService

client = TestClient(app)

ADMIN_ID = "11111111-1111-1111-1111-111111111111"
VIEWER_ID = "22222222-2222-2222-2222-222222222222"


def _user(user_id: str, email: str, role: str = "viewer", is_active: bool = True) -> User:
    return User(
        id=UUID(user_id),
        email=email,
        full_name=None,
        password_hash=hash_password("old-password"),
        role=role,
        is_active=is_active,
        created_at=datetime.now(timezone.utc),
    )


class StubUserService:
    def __init__(self) -> None:
        self.calls: list[tuple] = []

    async def list_users(self):
        return [_user(ADMIN_ID, "admin@example.com", "admin")]

    async def create_user(self, data):
        self.calls.append(("create", data))
        return _user(str(uuid4()), data.email, data.role)

    async def get_user(self, user_id):
        return _user(str(user_id), "me@example.com")

    async def update_user(self, user_id, data, actor_id):
        self.calls.append(("update", user_id, data, actor_id))
        return _user(str(user_id), "x@example.com", data.role or "viewer")

    async def delete_user(self, user_id, actor_id):
        self.calls.append(("delete", user_id, actor_id))

    async def change_password(self, user_id, current_password, new_password):
        if current_password != "old-password":
            raise ValidationError("Mật khẩu hiện tại không đúng")


def _client_as(role: str, user_id: str, service: StubUserService) -> None:
    app.dependency_overrides[users.get_user_service] = lambda: service
    app.dependency_overrides[users.get_current_user] = lambda: {"sub": user_id, "role": role}


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()


def test_admin_endpoints_reject_viewer() -> None:
    _client_as("viewer", VIEWER_ID, StubUserService())
    assert client.get("/users").status_code == 403
    assert client.post("/users", json={"email": "a@b.co", "password": "password1"}).status_code == 403
    assert client.patch(f"/users/{ADMIN_ID}", json={"role": "viewer"}).status_code == 403
    assert client.delete(f"/users/{ADMIN_ID}").status_code == 403


def test_admin_can_create_update_delete() -> None:
    service = StubUserService()
    _client_as("admin", ADMIN_ID, service)

    created = client.post("/users", json={"email": " New@Example.com ", "password": "password1", "role": "admin"})
    assert created.status_code == 201
    assert created.json()["email"] == "new@example.com"
    assert created.json()["role"] == "admin"

    updated = client.patch(f"/users/{VIEWER_ID}", json={"is_active": False})
    assert updated.status_code == 200
    assert service.calls[-1][2].model_dump(exclude_unset=True) == {"is_active": False}
    assert service.calls[-1][3] == ADMIN_ID

    assert client.delete(f"/users/{VIEWER_ID}").status_code == 204
    assert service.calls[-1] == ("delete", UUID(VIEWER_ID), ADMIN_ID)


def test_create_user_validates_input() -> None:
    _client_as("admin", ADMIN_ID, StubUserService())
    assert client.post("/users", json={"email": "a@b.co", "password": "short"}).status_code == 422
    assert client.post("/users", json={"email": "a@b.co", "password": "password1", "role": "root"}).status_code == 422
    assert client.post("/users", json={"email": "not-an-email", "password": "password1"}).status_code == 422


def test_any_user_can_read_self_and_change_password() -> None:
    _client_as("viewer", VIEWER_ID, StubUserService())
    me = client.get("/users/me")
    assert me.status_code == 200
    assert me.json()["id"] == VIEWER_ID

    ok = client.post("/users/me/password", json={"current_password": "old-password", "new_password": "new-password"})
    assert ok.status_code == 204
    wrong = client.post("/users/me/password", json={"current_password": "nope", "new_password": "new-password"})
    assert wrong.status_code == 400


class FakeUserRepository:
    def __init__(self, *items: User) -> None:
        self.items = {item.id: item for item in items}

    async def list(self):
        return list(self.items.values())

    async def get_by_id(self, user_id):
        return self.items.get(user_id)

    async def get_by_email(self, email):
        return next((u for u in self.items.values() if u.email == email), None)

    async def create(self, user):
        user.id = user.id or uuid4()
        self.items[user.id] = user
        return user

    async def save(self, user):
        return user

    async def delete(self, user):
        self.items.pop(user.id)

    async def count_active_admins(self):
        return sum(1 for u in self.items.values() if u.role == "admin" and u.is_active)


async def test_service_blocks_self_demotion_and_last_admin() -> None:
    admin = _user(ADMIN_ID, "admin@example.com", "admin")
    service = UserService(FakeUserRepository(admin, _user(VIEWER_ID, "v@example.com")))

    with pytest.raises(ValidationError):
        await service.update_user(admin.id, UserUpdate(role="viewer"), actor_id=ADMIN_ID)
    with pytest.raises(ValidationError):
        await service.update_user(admin.id, UserUpdate(is_active=False), actor_id=ADMIN_ID)
    with pytest.raises(ValidationError):
        await service.delete_user(admin.id, actor_id=ADMIN_ID)
    # another admin may not remove the last active admin either
    with pytest.raises(ValidationError):
        await service.update_user(admin.id, UserUpdate(role="viewer"), actor_id=VIEWER_ID)
    assert admin.role == "admin" and admin.is_active


async def test_service_allows_admin_changes_when_another_admin_exists() -> None:
    admin = _user(ADMIN_ID, "admin@example.com", "admin")
    other = _user(VIEWER_ID, "other@example.com", "admin")
    service = UserService(FakeUserRepository(admin, other))

    updated = await service.update_user(other.id, UserUpdate(role="viewer", password="brand-new-pass"), actor_id=ADMIN_ID)
    assert updated.role == "viewer"
    assert verify_password("brand-new-pass", updated.password_hash)

    with pytest.raises(ValidationError):
        await service.create_user(UserCreate(email="Admin@Example.com", password="password1"))
    created = await service.create_user(UserCreate(email="fresh@example.com", password="password1"))
    assert created.role == "viewer"
    await service.delete_user(created.id, actor_id=ADMIN_ID)
    assert created.id not in service.repository.items


async def test_service_change_password_checks_current() -> None:
    viewer = _user(VIEWER_ID, "v@example.com")
    service = UserService(FakeUserRepository(viewer))
    with pytest.raises(ValidationError):
        await service.change_password(viewer.id, "wrong", "new-password")
    await service.change_password(viewer.id, "old-password", "new-password")
    assert verify_password("new-password", viewer.password_hash)
