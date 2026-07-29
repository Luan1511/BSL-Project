# Báo cáo tổng kết backend BSL

## Đã hoàn thành

- **Cấu trúc Backend & Core Architecture:**
	- Dựng được cấu trúc backend FastAPI chuẩn kiến trúc Repository -> Service -> Router.
	- Hoàn thiện phần core nền tảng: `config`, `logging`, `exceptions`, `database engine/session`, `SQLAlchemy Base`, `security helper` cho bcrypt và JWT.
	- Đã tạo đầy đủ các models chính: `users`, `devices`, `device_status`, `telemetry`, `commands`, `alerts`, `images`, `ota_updates`.
	- Tạo Alembic skeleton và migration initial.
	- Xây dựng các Repository và Service cho user, device, telemetry, command, alert, image.
	- Tạo router API cho: `/auth/login`, `/auth/register`, `/devices`, `/devices/{id}`, `/devices/{id}/telemetry`, `/devices/{id}/commands`, `/devices/{id}/images`, `/devices/{id}/images/upload`, `/devices/{id}/images/{image_id}/url`, `/alerts`, `/users`, `/mqtt/status`, `/mqtt/publish`.
	- Thêm JWT protection cho các route quản trị và seed admin mặc định (`admin@example.com` / `123456`).
	- Cập nhật FastAPI startup sang `lifespan` chuẩn.

- **Tích hợp MinIO SDK (Object Storage) hoàn chỉnh:**
	- Xây dựng `StorageService` bất đồng bộ: chạy các tác vụ SDK MinIO trong thread executor, không làm block event loop của FastAPI.
	- Hỗ trợ đầy đủ các tính năng: `upload_bytes`, `upload_fileobj`, `get_presigned_url` (cấp URL tải ảnh ngắn hạn cho frontend), `delete_object` và `stat_object`.
	- Hỗ trợ cơ chế **Graceful Fallback**: Khi dịch vụ MinIO tạm thời gián đoạn, backend tự động lưu vết metadata vào CSDL để không mất dữ liệu.
	- Hoàn thiện API `POST /devices/{id}/images/upload` nhận multipart `UploadFile` đẩy trực tiếp ảnh lên MinIO bucket `bsl-images` và lưu metadata vào DB. Đã kiểm thử upload thực tế thành công.

- **Hạ tầng MQTT Consumer / Publisher Production:**
	- Viết lại `MQTTClient` tích hợp **LWT (Last Will & Testament)** tự động phát tin nhắn `offline` khi kết nối ngắt đột ngột, kèm cơ chế tự động kết nối lại **Exponential Backoff** (1s -> 60s) và Thread-safe publish.
	- `MQTTConsumer` đăng ký tất cả wildcard topics (`bsl/+/telemetry`, `bsl/+/heartbeat`, `bsl/+/status`, `bsl/+/cmd/ack`), xử lý tin nhắn bất đồng bộ an toàn luồng với `asyncio.run_coroutine_threadsafe`.
	- `MQTTPublisher` hỗ trợ phát hành tin nhắn Telemetry, Command (QoS1), Heartbeat, Status và OTA.

- **Vòng đời lệnh (Command Lifecycle) & Retry Background Worker:**
	- Triển khai đầy đủ quy trình vòng đời của lệnh: `pending` -> `sent` -> `acked` -> `timeout` -> `failed`.
	- Hỗ trợ **Idempotency Key** ngăn chặn tạo trùng lặp lệnh từ client.
	- Xây dựng **Background Worker (`command_worker.py`)** tích hợp vào FastAPI `lifespan`: tự động quét các lệnh `sent` vượt quá window timeout (30s), tự động thực hiện Retry lại qua MQTT với QoS1 (tối đa 3 lần), nếu vượt quá số lần retry sẽ tự động đánh dấu `failed`.

- **Mở rộng bộ kiểm thử (Test Suite):**
	- Đã mở rộng test suite từ 5 test cases ban đầu lên **32 test cases (100% PASSED)**.
	- Bao phủ đầy đủ: Security (bcrypt/JWT), Auth endpoints, Device/Command/Telemetry endpoints, MQTT Client & Consumer, Storage Service (với fallback logic), Image upload & Presigned URL.

## Chưa hoàn thành / Các công việc kế tiếp

- Chưa chuyển runtime sang Alembic migration chuẩn trong startup (hiện backend vẫn tự tạo bảng với `Base.metadata.create_all` khi khởi động để phục vụ dev).
- Chưa có file `docker-compose.yaml` chính thức trong repo (đã có mẫu cấu hình YAML trong `README.md`).
- Chưa triển khai đầy đủ các cấu hình nâng cao của TimescaleDB (Hypertables, retention policy, compression policy, continuous aggregates) bằng SQL migration chạy thật trên database.
- Chưa triển khai Frontend Next.js.

## Kết quả kiểm thử

- `pytest`: **32 passed**, 0 failed (thời gian thực thi ~2.5 giây).

## Ghi chú kiểm thử thực tế

- **Login API:** Nhận JWT Token thành công khi đăng nhập với admin seed.
- **MinIO Storage:** Đã kết nối thành công với MinIO Server (`localhost:9000`), tự động tạo bucket `bsl-images` và upload thành công ảnh thật thu được ETag.
- **MQTT & Background Worker:** Khi khởi chạy server uvicorn, MQTT Consumer và Command Lifecycle Worker tự động kích hoạt, theo dõi timeout và xử lý retry đúng đặc tả.
