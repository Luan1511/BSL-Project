# BlackSoldierFarm (BSL) — API Reference cho Frontend Developer

> **Base URL (ngrok public):** `https://7689-2402-800-6236-90db-6c91-5139-3848-a44.ngrok-free.app`  
> **Swagger UI (xem & test API trực tiếp):** `https://7689-2402-800-6236-90db-6c91-5139-3848-a44.ngrok-free.app/docs`  
> **ReDoc:** `https://7689-2402-800-6236-90db-6c91-5139-3848-a44.ngrok-free.app/redoc`


---

## Tổng quan

| Đặc điểm | Giá trị |
|-----------|---------|
| Framework | FastAPI (Python 3.11) |
| Auth | JWT Bearer Token |
| Định dạng dữ liệu | JSON (`Content-Type: application/json`) |
| Database | PostgreSQL + TimescaleDB |
| Storage | MinIO (S3-compatible) |
| MQTT Broker | Eclipse Mosquitto |

---

## Xác thực (Authentication)

Hầu hết các API yêu cầu JWT token trong header `Authorization`:

```http
Authorization: Bearer <access_token>
```

### `POST /auth/login`

Đăng nhập và nhận JWT token.

**Request Body:**
```json
{
  "email": "admin@example.com",
  "password": "123456"
}
```

**Response `200 OK`:**
```json
{
  "access_token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "token_type": "bearer"
}
```

---

### `POST /auth/register`

Tạo tài khoản mới.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "yourpassword",
  "full_name": "Nguyễn Văn A"
}
```

**Response `200 OK`:** Trả về JWT token tương tự `/auth/login`.

---

## Thiết bị (Devices)

> Tất cả routes yêu cầu `Authorization: Bearer <token>`

### `GET /devices`

Lấy danh sách tất cả thiết bị.

**Response `200 OK`:**
```json
[
  {
    "id": "f25e8f4b-46e0-446d-9491-d15bb308493e",
    "device_id": "BSFL_BIN_01",
    "name": "Thùng nuôi BSF #01",
    "location": "Nhà xưởng A - Kệ 1",
    "lat": 10.7769,
    "long": 106.7009,
    "firmware_version": "1.0.0",
    "is_active": true,
    "created_at": "2026-07-28T12:00:00Z",
    "updated_at": "2026-07-28T12:00:00Z"
  }
]
```

---

### `GET /devices/{device_id}`

Lấy chi tiết 1 thiết bị theo UUID.

**Path parameter:** `device_id` — UUID của thiết bị  
**Response `200 OK`:** Tương tự object trong danh sách trên.  
**Lỗi:** `404` nếu không tìm thấy.

---

### `POST /devices`

Tạo thiết bị mới.

**Request Body:**
```json
{
  "device_id": "BSFL_BIN_02",
  "name": "Thùng nuôi BSF #02",
  "location": "Nhà xưởng B - Kệ 2",
  "lat": 10.7769,
  "long": 106.7009,
  "firmware_version": "1.0.0",
  "is_active": true
}
```

**Response `201 Created`:** Object thiết bị vừa tạo.

---

### `PATCH /devices/{device_id}`

Cập nhật thông tin thiết bị (cập nhật một phần - partial update). Dùng để đặt/sửa tọa độ `lat`/`long`, đổi tên, vị trí...

**Path parameter:** `device_id` — UUID của thiết bị  
**Request Body (chỉ truyền các trường cần thay đổi):**
```json
{
  "name": "Thùng nuôi BSF #01 - Đã đổi tên",
  "location": "Khu xưởng C",
  "lat": 10.7769,
  "long": 106.7009
}
```

**Response `200 OK`:** Object thiết bị sau khi đã cập nhật.

---

## Dữ liệu cảm biến (Telemetry)

### `GET /devices/{device_id}/telemetry`

Lấy lịch sử dữ liệu cảm biến của thiết bị.

**Query parameters (tùy chọn):**
| Param | Type | Default | Mô tả |
|-------|------|---------|-------|
| `limit` | int | 100 | Số bản ghi tối đa |
| `offset` | int | 0 | Bỏ qua N bản ghi đầu |

**Response `200 OK`:**
```json
[
  {
    "id": "uuid",
    "device_id": "f25e8f4b-...",
    "time": "2026-07-28T10:00:00Z",
    "weight": 152.3,
    "raw_weight": 151.8,
    "nh3": 0.024
  }
]
```

---

### `POST /devices/{device_id}/telemetry`

Ghi thủ công 1 bản ghi cảm biến (dùng cho test, thường do ESP32 gửi qua MQTT).

**Request Body:**
```json
{
  "weight": 150.5,
  "raw_weight": 149.8,
  "nh3": 0.02
}
```

---

## ⚡ Lệnh điều khiển (Commands)

### `GET /devices/{device_id}/commands`

Lấy danh sách lệnh đã gửi đến thiết bị.

**Response `200 OK`:**
```json
[
  {
    "id": "uuid",
    "device_id": "f25e8f4b-...",
    "command": "fan_on",
    "payload": {"speed": 100},
    "status": "acked",
    "retry_count": 0,
    "created_at": "2026-07-28T10:00:00Z",
    "sent_at": "2026-07-28T10:00:01Z",
    "acked_at": "2026-07-28T10:00:05Z"
  }
]
```

**Vòng đời trạng thái lệnh:**
```
pending → sent → acked
                ↘ timeout → retry (tối đa 3 lần) → failed
```

---

### `POST /devices/{device_id}/commands`

Gửi lệnh mới đến thiết bị qua MQTT.

**Request Body:**
```json
{
  "command": "fan_on",
  "payload": {
    "speed": 100
  }
}
```

**Một số lệnh phổ biến:**
| Command | Payload | Mô tả |
|---------|---------|-------|
| `fan_on` | `{"speed": 0-100}` | Bật quạt thông gió |
| `fan_off` | `{}` | Tắt quạt |
| `light_on` | `{"duration_min": 60}` | Bật đèn UV |
| `light_off` | `{}` | Tắt đèn |
| `get_status` | `{}` | Yêu cầu trạng thái từ ESP32 |

**Response `201 Created`:** Object command vừa tạo với `status: "sent"`.

---

## Cảnh báo (Alerts)

### `GET /alerts`

Lấy danh sách cảnh báo hệ thống.

**Query Parameters (Tùy chọn):**
- `device_id` (UUID): Lọc cảnh báo theo thiết bị cụ thể.
- `severity` (string): Lọc theo mức độ (`info`, `warning`, `critical`).

**Response `200 OK`:**
```json
[
  {
    "id": "uuid",
    "device_id": "f25e8f4b-...",
    "severity": "warning",
    "message": "Cảnh báo: Thùng nuôi f25e8f4b-... đã đạt ngưỡng rác đầy!",
    "metadata_payload": {
      "is_full": true,
      "visibility_ratio": 0.035,
      "visibility_percent": "3.5%",
      "image_id": "uuid-anh..."
    },
    "created_at": "2026-07-28T10:00:00Z"
  }
]
```

---

### `GET /devices/{device_id}/waste-status`

Lấy trạng thái mức rác (`Đầy` / `Chưa đầy`) mới nhất của thiết bị dành riêng cho **Card Waste Level** trên màn hình Dashboard Frontend.

**Response `200 OK`:**
```json
{
  "device_id": "f25e8f4b-...",
  "is_full": true,
  "status_message": "Rác đầy!",
  "visibility_percent": "3.5%",
  "visibility_ratio": 0.035,
  "last_checked_at": "2026-07-30T18:10:00.123456+00:00",
  "image_id": "44444444-4444-4444-4444-444444444444"
}
```

---

### `GET /devices/{device_id}/alerts`

Lấy toàn bộ danh sách cảnh báo dành riêng cho 1 thùng nuôi/thiết bị cụ thể.

**Response `200 OK`:** Mảng danh sách các Alert object của thiết bị đó.

---

## Ảnh (Images)

### `POST /devices/{device_id}/images/upload`

Upload ảnh từ ESP32-CAM lên MinIO object storage. **Hệ thống sẽ tự động kích hoạt pipeline AI kiểm tra mức rác (Waste Level Detection)**. Nếu phát hiện rác đầy (`is_full: true`), hệ thống tự động sinh một bản ghi **Cảnh báo (Alert)** mức `warning` vào CSDL.

**Request:** `multipart/form-data` với field `file` (ảnh jpg/png).

**Response `201 Created`:**
```json
{
  "id": "uuid",
  "device_id": "f25e8f4b-...",
  "file_name": "capture_20260728.jpg",
  "object_key": "devices/f25e8f4b-.../capture_20260728.jpg",
  "content_type": "image/jpeg",
  "waste_analysis": {
    "is_full": true,
    "message": "Rác đầy!",
    "visibility_ratio": 0.035,
    "visibility_percent": "3.5%",
    "bbox": {
      "x_min": 215,
      "y_min": 685,
      "x_max": 690,
      "y_max": 745
    }
  }
}
```

---

### `POST /devices/{device_id}/images/analyze-waste`

Phân tích hình ảnh trực tiếp (On-Demand) bằng AI để kiểm tra dải băng keo tĩnh điện màu đen xem rác đã đầy hay chưa mà không cần lưu vào MinIO.

**Request:** `multipart/form-data` với field `file` (ảnh jpg/png).

**Response `200 OK`:**
```json
{
  "is_full": true,
  "message": "Rác đầy!",
  "visibility_ratio": 0.035,
  "visibility_percent": "3.5%",
  "bbox": {
    "x_min": 215,
    "y_min": 685,
    "x_max": 690,
    "y_max": 745
  }
}
```

---

### `GET /devices/{device_id}/images`

Lấy danh sách ảnh đã upload của thiết bị.

**Response `200 OK`:** Mảng các object ảnh như trên.

---

### `GET /devices/{device_id}/images/{image_id}/url`

Lấy **Presigned URL** để xem/download ảnh trực tiếp từ MinIO (URL có thời hạn 1 giờ).

**Response `200 OK`:**
```json
{
  "url": "https://minio.../bsl-images/devices/...?X-Amz-Signature=..."
}
```

---

## Người dùng (Users)

### `GET /users`

Lấy danh sách người dùng (chỉ Admin).

---

## Health Check

### `GET /health`

Kiểm tra trạng thái toàn bộ hệ thống. Không cần token.

**Response `200 OK`:**
```json
{
  "status": "ok",
  "environment": "production",
  "database": { "host": "postgres", "port": 5432, "database": "bsl" },
  "mqtt": {
    "host": "mosquitto",
    "port": 1883,
    "consumer_active": true,
    "broker_connected": true
  },
  "minio": { "endpoint": "minio:9000" },
  "workers": { "command_lifecycle": true }
}
```

---

## Hướng dẫn tích hợp Frontend

### 1. Cài đặt Axios

```bash
npm install axios
```

### 2. Tạo API Client

```typescript
// lib/api.ts
import axios from 'axios';

const BASE_URL = 'https://7689-2402-800-6236-90db-6c91-5139-3848-a44.ngrok-free.app';

export const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    // ngrok free cần header này để bypass warning page
    'ngrok-skip-browser-warning': 'true',
  },
});

// Tự động đính kèm JWT token vào mọi request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Tự động redirect về login nếu token hết hạn
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('access_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
```

### 3. Ví dụ sử dụng

```typescript
// Đăng nhập
const { data } = await api.post('/auth/login', {
  email: 'admin@example.com',
  password: '123456'
});
localStorage.setItem('access_token', data.access_token);

// Lấy danh sách thiết bị
const { data: devices } = await api.get('/devices');

// Lấy telemetry 100 bản ghi gần nhất
const { data: telemetry } = await api.get(`/devices/${deviceId}/telemetry?limit=100`);

// Gửi lệnh điều khiển
const { data: command } = await api.post(`/devices/${deviceId}/commands`, {
  command: 'fan_on',
  payload: { speed: 80 }
});
```

---

## Lưu ý quan trọng cho Frontend

1. **Header bắt buộc khi dùng ngrok:** Thêm `ngrok-skip-browser-warning: true` vào tất cả request để tránh trang warning của ngrok chặn response.
2. **JWT hết hạn sau 60 phút** — cần implement auto-refresh hoặc redirect về login.
3. **CORS:** Backend đã cấu hình cho phép tất cả origin (`*`) ở môi trường development này.
4. **Định dạng UUID:** Tất cả `device_id` trong path là UUID v4, không phải chuỗi `BSFL_BIN_01`.
5. **Presigned URL ảnh** chỉ có hiệu lực 1 giờ — không cache vĩnh viễn, cần gọi lại `/url` khi cần hiển thị.
