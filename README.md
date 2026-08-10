Cách khởi chạy toàn bộ hệ thống BlackSoldierFarm:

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