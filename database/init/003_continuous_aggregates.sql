-- =============================================================================
-- 003_continuous_aggregates.sql
-- Tạo Continuous Aggregates (Materialized Views tự cập nhật) để tính trước
-- thống kê theo giờ / ngày / tuần cho dashboard frontend.
-- Chạy SAU 002_timescaledb_hypertables.sql
--
-- NOTE: CREATE MATERIALIZED VIEW không hỗ trợ IF NOT EXISTS.
-- Script dùng DO $$ ... $$ block để kiểm tra trước khi tạo.
-- =============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- CA 1: hourly_telemetry — Biểu đồ 24h / 7 ngày
-- ─────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (
      SELECT 1 FROM timescaledb_information.continuous_aggregates
      WHERE view_name = 'hourly_telemetry'
  ) THEN
    CREATE MATERIALIZED VIEW hourly_telemetry
    WITH (timescaledb.continuous) AS
    SELECT
        time_bucket('1 hour', time)             AS bucket,
        device_id,
        COUNT(*)                                AS sample_count,
        ROUND(AVG(weight)::NUMERIC, 3)          AS avg_weight,
        ROUND(MIN(weight)::NUMERIC, 3)          AS min_weight,
        ROUND(MAX(weight)::NUMERIC, 3)          AS max_weight,
        ROUND(AVG(raw_weight)::NUMERIC, 3)      AS avg_raw_weight,
        ROUND(AVG(nh3)::NUMERIC, 4)             AS avg_nh3,
        ROUND(MAX(nh3)::NUMERIC, 4)             AS max_nh3
    FROM telemetry
    GROUP BY bucket, device_id
    WITH NO DATA;
  END IF;
END $$;

SELECT add_continuous_aggregate_policy(
    'hourly_telemetry',
    start_offset      => INTERVAL '4 hours',    -- covers 4 buckets of 1h
    end_offset        => INTERVAL '10 minutes',
    schedule_interval => INTERVAL '10 minutes',
    if_not_exists     => TRUE
);


-- ─────────────────────────────────────────────────────────────────────────────
-- CA 2: daily_telemetry — Biểu đồ 30 ngày / báo cáo tăng trưởng
-- ─────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (
      SELECT 1 FROM timescaledb_information.continuous_aggregates
      WHERE view_name = 'daily_telemetry'
  ) THEN
    CREATE MATERIALIZED VIEW daily_telemetry
    WITH (timescaledb.continuous) AS
    SELECT
        time_bucket('1 day', time)              AS bucket,
        device_id,
        COUNT(*)                                AS sample_count,
        ROUND(AVG(weight)::NUMERIC, 3)          AS avg_weight,
        ROUND(MIN(weight)::NUMERIC, 3)          AS min_weight,
        ROUND(MAX(weight)::NUMERIC, 3)          AS max_weight,
        ROUND((MAX(weight) - MIN(weight))::NUMERIC, 3) AS weight_delta,
        ROUND(AVG(nh3)::NUMERIC, 4)             AS avg_nh3,
        ROUND(MAX(nh3)::NUMERIC, 4)             AS max_nh3,
        ROUND(MIN(nh3)::NUMERIC, 4)             AS min_nh3
    FROM telemetry
    GROUP BY bucket, device_id
    WITH NO DATA;
  END IF;
END $$;

SELECT add_continuous_aggregate_policy(
    'daily_telemetry',
    start_offset      => INTERVAL '7 days',     -- covers 7 buckets of 1d
    end_offset        => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour',
    if_not_exists     => TRUE
);


-- ─────────────────────────────────────────────────────────────────────────────
-- CA 3: weekly_telemetry — Phân tích xu hướng vòng đời ấu trùng BSF
-- ─────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (
      SELECT 1 FROM timescaledb_information.continuous_aggregates
      WHERE view_name = 'weekly_telemetry'
  ) THEN
    CREATE MATERIALIZED VIEW weekly_telemetry
    WITH (timescaledb.continuous) AS
    SELECT
        time_bucket('1 week', time)             AS bucket,
        device_id,
        COUNT(*)                                AS sample_count,
        ROUND(AVG(weight)::NUMERIC, 3)          AS avg_weight,
        ROUND(MAX(weight)::NUMERIC, 3)          AS peak_weight,
        ROUND(AVG(nh3)::NUMERIC, 4)             AS avg_nh3,
        ROUND(MAX(nh3)::NUMERIC, 4)             AS peak_nh3
    FROM telemetry
    GROUP BY bucket, device_id
    WITH NO DATA;
  END IF;
END $$;

SELECT add_continuous_aggregate_policy(
    'weekly_telemetry',
    start_offset      => INTERVAL '4 weeks',    -- covers 4 buckets of 1 week
    end_offset        => INTERVAL '1 day',
    schedule_interval => INTERVAL '1 day',
    if_not_exists     => TRUE
);


-- ─────────────────────────────────────────────────────────────────────────────
-- CA 4: daily_alert_summary — Widget cảnh báo dashboard
-- ─────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (
      SELECT 1 FROM timescaledb_information.continuous_aggregates
      WHERE view_name = 'daily_alert_summary'
  ) THEN
    CREATE MATERIALIZED VIEW daily_alert_summary
    WITH (timescaledb.continuous) AS
    SELECT
        time_bucket('1 day', created_at)        AS bucket,
        device_id,
        severity,
        COUNT(*)                                AS alert_count
    FROM alerts
    GROUP BY bucket, device_id, severity
    WITH NO DATA;
  END IF;
END $$;

SELECT add_continuous_aggregate_policy(
    'daily_alert_summary',
    start_offset      => INTERVAL '4 days',     -- covers 4 buckets of 1d
    end_offset        => INTERVAL '10 minutes',
    schedule_interval => INTERVAL '10 minutes',
    if_not_exists     => TRUE
);


-- ─────────────────────────────────────────────────────────────────────────────
-- Indexes trên Continuous Aggregates (dùng IF NOT EXISTS — idempotent)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_hourly_telemetry_device_bucket
    ON hourly_telemetry (device_id, bucket DESC);

CREATE INDEX IF NOT EXISTS idx_daily_telemetry_device_bucket
    ON daily_telemetry (device_id, bucket DESC);

CREATE INDEX IF NOT EXISTS idx_weekly_telemetry_device_bucket
    ON weekly_telemetry (device_id, bucket DESC);

CREATE INDEX IF NOT EXISTS idx_daily_alert_device_bucket
    ON daily_alert_summary (device_id, bucket DESC);


-- Initial full refresh is handled automatically by continuous aggregate policies.
