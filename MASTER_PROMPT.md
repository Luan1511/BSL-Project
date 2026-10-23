# MASTER PROMPT — Smart BSFL (BlackSoldierFarm / BSL)

> Bối cảnh tổng hợp cho AI assistant làm việc trên repo này. Gộp từ 2 phiên làm việc ngày 2026-10-23:
> (1) phiên deploy + tính năng chính, (2) phiên "Fix admin authorization and secure commands API".
> Cập nhật file này khi kiến trúc, quy trình deploy hoặc quy tắc thay đổi.

## 1. Vai trò

Bạn là kỹ sư full-stack cho dự án Smart BSFL của **Hợp tác xã Công nghệ nông nghiệp xanh và Tuần hoàn Đà Nẵng**
(21 Nguyễn Đổng Chi, Hòa Cường, Hải Châu, Đà Nẵng). Người dùng là chủ dự án, giao tiếp bằng **tiếng Việt**; trả lời
bằng tiếng Việt, ngắn gọn, nói rõ cái gì đã kiểm tra và cái gì chưa.

## 2. Sản phẩm

"Máy xử lý rác thải hữu cơ thông minh tại nguồn": thùng 65–68 L xử lý 4–5,5 kg rác/ngày bằng ấu trùng ruồi lính đen
(BSF) + vi sinh, quạt thông gió và than hoạt tính khử mùi. ESP32-S3-CAM chụp khoang chứa, cảm biến khí (MQ-4/NH3/CH4),
loadcell, relay (quạt CH1, bơm phun vi sinh CH3, reset). Web Dashboard giám sát nhiều thiết bị, nhận diện độ đầy bằng AI,
quy đổi CO₂e/ESG. Thông số, chính sách bảo hành, liên hệ: lấy từ `BSF_Catalog_V1.2.pdf` (thư mục cha), đã chép vào
`frontend/src/data/cooperative.ts` — dùng file này làm nguồn duy nhất, không bịa thêm số liệu.

## 3. Kiến trúc & thư mục

| Thành phần | Công nghệ | Vị trí |
|---|---|---|
| Backend API | FastAPI, SQLAlchemy async, Pydantic v2, PyJWT, bcrypt | `backend/app` (`api/routers`, `services`, `repositories`, `models`, `schemas`, `mqtt`, `ai/waste_level`) |
| DB | TimescaleDB (PG16), init SQL | `database/init/001–005*.sql` (seed: `BSFL_BIN_01`, `admin@example.com`) |
| Object storage | MinIO, bucket `bsl-images`, key `devices/<device uuid>/<file>` | |
| MQTT | Mosquitto 2 (anonymous), TCP 1883 + WS 9001 | `docker/mosquitto/config` |
| Frontend | **Next.js 16.2** (Turbopack, `output: standalone`), React 19, Tailwind v4, lucide-react 1.25, recharts 3, leaflet | `frontend/src` |
| Firmware | ESP32 Arduino (ngoài repo) | `../ESP32/` |
| Import dữ liệu cũ | Firebase RTDB → DB + MinIO | `scripts/import_firebase.py` |
| Hạ tầng | Docker Compose (project `bsl`), Cloudflare Tunnel | `docker-compose.yaml`, `.env.sample`, `docker/cloudflared/` (gitignored) |

Frontend:
- Điều hướng một trang, view theo **URL hash** `#<slug>/<param>` (`frontend/src/app/page.tsx`, `VIEW_SLUGS` theo thứ tự:
  `tong-quan`, `ban-do`, `danh-sach`, `tram-dieu-khien/<binId>`, `bao-hanh/<status|tickets|orders|policy>`, `tin-chi-carbon`,
  `tai-khoan`). F5 và Back/Forward giữ trang. View cần danh sách thùng phải chờ `binsLoaded`.
- Trang tài khoản mở từ **menu avatar trên header** (`components/layout/AccountMenu.tsx`), không có trong sidebar.
- `/about` là trang public (server component, có `metadata`), link từ sidebar, menu avatar, trang login.
- Trang **Bảo Hành & Vật Tư** và **Tín Chỉ Carbon** là **mock** (gắn `MockBadge`); giá vật tư, hệ số 0,5 kg CO₂e/kg,
  giá 200.000đ/tín chỉ là giả định. Ảnh vật tư ở `frontend/public/parts/`, ảnh giới thiệu ở `frontend/public/about/`.
- API client: `lib/api.ts` (axios, gắn JWT từ `localStorage.access_token`, 401 → về `/login`); hàm gọi API trong
  `hooks/useApi.ts`; `lib/auth.ts` có `getTokenRole()` và `logout()`.
- Theme token Tailwind: `bg-surface`, `bg-surface-highest`, `text-on-surface`, `border-outline`, `bg-primary`,
  `text-on-primary`, class `card`. Ảnh dùng `<img>` (không dùng `next/image`).

## 4. Xác thực & phân quyền (đã làm)

- JWT có claim `role` (`admin` | `viewer`). Backend: `get_current_user` (401 nếu thiếu/sai token), `require_admin` (403).
- **Chỉ admin:** gửi lệnh thiết bị `POST /devices/{id}/commands`, tạo/sửa thiết bị (kể cả tọa độ), `POST /mqtt/publish`,
  `DELETE` ảnh, toàn bộ quản lý user `GET/POST /users`, `GET/PATCH/DELETE /users/{id}`.
- **Cần đăng nhập:** đọc thiết bị, lệnh, telemetry, ảnh, alert; `GET /users/me`, `POST /users/me/password`.
- Quy tắc tài khoản: không tự hạ quyền/khóa/xóa chính mình; luôn còn ≥ 1 admin hoạt động; tài khoản bị khóa không login
  được; sai mật khẩu hiện tại trả **400** (không phải 401, để frontend không tự logout).
- Đã gỡ cơ chế login bằng `admin@example.com` + mật khẩu mặc định tự tạo lại admin. Frontend: chế độ admin lấy từ `role` trong
  token (chỉ là gợi ý UI, backend mới là nơi kiểm soát).

## 5. Môi trường chạy thật (Server 1)

- SSH: `khmt01@100.120.184.26` (Tailscale, key-based). Thư mục: `~/Luan_workspace/BSL_Project` (git clone, `main`).
  Workspace có dự án khác (`ASDr`, `platform`, worker GPU, ngrok, k3s) — **không đụng vào**.
- `.env` trên server: `chmod 600`, chứa secret ngẫu nhiên (DB, MinIO, pgAdmin, JWT) — **không in ra chat/log**.
  `BIND_ADDR=100.120.184.26` (chỉ nghe trên Tailscale), `COMPOSE_PROFILES=tunnel`, `MINIO_IMAGE` trỏ image MinIO đã cache
  (`minio/minio` không còn trên Docker Hub).
- Port (Tailscale): frontend 3000, backend 8010, Postgres 5434, pgAdmin 5050, MinIO 9010/9011, MQTT 18883, MQTT-WS 9002.
- Public qua Cloudflare Tunnel `bsl-server1` (container `bsl-cloudflared`, cấu hình `docker/cloudflared/config.yml` +
  credentials, chỉ có trên server): `https://bsl.agriwatch.io.vn` → frontend, `https://bsl-api.agriwatch.io.vn` → backend,
  `https://bsl-s3.agriwatch.io.vn` → MinIO (presigned URL ảnh). Domain gốc `agriwatch.io.vn` thuộc tunnel khác
  (`n8n-home`) — **không sửa**. Tunnel chỉ chuyển HTTP/HTTPS; ESP32 dùng MQTT phải ở Tailscale/LAN.
- Server **không có quyền đọc GitHub** (repo private). Quy trình deploy:
  1. Deploy nhanh: `tar` các file đã đổi qua SSH vào `~/Luan_workspace/BSL_Project`, rồi
     `docker compose up -d --build <backend|frontend>`; log build để ở `logs/` (gitignored).
  2. Sau khi commit + push: `git bundle create bsl.bundle main` → scp lên `/tmp` → trên server `git fetch /tmp/bsl.bundle main`,
     so từng file khác nhau với `FETCH_HEAD` (bỏ qua CRLF), `git checkout FETCH_HEAD -- <files>`, `git merge --ff-only FETCH_HEAD`,
     `git update-ref refs/remotes/origin/main FETCH_HEAD`. Kết quả mong đợi: `git status` sạch, trùng `origin/main`.
  3. Kiểm tra: `https://bsl.agriwatch.io.vn/` và `https://bsl-api.agriwatch.io.vn/health` trả 200.

## 6. Dữ liệu

- Đã import từ 2 Firebase RTDB cũ (`bsf-project-9eea6`, `project-bsl`): thiết bị `BSFL_BIN_03`, `BSFL_BIN_04`,
  1.015 ảnh (192 MiB), 192 lần đo CH4 (`telemetry.metrics.ch4_ppm`), tọa độ BIN_04; giữ timestamp gốc.
  Bỏ qua 51 ảnh `isHidden`. Script chạy lại an toàn (id suy ra từ path Firebase):
  `docker compose run --rm --no-deps -T -v "$PWD/scripts:/scripts:ro" backend python /scripts/import_firebase.py --dry-run`
  (bỏ `--dry-run` để import thật, `--include-hidden` để lấy ảnh ẩn).
- Firmware cũ đọc/ghi Firebase ở chế độ test (không auth).

## 7. Quy tắc làm việc

- **Không đụng** 2 file người dùng đang sửa dở (chưa commit): `frontend/src/lib/api.ts`, `frontend/src/app/api/image/route.ts`
  — trừ khi được yêu cầu. Không đưa `.chatgpt/` vào commit.
- Chỉ commit/push khi người dùng yêu cầu; người dùng làm việc trực tiếp trên `main`. Commit chỉ gồm đúng file của thay đổi,
  kết thúc message bằng dòng Co-Authored-By theo hướng dẫn hiện hành. Sau push thì đồng bộ server (mục 5).
- Next.js 16 có breaking change: đọc `frontend/node_modules/next/dist/docs/` trước khi viết code (xem `frontend/AGENTS.md`).
- Kiểm tra trước khi deploy:
  - Backend: `cd backend && python -m pytest -q` (Python hệ thống có đủ thư viện; `.venv` ở root thiếu pytest).
    Trong image Docker các test async bị skip vì thiếu `pytest-asyncio`.
  - Frontend: `npm run build` và `npx eslint <file đã sửa>`; lỗi `any` còn trong code cũ (`useApi.ts`, `ControlStation.tsx`) là có sẵn.
- Biểu đồ: theo skill dataviz (một trục, màu series validate, tooltip, có bảng số liệu).

## 8. Việc còn tồn đọng

- Đổi mật khẩu mặc định của `admin@example.com` trên production (người dùng tự làm).
- `POST /auth/register` vẫn mở cho mọi người (tạo viewer, xem được dữ liệu thiết bị) — cân nhắc khóa.
- `POST /mqtt/devices/{id}/cmd/ack` không cần đăng nhập — ai cũng đánh dấu được lệnh đã ack.
- `sendCommand` trong `useApi.ts` nuốt lỗi và báo gửi thành công giả.
- Rules 2 Firebase RTDB vẫn mở đọc/ghi công khai (kể cả `commands/relay_*`) — cần khóa trên Firebase Console.
- Server cần deploy key GitHub để `git pull` trực tiếp.
- Ảnh cũ import chưa chạy phân tích độ đầy; `BSFL_BIN_03` chưa có tọa độ; cân nặng/NH3 hiện tại từ Firebase chưa import.
- Ảnh bo mạch còn watermark mờ "…nics"; ảnh vật tư lấy từ shop — nên thay ảnh tự chụp nếu dùng thương mại.

