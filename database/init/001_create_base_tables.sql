-- =============================================================================
-- 001_create_base_tables.sql
-- Tạo toàn bộ bảng cơ sở cho dự án BSL
-- Script này dùng IF NOT EXISTS — an toàn khi chạy lại nhiều lần.
-- =============================================================================

-- Kích hoạt extension TimescaleDB và pgcrypto
CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. users
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) NOT NULL UNIQUE,
    full_name     VARCHAR(255),
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(50)  NOT NULL DEFAULT 'operator',
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE users IS 'Platform users (admins, operators, viewers).';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. devices
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS devices (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id        VARCHAR(100) NOT NULL UNIQUE,   -- e.g. "BSFL_BIN_01"
    name             VARCHAR(255),
    location         VARCHAR(255),
    lat              DOUBLE PRECISION,               -- Latitude  (-90 to 90)
    long             DOUBLE PRECISION,               -- Longitude (-180 to 180)
    firmware_version VARCHAR(100),
    secret_hash      VARCHAR(255),
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  devices           IS 'Registered ESP32-based farm devices.';
COMMENT ON COLUMN devices.device_id IS 'Human-readable short identifier used in MQTT topics.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. device_status  (latest-state upsert — NOT a time-series table)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS device_status (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id  UUID        NOT NULL UNIQUE REFERENCES devices(id) ON DELETE CASCADE,
    status     VARCHAR(50) NOT NULL DEFAULT 'online',
    details    JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE device_status IS '1 row per device — most recent connectivity status.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. telemetry  ← TimescaleDB hypertable (created in 002_)
--    NOTE: PRIMARY KEY must include the time column when using hypertables.
--    We use (id, time) as composite PK so TimescaleDB can partition by time.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS telemetry (
    id         UUID        NOT NULL DEFAULT gen_random_uuid(),
    time       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    device_id  UUID        NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    weight     DOUBLE PRECISION,    -- current larva weight (grams)
    raw_weight DOUBLE PRECISION,    -- raw ADC value before calibration
    nh3        DOUBLE PRECISION,    -- ammonia concentration (ppm)
    metrics    JSONB,               -- extensible: temperature, humidity, co2…
    PRIMARY KEY (id, time)
);

COMMENT ON TABLE telemetry IS 'Time-series sensor readings. Partitioned by TimescaleDB.';
COMMENT ON COLUMN telemetry.time IS 'Measurement timestamp (UTC). Must be part of PK for hypertable.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. commands
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS commands (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id       UUID         NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    command         VARCHAR(100) NOT NULL,
    payload         JSONB,
    status          VARCHAR(50)  NOT NULL DEFAULT 'pending',
    idempotency_key VARCHAR(255) UNIQUE,
    retry_count     INT          NOT NULL DEFAULT 0,
    qos             INT          NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  commands        IS 'Commands dispatched to devices via MQTT.';
COMMENT ON COLUMN commands.status IS 'Lifecycle: pending→sent→acked | timeout→failed';

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. alerts  ← TimescaleDB hypertable (created in 002_)
--    PRIMARY KEY must include created_at for hypertable partitioning.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS alerts (
    id         UUID         NOT NULL DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    device_id  UUID         REFERENCES devices(id) ON DELETE SET NULL,
    severity   TEXT         NOT NULL DEFAULT 'info',   -- info|warning|critical
    message    TEXT         NOT NULL,
    metadata   JSONB,
    PRIMARY KEY (id, created_at)
);

COMMENT ON TABLE alerts IS 'System alerts and threshold-breach events. Partitioned by TimescaleDB.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. images
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS images (
    id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id    UUID         NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    file_name    VARCHAR(255) NOT NULL,
    object_key   VARCHAR(512) NOT NULL,   -- MinIO path: devices/<uuid>/<filename>
    content_type VARCHAR(100),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE images IS 'Image metadata; bytes stored in MinIO bucket bsl-images.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. ota_updates
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ota_updates (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id        UUID         NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    firmware_version VARCHAR(100) NOT NULL,
    object_key       VARCHAR(512) NOT NULL,
    status           VARCHAR(50)  NOT NULL DEFAULT 'pending',
    initiated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    completed_at     TIMESTAMPTZ
);

COMMENT ON TABLE ota_updates IS 'Over-the-Air firmware update records.';
