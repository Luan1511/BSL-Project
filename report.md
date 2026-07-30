# Báo cáo tổng kết backend BSL

## Đã hoàn thành

- **Cấu trúc Backend & Core Architecture:**
	- Dựng được cấu trúc backend FastAPI chuẩn kiến trúc Repository -> Service -> Router.
	- Hoàn thiện phần core nền tảng: `config`, `logging`, `exceptions`, `database engine/session`, `SQLAlchemy Base`, `security helper` cho bcrypt và JWT.
	- Đã tạo đầy đủ các models chính: `users`, `devices`, `device_status`, `telemetry`, `commands`, `alerts`, `images`, `ota_updates`.
	- Hỗ trợ thiết lập tọa độ địa lý `lat` (Latitude) và `long` (Longitude) thủ công cho từng thiết bị (`Device`), có validation tự động (`-90 <= lat <= 90`, `-180 <= long <= 180`).
	- Thêm API `PATCH /devices/{device_id}` hỗ trợ cập nhật từng phần (partial update) bao gồm vị trí, tọa độ, tên thiết bị.
	- Tạo Alembic migration skeleton (`20260725_initial.py`).
	- Xây dựng các Repository và Service cho user, device, telemetry, command, alert, image.
	- Tạo router API cho: `/auth/login`, `/auth/register`, `/devices`, `/devices/{id}`, `/devices/{id}/telemetry`, `/devices/{id}/commands`, `/devices/{id}/images`, `/devices/{id}/images/upload`, `/devices/{id}/images/{image_id}/url`, `/alerts`, `/users`, `/mqtt/status`, `/mqtt/publish`.
	- Thêm JWT protection cho các route quản trị và seed admin mặc định (`admin@example.com` / `123456`).
	- Cập nhật FastAPI startup sang `lifespan` chuẩn.
	- Kích hoạt `CORSMiddleware` (cho phép tất cả origins, methods, headers) và bổ sung root route `@app.get("/")` để chống lỗi 404/405 khi thử nghiệm qua ngrok hoặc Zalo webview.

- **Tích hợp MinIO SDK (Object Storage) & Pipeline AI Kiểm tra rác đầy:**
	- Xây dựng `StorageService` bất đồng bộ: chạy các tác vụ SDK MinIO trong thread executor, không làm block event loop của FastAPI.
	- Hỗ trợ đầy đủ các tính năng: `upload_bytes`, `upload_fileobj`, `get_presigned_url` (cấp URL tải ảnh ngắn hạn cho frontend), `delete_object` và `stat_object`.
	- Tích hợp **`WasteLevelService`** tích hợp module AI thị giác máy tính (`opencv-python-headless` & `numpy`): Tự động phát hiện dải băng keo tĩnh điện màu đen trong thùng nuôi BSF, tính toán tỉ lệ che phủ `visibility_ratio`.
	- Khi thực hiện upload ảnh qua `POST /devices/{id}/images/upload`, hệ thống tự động phân tích mức rác bất đồng bộ qua `asyncio.to_thread`. Khi phát hiện rác đầy (`is_full == True`), Backend tự động kích hoạt tạo một bản ghi **Cảnh báo (Alert)** mức `warning` trong CSDL.
	- Bổ sung API `POST /devices/{id}/images/analyze-waste` để cho phép phân tích mức rác trực tiếp (On-demand) từ ảnh bất kỳ.

- **Hạ tầng MQTT Consumer / Publisher Production:**
	- Viết lại `MQTTClient` tích hợp **LWT (Last Will & Testament)** tự động phát tin nhắn `offline` khi kết nối ngắt đột ngột, kèm cơ chế tự động kết nối lại **Exponential Backoff** (1s -> 60s) và Thread-safe publish.
	- `MQTTConsumer` đăng ký tất cả wildcard topics (`bsl/+/telemetry`, `bsl/+/heartbeat`, `bsl/+/status`, `bsl/+/cmd/ack`), xử lý tin nhắn bất đồng bộ an toàn luồng với `asyncio.run_coroutine_threadsafe`.
	- `MQTTConsumer` đã được liên kết với `TelemetryService` và `CommandService`, tự động tra cứu `device_id` từ string identifier (`BSFL_BIN_01`) sang UUID primary key và lưu dữ liệu telemetry vào TimescaleDB.
	- `MQTTPublisher` hỗ trợ phát hành tin nhắn Telemetry, Command (QoS1), Heartbeat, Status và OTA.

- **Vòng đời lệnh (Command Lifecycle) & Retry Background Worker:**
	- Triển khai đầy đủ quy trình vòng đời của lệnh: `pending` -> `sent` -> `acked` -> `timeout` -> `failed`.
	- Hỗ trợ **Idempotency Key** ngăn chặn tạo trùng lặp lệnh từ client.
	- Xây dựng **Background Worker (`command_worker.py`)** tích hợp vào FastAPI `lifespan`: tự động quét các lệnh `sent` vượt quá window timeout (30s), tự động thực hiện Retry lại qua MQTT với QoS1 (tối đa 3 lần), nếu vượt quá số lần retry sẽ tự động đánh dấu `failed`.

- **Quản lý Hạ tầng Container & Database:**
	- Chuẩn hóa file `docker-compose.yaml` tích hợp đầy đủ 5 dịch vụ: `postgres` (TimescaleDB), `pgadmin`, `minio`, `mosquitto` (MQTT Broker), và `backend` (FastAPI).
	- Toàn bộ dịch vụ hỗ trợ cơ chế tự khởi động lại (`restart: unless-stopped`) và có cấu hình healthcheck tự động.
	- Script khởi tạo CSDL (`database/init/001_create_base_tables.sql` đến `005_views_and_functions.sql`) tạo đầy đủ bảng cơ sở, hypertables, continuous aggregates và seed data.

- **Mở rộng bộ kiểm thử (Test Suite):**
	- Đã hoàn thiện **32 test cases (100% PASSED)**.
	- Bao phủ đầy đủ: Security (bcrypt/JWT), Auth endpoints, Device/Command/Telemetry endpoints, MQTT Client & Consumer, Storage Service (với fallback logic), Image upload & Presigned URL.

- **Quản lý Mã nguồn (Git & Repository):**
	- Khởi tạo Repository Git chuẩn hóa `.gitignore` loại trừ các tập tin nhạy cảm (`.env`), tập tin dữ liệu thô của database (`database/data/`), cache Python và logs.
	- Đã đẩy toàn bộ mã nguồn lên GitHub Private Repository: `https://github.com/Luan1511/BSL-Project.git`.

## Đã kiểm thử thực tế (Manual Testing Verification)

- **Login API:** Nhận JWT Token thành công khi đăng nhập với admin seed (`admin@example.com` / `123456`).
- **MinIO Storage:** Đã kết nối thành công với MinIO Server (`localhost:9000`), tự động tạo bucket `bsl-images` và upload thành công ảnh thật thu được ETag.
- **MQTT Publishing & DB Persistence:** Đã test thành công việc publish gói tin telemetry từ **MQTT Explorer** (topic `bsl/BSFL_BIN_01/telemetry`), backend nhận tin nhắn và lưu chính xác các chỉ số (`weight`, `raw_weight`, `nh3`) vào TimescaleDB.
- **Telemetry Query API:** API `GET /devices/{id}/telemetry` trả về danh sách lịch sử đo lường chuẩn JSON kèm mốc thời gian ISO 8601.
- **Device Patch API:** Test thành công việc cập nhật tọa độ thủ công `lat: 10.7769`, `long: 106.7009` qua `PATCH /devices/{device_id}`.
- **CORS & Options Request:** Đã nghiệm thu thành công preflight request `OPTIONS /devices` từ trình duyệt cross-origin.

## Các công việc kế tiếp (Next Steps)

- Triển khai Frontend (Next.js) kết nối với Backend API công khai qua Ngrok.
- Cấu hình đếm mẫu / hiển thị trực quan dữ liệu cảm biến thời gian thực trên giao diện Dashboard.
- Đóng gói và chạy thử nghiệm hạ tầng Docker trên thiết bị phần cứng mục tiêu (Raspberry Pi 4 / Ubuntu Server).

## Kết quả kiểm thử tự động

- `pytest`: **35 passed**, 0 failed.
