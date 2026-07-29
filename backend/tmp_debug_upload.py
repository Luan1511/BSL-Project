from io import BytesIO
from fastapi.testclient import TestClient
from app.main import app
from app.api.routers import images

client = TestClient(app)

class StubImageService:
    async def upload_image(self, device_id, file_obj, file_name, content_type=None):
        return {
            'id': '44444444-4444-4444-4444-444444444444',
            'device_id': device_id,
            'file_name': file_name,
            'object_key': f'devices/{device_id}/{file_name}',
            'content_type': content_type,
        }

app.dependency_overrides[images.get_image_service] = lambda: StubImageService()
app.dependency_overrides[images.get_current_user] = lambda: {'sub': 'test', 'role': 'admin'}
response = client.post(
    '/devices/11111111-1111-1111-1111-111111111111/images/upload',
    files={'file': ('photo.jpg', BytesIO(b'abc'), 'image/jpeg')},
    headers={'Authorization': 'Bearer test-token'},
)
print('status', response.status_code)
print(response.text)
print(response.request.headers.get('content-type'))
app.dependency_overrides.clear()
