Cách khởi chạy toàn bộ hệ thống BlackSoldierFarm:

Tích hợp lứa nuôi và dự báo thu hoạch: xem [hướng dẫn vận hành, migration và kiểm thử](docs/harvest-integration.md).
Local hiện dùng http://127.0.0.1:3001 để tránh ứng dụng khác chiếm cổng 3000 (cổng cấu hình qua `.env`).

1. Mở terminal tại thư mục gốc dự án.

2. Chạy lệnh dựng toàn bộ hạ tầng:

>> Bash
docker compose up -d --build

Frontend Web UI (Next.js): http://localhost:3000

Backend (FastAPI): http://localhost:8000

Database (TimescaleDB): localhost:5434

PgAdmin Web UI: http://localhost:5050

MinIO Console UI: http://localhost:9001

MQTT Broker (TCP): localhost:18883
MQTT Broker (WebSocket): localhost:9002

Port và địa chỉ bind có thể đổi qua `.env` (`BIND_ADDR`, `FRONTEND_PORT`, `BACKEND_PORT`, `MINIO_API_PORT`, ... — xem `.env.sample`).


Deploy lên Server 1 (khmt01@100.120.184.26):

- Thư mục: `~/Luan_workspace/BSL_Project` (clone của repo này, compose project `bsl`).
- `.env` trên server (chmod 600, không commit) chứa secret riêng và chỉ bind vào IP Tailscale `100.120.184.26`; `MINIO_IMAGE` trỏ tới image MinIO đã cache sẵn trên server.
- Cập nhật: `cd ~/Luan_workspace/BSL_Project && git pull && docker compose up -d --build` (repo private: server cần quyền đọc GitHub, ví dụ deploy key)

Public (HTTPS qua Cloudflare Tunnel `bsl-server1`, không cần mở port):

Frontend: https://bsl.agriwatch.io.vn
Backend: https://bsl-api.agriwatch.io.vn (Swagger: /docs)
MinIO S3 (presigned URL ảnh): https://bsl-s3.agriwatch.io.vn

Chỉ qua Tailscale:

Frontend / Backend: http://100.120.184.26:3000 / http://100.120.184.26:8010
MinIO API / Console: 100.120.184.26:9010 / http://100.120.184.26:9011
PgAdmin: http://100.120.184.26:5050
TimescaleDB: 100.120.184.26:5434
MQTT TCP / WebSocket: 100.120.184.26:18883 / 9002 (tunnel không chuyển MQTT TCP)

Tunnel: service `cloudflared` (profile `tunnel`, bật bằng `COMPOSE_PROFILES=tunnel` trong `.env`), cấu hình ở `docker/cloudflared/config.yml` + file credentials `<tunnel-id>.json` (gitignored, chỉ có trên server). Thêm hostname: sửa `ingress` trong `config.yml`, tạo DNS bằng `cloudflared tunnel route dns bsl-server1 <host>` (cần `cert.pem` từ `cloudflared tunnel login`, xóa sau khi dùng), rồi `docker compose restart cloudflared`.

Import data cũ từ Firebase (ảnh `camera_history` → MinIO + `images`, lịch sử khí → `telemetry`, vị trí → `devices`, giữ timestamp gốc; chạy lại an toàn, chỉ thêm phần còn thiếu):

>> Bash
docker compose run --rm --no-deps -T -v "$PWD/scripts:/scripts:ro" backend python /scripts/import_firebase.py --dry-run

Bỏ `--dry-run` để import thật; `--include-hidden` để lấy cả ảnh đã ẩn (`isHidden`).



Template YAML:
services:
  # 1. Cơ sở dữ liệu TimescaleDB (PostgreSQL)
  postgres:
    image: timescale/timescaledb:latest-pg15
    container_name: bsl-timescaledb
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-bsl}
      POSTGRES_USER: ${POSTGRES_USER:-bsl}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-123456}
    ports:
      - "5434:5432"
    volumes:
      - bsl-timescale-data:/var/lib/postgresql/data
      - ./database/init:/docker-entrypoint-initdb.d
    networks:
      - bsl-net
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB"]
      interval: 10s
      timeout: 5s
      retries: 5

  # 2. Quan lý Database - PgAdmin
  pgadmin:
    image: dpage/pgadmin4
    container_name: bsl-pgadmin
    restart: unless-stopped
    environment:
      PGADMIN_DEFAULT_EMAIL: ${PGADMIN_DEFAULT_EMAIL:-admin@example.com}
      PGADMIN_DEFAULT_PASSWORD: ${PGADMIN_DEFAULT_PASSWORD:-123456}
    ports:
      - "5050:80"
    networks:
      - bsl-net
    depends_on:
      postgres:
        condition: service_healthy

  # 3. Object Storage - MinIO
  minio:
    image: minio/minio
    container_name: bsl-minio
    restart: unless-stopped
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER:-admin}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:-12345678}
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - bsl-minio-data:/data
    networks:
      - bsl-net

  # 4. MQTT Broker - Mosquitto
  mosquitto:
    image: eclipse-mosquitto
    container_name: bsl-mqtt
    restart: unless-stopped
    ports:
      - "1883:1883"
    volumes:
      - ./docker/mosquitto/config:/mosquitto/config
      - ./docker/mosquitto/data:/mosquitto/data
      - ./docker/mosquitto/log:/mosquitto/log
    networks:
      - bsl-net

  # 5. Application Backend (FastAPI)
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: bsl-backend
    restart: unless-stopped
    ports:
      - "8000:8000"
    env_file:
      - .env
    networks:
      - bsl-net
    depends_on:
      postgres:
        condition: service_healthy
      mosquitto:
        condition: service_started

networks:
  bsl-net:
    driver: bridge

volumes:
  bsl-timescale-data:
  bsl-minio-data:
