-- =============================================================================
-- 002_timescaledb_hypertables.sql
-- Chuyển đổi bảng time-series sang TimescaleDB Hypertables.
-- Yêu cầu: TimescaleDB >= 2.x
-- Chạy SAU 001_create_base_tables.sql
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- A. HYPERTABLES
-- ─────────────────────────────────────────────────────────────────────────────

-- A1. telemetry — partition 1 ngày, thêm space-partition theo device_id
SELECT create_hypertable(
    'telemetry',
    by_range('time', INTERVAL '1 day'),
    if_not_exists => TRUE,
    migrate_data  => TRUE
);

-- NOTE: Space partitioning by device_id is omitted because device_id is not
-- part of the composite PK (id, time). Time-based partitioning alone provides
-- sufficient performance for the current device fleet size.

-- A2. alerts — partition 7 ngày
SELECT create_hypertable(
    'alerts',
    by_range('created_at', INTERVAL '7 days'),
    if_not_exists => TRUE,
    migrate_data  => TRUE
);


-- ─────────────────────────────────────────────────────────────────────────────
-- B. INDEXES
-- ─────────────────────────────────────────────────────────────────────────────

-- B1. telemetry: (device_id, time) — query pattern phổ biến nhất
CREATE INDEX IF NOT EXISTS idx_telemetry_device_time
    ON telemetry (device_id, time DESC);

-- B2. telemetry: time only — global dashboard query
CREATE INDEX IF NOT EXISTS idx_telemetry_time
    ON telemetry (time DESC);

-- B3. alerts: (device_id, created_at)
CREATE INDEX IF NOT EXISTS idx_alerts_device_time
    ON alerts (device_id, created_at DESC);

-- B4. alerts: severity filter
CREATE INDEX IF NOT EXISTS idx_alerts_severity_time
    ON alerts (severity, created_at DESC);

-- B5. commands: pending/sent lookup per device
CREATE INDEX IF NOT EXISTS idx_commands_device_status
    ON commands (device_id, status, created_at DESC);


-- ─────────────────────────────────────────────────────────────────────────────
-- C. COMPRESSION POLICY  (TimescaleDB 2.x syntax)
--    Compress chunks older than the specified interval.
--    Segment by device_id để truy vấn 1 device vẫn nhanh sau nén.
-- ─────────────────────────────────────────────────────────────────────────────

-- C1. telemetry: nén sau 7 ngày
ALTER TABLE telemetry
    SET (
        timescaledb.compress             = true,
        timescaledb.compress_segmentby   = 'device_id',
        timescaledb.compress_orderby     = 'time DESC'
    );

SELECT add_compression_policy(
    'telemetry',
    compress_after => INTERVAL '7 days',
    if_not_exists  => TRUE
);

-- C2. alerts: nén sau 30 ngày
ALTER TABLE alerts
    SET (
        timescaledb.compress             = true,
        timescaledb.compress_segmentby   = 'device_id',
        timescaledb.compress_orderby     = 'created_at DESC'
    );

SELECT add_compression_policy(
    'alerts',
    compress_after => INTERVAL '30 days',
    if_not_exists  => TRUE
);


-- ─────────────────────────────────────────────────────────────────────────────
-- D. RETENTION POLICY
-- ─────────────────────────────────────────────────────────────────────────────

SELECT add_retention_policy(
    'telemetry',
    drop_after    => INTERVAL '365 days',
    if_not_exists => TRUE
);

SELECT add_retention_policy(
    'alerts',
    drop_after    => INTERVAL '180 days',
    if_not_exists => TRUE
);
