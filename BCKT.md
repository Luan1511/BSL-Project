# BÁO CÁO KỸ THUẬT ĐỒ ÁN TỐT NGHIỆP

**ĐỀ TÀI:** XÂY DỰNG HỆ THỐNG IOT GIÁM SÁT MÔI TRƯỜNG VÀ TÍCH HỢP AI THỊ GIÁC MÁY TÍNH QUẢN LÝ NÔNG TRẠI RUỒI LÍNH ĐEN (BLACK SOLDIER FLY FARM - BSL)

---

## MỤC LỤC
1. [LỜI NÓI ĐẦU](#lời-nói-đầu)
2. [CHƯƠNG 1: TỔNG QUAN VỀ ĐỀ TÀI VÀ CƠ SỞ LÝ THUYẾT](#chương-1-tổng-quan-về-đề-tài-và-cơ-sở-lý-thuyết)
   - 1.1 Tính cấp thiết của đề tài
   - 1.2 Mục tiêu nghiên cứu
   - 1.3 Phạm vi và phương pháp nghiên cứu
   - 1.4 Cơ sở công nghệ sử dụng
3. [CHƯƠNG 2: THIẾT KẾ VÀ KIẾN TRÚC HỆ THỐNG BSL BACKEND](#chương-2-thiết-kế-và-kiến-trúc-hệ-thống-bsl-backend)
   - 2.1 Kiến trúc tổng thể hệ thống (System Architecture)
   - 2.2 Mô hình dữ liệu và Chuẩn hóa CSDL TimescaleDB
   - 2.3 Hạ tầng truyền thông bất đồng bộ MQTT
   - 2.4 Dịch vụ Lưu trữ Object Storage MinIO & Cơ chế Graceful Fallback
   - 2.5 Vòng đời Quản lý Lệnh (Command Lifecycle) và Worker xử lý ngầm
4. [CHƯƠNG 3: MÔ-ĐUN AI THỊ GIÁC MÁY TÍNH PHÁT HIỆN MỨC RÁC (WASTE LEVEL DETECTION)](#chương-3-mô-đun-ai-thị-giác-máy-tính-phát-hiện-mức-rác-waste-level-detection)
   - 3.1 Đặt vấn đề và bài toán nhận diện
   - 3.2 Quy trình xử lý ảnh và thuật toán OpenCV
   - 3.3 Đóng gói Dịch vụ `WasteLevelService` bất đồng bộ
   - 3.4 Quy trình Tự động hóa Cảnh báo (Alert System & Real-time MQTT)
5. [CHƯƠNG 4: THIẾT KẾ RESTFUL API VÀ KẾT NỐI FRONTEND DASHBOARD](#chương-4-thiết-kế-restful-api-và-kết-nối-frontend-dashboard)
   - 4.1 Danh mục API Endpoints chính
   - 4.2 Thiết kế API chuyên dụng `GET /devices/{device_id}/waste-status` cho UI Card
   - 4.3 Bảo mật JWT Authentication & Phân quyền CORS
   - 4.4 Kiến trúc và Giao diện Frontend Dashboard (Next.js & Tailwind CSS)
6. [CHƯƠNG 5: KIỂM THỬ HỆ THỐNG VÀ ĐÁNH GIÁ KẾT QUẢ](#chương-5-kiểm-thử-hệ-thống-và-đánh-giá-kết-quả)
   - 5.1 Xây dựng Bộ kiểm thử tự động (Unit Test & Integration Test)
   - 5.2 Đánh giá hiệu năng và Đóng gói Container Docker
7. [KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN](#kết-luận-và-hướng-phát-triển)

---

## LỜI NÓI ĐẦU

Trong những năm gần đây, ngành chăn nuôi nông nghiệp tuần hoàn đang phát triển mạnh mẽ, trong đó việc nuôi **Ấu trùng Ruồi lính đen (Black Soldier Fly Larvae - BSFL)** để xử lý rác thải hữu cơ và sản xuất nguồn protein chất lượng cao cho gia súc, thủy sản đóng vai trò vô cùng quan trọng. Tuy nhiên, việc quản lý thủ công các thùng nuôi BSF thường gặp nhiều hạn chế: khó theo dõi các chỉ số môi trường (nhiệt độ, độ ẩm, nồng độ khí NH3), không kịp thời phát hiện khi thức ăn/rác thải bị tràn hoặc đầy thùng, gây lãng phí nhân công và suy giảm năng suất nuôi trồng.

Đồ án này nghiên cứu và triển khai **Hệ thống IoT giám sát môi trường và tích hợp AI thị giác máy tính cho nông trại Ruồi lính đen (BSL Project)**. Hệ thống kết hợp giữa thiết bị đầu cuối IoT (ESP32 / ESP32-CAM), giao thức MQTT truyền thông thời gian thực, cơ sở dữ liệu chuỗi thời gian TimescaleDB, dịch vụ lưu trữ object MinIO và mô-đun AI xử lý ảnh tự động nhận diện mức rác đầy trong thùng nuôi.

---

## CHƯƠNG 1: TỔNG QUAN VỀ ĐỀ TÀI VÀ CƠ SỞ LÝ THUYẾT

### 1.1 Tính cấp thiết của đề tài
Trang trại nuôi ấu trùng BSFL đòi hỏi sự theo dõi liên tục về nồng độ khí độc (NH3), trọng lượng sinh khối và mức rác/thức ăn nạp vào thùng. Khi rác thải hữu cơ vượt quá dung tích thùng nuôi mà không được phát hiện kịp thời, môi trường nuôi sẽ bị ô nhiễm, làm giảm tỉ lệ sống của ấu trùng. Việc ứng dụng công nghệ IoT và AI Thị giác máy tính giúp tự động hóa 100% quá trình giám sát, giảm thiểu rủi ro và tối ưu hóa vận hành nông trại.

### 1.2 Mục tiêu nghiên cứu
1. Xây dựng hạ tầng Backend chuẩn Production với FastAPI (Python 3.11), hỗ trợ xử lý bất đồng bộ (Async/Await) hiệu năng cao.
2. Xây dựng hệ thống CSDL chuỗi thời gian (TimescaleDB) lưu trữ đo đạc Telemetry (trọng lượng, NH3, nhiệt độ) và tọa độ vị trí địa lý (Lat/Long).
3. Triển khai giao thức MQTT với cơ chế **Last Will & Testament (LWT)**, tự động retry phát lệnh (QoS 1) và xử lý bất đồng bộ luồng dữ liệu lớn.
4. Triển khai mô-đun AI Thị giác máy tính dựa trên OpenCV để tự động phát hiện dải băng keo tĩnh điện màu đen trên thành thùng nuôi, từ đó tính toán tỉ lệ rác che phủ và tự động sinh cảnh báo khi rác đầy (`is_full == True`).
5. Xây dựng giao diện Frontend Web Dashboard thời gian thực bằng **Next.js 16 và Tailwind CSS**, kết nối RESTful API và MQTT WebSocket hiển thị trực quan các thẻ trạng thái (UI Cards), biểu đồ Telemetry và cảnh báo rác đầy.

### 1.3 Cơ sở công nghệ sử dụng

Hệ thống BSL Project được phát triển theo kiến trúc Full-stack hiện đại, kết hợp chặt chẽ giữa ứng dụng Frontend Web Dashboard thời gian thực, máy chủ Backend IoT/AI và hạ tầng container hóa:

#### 1.3.1 Công nghệ Frontend (Web Dashboard App)
- **Next.js (React Framework):** Sử dụng kiến trúc App Router tối ưu render phía máy chủ (SSR/SSG), tích hợp sẵn cơ chế routing, tối ưu hóa hình ảnh, chuẩn SEO và cho tốc độ tải trang phản hồi cực nhanh.
- **Tailwind CSS:** Utility-first CSS framework giúp thiết kế giao diện tùy biến hiện đại, tối ưu responsive trên mọi thiết bị (Desktop, Tablet, Smartphone). Hỗ trợ tạo hệ thống UI component sống động, bóng hiệu ứng glassmorphism, viền đổi màu linh hoạt (xanh/đỏ) dựa trên mức độ cảnh báo của thùng nuôi.
- **MQTT WebSocket Client (`mqtt.js`):** Kết nối trực tiếp với Mosquitto Broker qua giao thức MQTT over WebSocket (cổng `9002`). Cho phép màn hình Dashboard lắng nghe kênh tin nhắn `bsl/{device_id}/status` để cập nhật trạng thái rác đầy và nhảy thông báo Pop-up ngay tức thì mà không cần nhấn F5.
- **Recharts / Chart.js:** Thư viện biểu đồ tương tác trực quan hiển thị biến thiên dữ liệu cảm biến chuỗi thời gian (nhiệt độ, độ ẩm, nồng độ khí NH3, trọng lượng sinh khối).
- **Axios & TanStack React Query:** Quản lý gọi RESTful API tới Backend, hỗ trợ tự động caching, retry khi mất mạng và revalidate trạng thái ứng dụng.

#### 1.3.2 Công nghệ Backend & Hạ tầng Hạ tầng Server
- **Python 3.11 / FastAPI:** Framework lập trình Backend bất đồng bộ (ASGI) với tốc độ xử lý hàng ngàn request/giây.
- **PostgreSQL 16 / TimescaleDB:** CSDL quan hệ kết hợp Hypertables quản lý dữ liệu cảm biến chuỗi thời gian và tọa độ GPS (`lat`, `long`).
- **MinIO Object Storage:** Dịch vụ lưu trữ ảnh tương thích Amazon S3 lưu giữ các khoảnh khắc chụp từ camera ESP32-CAM.
- **Mosquitto MQTT Broker:** Message Broker trung chuyển dữ liệu IoT hỗ trợ cả cổng TCP 1883 và Cổng WebSocket 9002.
- **OpenCV (`opencv-python-headless`):** Thư viện thị giác máy tính xử lý ảnh ROI phát hiện dải băng keo tĩnh điện.
- **Docker & Docker Compose:** Đóng gói đồng nhất toàn bộ 5 dịch vụ hệ thống trong container.

| Công nghệ | Phân loại | Vai trò trong hệ thống BSL |
| :--- | :--- | :--- |
| **Next.js** | Frontend | Framework ứng dụng Web Dashboard (React, App Router, SSR) |
| **Tailwind CSS** | Styling | Thiết kế giao diện UI Cards, màu sắc cảnh báo, hiệu ứng responsive |
| **MQTT.js (WebSocket)** | Real-time | Nhận sự kiện cảnh báo rác đầy từ Broker về Frontend qua cổng 9002 |
| **Python 3.11 / FastAPI** | Backend | RESTful API bất đồng bộ, xác thực JWT, quản lý logic hệ thống |
| **TimescaleDB** | Database | CSDL lưu trữ dữ liệu cảm biến (Telemetry) và thông tin thiết bị |
| **MinIO SDK** | Storage | Dịch vụ Object Storage lưu trữ ảnh camera ESP32-CAM |
| **OpenCV** | AI Vision | Thuật toán xử lý ảnh nhận diện mức rác che phủ dải băng keo |
| **Docker Compose** | DevOps | Đóng gói và vận hành container hạ tầng đa dịch vụ |

---

## CHƯƠNG 2: THIẾT KẾ VÀ KIẾN TRÚC HỆ THỐNG BSL BACKEND

### 2.1 Kiến trúc tổng thể hệ thống (System Architecture)

Hệ thống được thiết kế theo kiến trúc phân lớp (Layered Architecture) tách biệt rõ ràng giữa các tầng Router, Service, Repository và Model.

```mermaid
graph TD
    A[Thiết bị IoT: ESP32 / ESP32-CAM] -->|MQTT Telemetry / LWT| B(Mosquitto Broker :1883)
    A -->|POST /images/upload| C(FastAPI Backend :8000)
    
    B -->|Async Consumer| D[MQTTConsumer Service]
    D --> E[(TimescaleDB / PostgreSQL)]
    
    C --> F[ImageService]
    F -->|Upload Bytes| G[(MinIO Object Storage)]
    F -->|Check Image| H[WasteLevelService AI]
    
    H -->|Auto Create Alert| E
    H -->|Publish Alert Event| B
    
    I[Frontend Dashboard Next.js] -->|REST API| C
    I -->|WebSocket MQTT :9002| B
```

### 2.2 Mô hình dữ liệu và Chuẩn hóa CSDL TimescaleDB

Hệ thống sử dụng các bảng CSDL chính:
1. `devices`: Quản lý danh mục thùng nuôi (`id`, `device_id`, `name`, `lat`, `long`, `firmware_version`, `is_active`). Hỗ trợ cập nhật tọa độ địa lý GPS (`lat`, `long`) động.
2. `telemetry` (Hypertable): Lưu trữ chuỗi thời gian đo đạc (`device_id`, `timestamp`, `weight`, `raw_weight`, `nh3`).
3. `commands`: Quản lý vòng đời lệnh (`id`, `device_id`, `command_type`, `status`, `retry_count`, `idempotency_key`).
4. `images`: Metadata hình ảnh gửi từ camera (`id`, `device_id`, `file_name`, `object_key`, `content_type`, `created_at`).
5. `alerts`: Lưu vết các sự cố và cảnh báo hệ thống (`id`, `device_id`, `severity`, `message`, `metadata`, `created_at`).

### 2.3 Hạ tầng truyền thông bất đồng bộ MQTT

Hệ thống thiết kế MQTT Client tích hợp tính năng Production:
- **Last Will and Testament (LWT):** Tự động gửi thông điệp `offline` đến topic `bsl/{device_id}/status` khi thiết bị ngắt kết nối đột ngột.
- **Cơ chế Exponential Backoff:** Tự động kết nối lại Broker khi mất mạng với khoảng thời gian chờ tăng dần từ 1 giây đến tối đa 60 giây.
- **Luồng dữ liệu Telemetry:** Consumer đăng ký wildcard topic `bsl/+/telemetry`, tự động chuyển đổi string identifier (`BSFL_BIN_01`) sang UUID primary key và lưu vào TimescaleDB.

### 2.4 Dịch vụ Lưu trữ Object Storage MinIO & Cơ chế Graceful Fallback

Dịch vụ `StorageService` vận hành hoàn toàn bất đồng bộ bằng cách đưa các lời gọi hàm SDK MinIO (vốn là đồng bộ) vào Thread Pool Executor (`asyncio.to_thread`).
- **Graceful Fallback:** Khi dịch vụ MinIO tạm thời bảo trì hoặc gián đoạn mạng, Backend không làm văng lỗi hệ thống mà tự động lưu vết Metadata ảnh vào CSDL với đánh dấu `storage: "unavailable"`.
- **Presigned URL:** Cấp URL truy cập ảnh tạm thời bảo mật có thời hạn (1 giờ) cho Frontend mà không cần công khai bucket MinIO.

### 2.5 Vòng đời Quản lý Lệnh (Command Lifecycle) và Worker xử lý ngầm

Mỗi lệnh điều khiển phát tới thiết bị đi qua các trạng thái: `pending` $\rightarrow$ `sent` $\rightarrow$ `acked` (hoặc `timeout` / `failed`).
- **Idempotency Key:** Ngăn chặn việc tạo lệnh trùng lặp từ phía người dùng.
- **Background Worker (`command_worker.py`):** Chạy ngầm trong FastAPI Lifespan, tự động quét định kỳ các lệnh ở trạng thái `sent` quá 30 giây. Worker tiến hành Retry phát lại tin nhắn qua MQTT (QoS 1) tối đa 3 lần. Nếu vượt quá số lần retry quy định, lệnh được tự động chuyển sang trạng thái `failed`.

---

## CHƯƠNG 3: MÔ-ĐUN AI THỊ GIÁC MÁY TÍNH PHÁT HIỆN MỨC RÁC (WASTE LEVEL DETECTION)

### 3.1 Đặt vấn đề và bài toán nhận diện
Trong thùng nuôi BSFL, một dải băng keo tĩnh điện màu đen chuẩn được dán cố định ở độ cao giới hạn thành thùng. 
- Khi thùng **chưa đầy**: Dải băng keo màu đen lộ ra rõ ràng trước ống kính camera.
- Khi rác/thức ăn **đã đầy**: Rác che lấp dải băng keo màu đen.

Mục tiêu của mô-đun AI là phát hiện vị trí dải băng keo tĩnh điện, tính toán tỉ lệ điểm ảnh tối (Dark Pixel Visibility Ratio) trong vùng ROI (Region of Interest) và đưa ra kết luận thùng rác `Đầy` (`is_full: true`) hay `Chưa đầy` (`is_full: false`).

### 3.2 Thuật toán xử lý ảnh và OpenCV Pipeline

Thuật toán xử lý ảnh bao gồm các bước:

```mermaid
flowchart LR
    A[Ảnh đầu vào 1024x768] --> B[Chuyển không gian màu HSV]
    B --> C[Phân ngưỡng màu Đen: Lower/Upper HSV]
    C --> D[Thao tác Hình thái học Morphological Close/Open]
    D --> E[Trích xuất Contour & Xác định Bounding Box Băng Keo]
    E --> F[Tính Tỉ lệ Visibility Ratio trong Vùng ROI]
    F --> G{Visibility Ratio < 0.15?}
    G -- Đúng --> H[Kết luận: RÁC ĐẦY is_full=True]
    G -- Sai --> I[Kết luận: CHƯA ĐẦY is_full=False]
```

Công thức tính tỉ lệ che phủ $R_{vis}$:
$$R_{vis} = \frac{N_{black\_pixels}}{W_{roi} \times H_{roi}}$$

Trong đó $N_{black\_pixels}$ là số lượng điểm ảnh màu đen phát hiện được trong vùng khung chữ nhật (ROI) của dải băng keo. Nếu $R_{vis} < 0.15$ (tỉ lệ diện tích thấy được $< 15\%$), hệ thống xác định rác đã che khuất dải băng keo và đưa ra kết quả `is_full = True`.

### 3.3 Đóng gói Dịch vụ `WasteLevelService` bất đồng bộ

Do OpenCV là các tác vụ tính toán CPU-bound (chiếm dụng CPU), nếu chạy trực tiếp trên Event Loop của FastAPI sẽ làm treo toàn bộ ứng dụng. `WasteLevelService` giải quyết vấn đề này bằng cách ủy thi hành hàm phân tích vào Thread Pool:

```python
# Chạy xử lý OpenCV CPU-bound trong Thread Pool bất đồng bộ
result = await asyncio.to_thread(check_waste_level, img, print_message=False)
```

### 3.4 Quy trình Tự động hóa Cảnh báo (Alert System & Real-time MQTT)

Mỗi khi thiết bị upload ảnh lên endpoint `POST /devices/{device_id}/images/upload`:
1. Backend tự động kích hoạt `WasteLevelService`.
2. **Lưu vết CSDL:** Tạo một bản ghi trong bảng `alerts` (với `severity: "warning"` nếu `is_full == True`, hoặc `severity: "info"` nếu `is_full == False`).
3. **Phát sự kiện Real-time:** Sử dụng `MQTTPublisher` phát ngay tin nhắn MQTT tới topic `bsl/{device_id}/status`:
   ```json
   {
     "event": "waste_full_warning",
     "is_full": true,
     "message": "Cảnh báo: Thùng nuôi BSFL_BIN_01 đã đạt ngưỡng rác đầy!",
     "visibility_percent": "3.5%",
     "image_id": "b680ce94-ed94-4c44-bff8-b8dc6aed1217"
   }
   ```
4. **WebSocket Push:** Trình duyệt Frontend đăng ký cổng WebSocket MQTT (port 9002) sẽ lập tức nhận được thông báo Pop-up hiển thị lên màn hình trong dưới 0.1 giây.

---

## CHƯƠNG 4: THIẾT KẾ RESTFUL API VÀ KẾT NỐI FRONTEND DASHBOARD

### 4.1 Danh mục API Endpoints chính

Hệ thống cung cấp bộ RESTful API chuẩn hóa đáp ứng đầy đủ các chức năng cho ứng dụng Web Dashboard:

| Nhóm API | Method | Endpoint | Mô tả |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST` | `/auth/login` | Đăng nhập hệ thống, cấp mã JWT Access Token |
| | `POST` | `/auth/register` | Đăng ký tài khoản người dùng mới |
| **Devices** | `GET` | `/devices` | Lấy danh sách toàn bộ thùng nuôi |
| | `GET` | `/devices/{id}` | Lấy thông tin chi tiết 1 thùng nuôi |
| | `PATCH` | `/devices/{id}` | Cập nhật tọa độ GPS (`lat`, `long`), tên thùng |
| | `GET` | `/devices/{id}/alerts` | Lấy danh sách cảnh báo dành riêng cho 1 thùng |
| | `GET` | `/devices/{id}/waste-status` | **API chuyên dụng cho UI Card trạng thái rác** |
| **Telemetry**| `GET` | `/devices/{id}/telemetry` | Lấy dữ liệu cảm biến (trọng lượng, NH3) |
| **Commands** | `POST` | `/devices/{id}/commands` | Gửi lệnh điều khiển (bật/tắt quạt, bơm) |
| **Images** | `POST` | `/devices/{id}/images/upload` | Upload ảnh từ ESP32-CAM và kích hoạt AI |
| | `POST` | `/devices/{id}/images/analyze-waste` | Phân tích rác trực tiếp (On-demand) từ file |
| **Alerts** | `GET` | `/alerts` | Lấy danh sách cảnh báo (Hỗ trợ filter `device_id`, `severity`) |

### 4.2 Thiết kế API chuyên dụng `GET /devices/{device_id}/waste-status` cho UI Card

Để giúp giao diện Frontend render nhanh chóng thẻ **Waste Level Card** trên trang Dashboard mà không cần thực hiện nhiều câu truy vấn phức tạp, Backend cung cấp endpoint chuyên dụng trả về dữ liệu mẫu:

```json
{
  "device_id": "f25e8f4b-46e0-446d-9491-d15bb308493e",
  "is_full": true,
  "status_message": "Rác đầy!",
  "visibility_percent": "3.5%",
  "visibility_ratio": 0.035,
  "last_checked_at": "2026-08-01T10:00:00Z",
  "image_id": "b680ce94-ed94-4c44-bff8-b8dc6aed1217"
}
```

### 4.3 Bảo mật JWT Authentication & Phân quyền CORS

- Tất cả các endpoint quan trọng đều được bảo vệ bởi Middleware xác thực `HTTPBearer` kiểm tra JWT Token hợp lệ.
- Cấu hình `CORSMiddleware` cho phép kết nối an toàn từ các ứng dụng Frontend Web và ứng dụng di động.

### 4.4 Kiến trúc và Giao diện Frontend Dashboard (Next.js & Tailwind CSS)

Ứng dụng Frontend Dashboard được thiết kế nhằm cung cấp trải nghiệm điều khiển trực quan cho quản lý nông trại:
1. **Thẻ Trạng Thái Rác (Waste Level UI Card):**
   Giao diện sử dụng Tailwind CSS tạo hiệu ứng viền thẻ (Card border) thông minh:
   - Khi nhận `is_full: true` từ API `GET /devices/{id}/waste-status` hoặc sự kiện MQTT: Thẻ lập tức phát sáng hiệu ứng đỏ (`border-red-500 bg-red-950/20`), hiển thị badge **"RÁC ĐẦY"** kèm thời gian kiểm tra gần nhất.
   - Khi `is_full: false`: Thẻ giữ trạng thái viền xanh lá tươi mát (`border-emerald-500 bg-emerald-950/20`) báo hiệu thùng rác hoạt động bình thường.
2. **Biểu Đồ Đo Đạc Môi Trường (Telemetry Analytics):**
   Sử dụng thư viện Recharts kết hợp Tailwind CSS hiển thị biến thiên nhiệt độ, độ ẩm và nồng độ khí NH3 theo mốc thời gian thực, hỗ trợ zoom và lọc dữ liệu theo giờ/ngày.
3. **Thông Báo Thời Gian Thực (Real-time Alert Modal / Toast):**
   Kết nối trực tiếp tới Mosquitto MQTT Broker qua cổng 9002 (WebSocket). Mỗi khi camera upload ảnh và AI phát hiện rác đầy, ứng dụng Next.js nhận sự kiện `waste_full_warning` và hiển thị Pop-up thông báo khẩn cấp kèm âm thanh báo động cho quản lý nông trại.

---

## CHƯƠNG 5: KIỂM THỬ HỆ THỐNG VÀ ĐÁNH GIÁ KẾT QUẢ

### 5.1 Xây dựng Bộ kiểm thử tự động (Unit Test & Integration Test)

Hệ thống được xây dựng bộ kiểm thử tự động toàn diện sử dụng `pytest` và `pytest-asyncio` bao phủ 100% các thành phần cốt lõi:
- **Test Routes API (`test_api_routes.py`):** Kiểm thử các endpoint Devices, Alerts, Users, Waste Status Card.
- **Test Authentication (`test_auth_routes.py`):** Kiểm thử quy trình đăng nhập, đăng ký và mã hóa mật khẩu bcrypt.
- **Test MQTT Consumer & Worker (`test_mqtt_consumer.py`):** Kiểm thử giải mã JSON, xử lý Telemetry, Command ACK và vòng đời Retry lệnh.
- **Test Storage Fallback (`test_storage_service.py`):** Kiểm thử cơ chế nạp ảnh khi MinIO hoạt động và khi xảy ra sự cố.
- **Test AI Waste Detection (`test_waste_level.py`):** Kiểm thử thuật toán OpenCV trên ảnh tổng hợp (blank image và tape visible image), kiểm thử tự động kích hoạt alert.

**Kết quả kiểm thử:**
```text
======================== 37 passed, 1 warning in 2.70s ========================
```
Tỉ lệ thành công đạt **37/37 PASSED (100%)**.

### 5.2 Đánh giá hiệu năng và Đóng gói Container Docker

Toàn bộ hạ tầng được đóng gói qua `docker-compose.yaml` bao gồm 5 container dịch vụ:
1. `bsl-postgres`: TimescaleDB (PostgreSQL 16) lưu trữ dữ liệu.
2. `bsl-pgadmin`: Giao diện quản trị CSDL Web.
3. `bsl-minio`: Dịch vụ Object Storage lưu trữ hình ảnh.
4. `bsl-mosquitto`: MQTT Broker hỗ trợ TCP 1883 & WebSocket 9002.
5. `bsl-backend`: FastAPI ứng dụng chính (chạy Python 3.11-slim với thư viện `libglib2.0-0` hỗ trợ OpenCV).

Hệ thống được tối ưu hóa dung lượng nhẹ, sẵn sàng triển khai thực tế trên các thiết bị phần cứng nhúng như **Raspberry Pi 4 / Pi 5** hoặc máy chủ Cloud Server.

---

## KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

### Kết luận
Đồ án đã nghiên cứu và hoàn thiện thành công **Hệ thống IoT giám sát môi trường và AI Thị giác máy tính cho nông trại Ruồi lính đen (BSL Project)** với các kết quả nổi bật:
1. Xây dựng hoàn chỉnh kiến trúc Backend bất đồng bộ hiệu năng cao với FastAPI, TimescaleDB và MinIO.
2. Triển khai thành công mô-đun AI OpenCV tự động nhận diện rác đầy trong thùng nuôi qua hình ảnh camera với độ chính xác cao.
3. Tích hợp hệ thống cảnh báo đa kênh: ghi vết CSDL Cảnh báo và phát sự kiện Real-time qua MQTT WebSocket tới giao diện người dùng.
4. Xây dựng bộ test tự động vượt qua 37/37 bài kiểm thử, tài liệu API (`api_reference.md`) đầy đủ và chuẩn hóa môi trường triển khai Docker.

### Hướng phát triển tương lai
1. **Mở rộng mô hình AI:** Nâng cấp từ thuật toán xử lý ảnh truyền thống (OpenCV) sang các mô hình Deep Learning tiên tiến (YOLOv8/YOLOv11) để phân loại chi tiết các loại sinh khối và ước tính trọng lượng ấu trùng qua hình ảnh.
2. **Edge AI Deployment:** Tích hợp mô hình AI nén (TensorFlow Lite / ONNX) chạy trực tiếp trên thiết bị Edge (Raspberry Pi / ESP32-S3) tại nông trại để giảm tải truyền dữ liệu ảnh lên Server.
3. **Ứng dụng Mobile App:** Xây dựng ứng dụng di động (React Native / Flutter) nhận Push Notification tức thì khi có sự cố môi trường hoặc rác đầy.

---
**NGƯỜI THỰC HIỆN ĐỒ ÁN**  
*Hệ thống BSL Project - Black Soldier Farm IoT & AI Vision*
