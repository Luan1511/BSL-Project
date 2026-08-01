from io import BytesIO
from fastapi.testclient import TestClient
from app.api.routers import images
from app.main import app

client = TestClient(app)


def test_upload_image_endpoint() -> None:
    """The /upload route now requires a real multipart file upload (UploadFile)."""
    import uuid

    device_id_str = "11111111-1111-1111-1111-111111111111"
    image_id_str = "44444444-4444-4444-4444-444444444444"

    class StubImage:
        id = uuid.UUID(image_id_str)
        device_id = uuid.UUID(device_id_str)
        file_name = "photo.jpg"
        object_key = f"devices/{device_id_str}/photo.jpg"
        content_type = "image/jpeg"

    class StubImageService:
        async def upload_image(self, device_id, upload):
            return StubImage()

    app.dependency_overrides[images.get_image_service] = lambda: StubImageService()
    app.dependency_overrides[images.get_current_user] = lambda: {"sub": "test", "role": "admin"}
    try:
        response = client.post(
            f"/devices/{device_id_str}/images/upload",
            files={"file": ("photo.jpg", BytesIO(b"fake-image-data"), "image/jpeg")},
            headers={"Authorization": "Bearer test-token"},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 201
    assert response.json()["file_name"] == "photo.jpg"


def test_create_image_metadata_endpoint() -> None:
    """The POST /images (no file) route persists metadata from ESP32 direct-upload flow."""
    import uuid

    device_id_str = "11111111-1111-1111-1111-111111111111"

    class StubImage:
        id = uuid.UUID("55555555-5555-5555-5555-555555555555")
        device_id = uuid.UUID(device_id_str)
        file_name = "snapshot.jpg"
        object_key = "devices/demo/snapshot.jpg"
        content_type = "image/jpeg"

    class StubImageService:
        async def create_image(self, image_data):
            return StubImage()

    app.dependency_overrides[images.get_image_service] = lambda: StubImageService()
    app.dependency_overrides[images.get_current_user] = lambda: {"sub": "test", "role": "admin"}
    try:
        response = client.post(
            f"/devices/{device_id_str}/images",
            json={"file_name": "snapshot.jpg", "object_key": "devices/demo/snapshot.jpg", "content_type": "image/jpeg"},
            headers={"Authorization": "Bearer test-token"},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 201
    assert response.json()["file_name"] == "snapshot.jpg"


def test_upload_image_nonexistent_device_returns_404() -> None:
    from app.core.exceptions import NotFoundError
    device_id_str = "99999999-9999-9999-9999-999999999999"

    class StubImageService:
        async def upload_image(self, device_id, upload):
            raise NotFoundError(f"Device {device_id} not found")

    app.dependency_overrides[images.get_image_service] = lambda: StubImageService()
    app.dependency_overrides[images.get_current_user] = lambda: {"sub": "test", "role": "admin"}
    try:
        response = client.post(
            f"/devices/{device_id_str}/images/upload",
            files={"file": ("photo.jpg", BytesIO(b"fake-image-data"), "image/jpeg")},
            headers={"Authorization": "Bearer test-token"},
        )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 404
    assert "not found" in response.json()["detail"]
