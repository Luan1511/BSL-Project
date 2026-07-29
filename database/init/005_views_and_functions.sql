-- =============================================================================
-- 005_views_and_functions.sql
-- View và stored functions cho backend API queries.
-- Chạy SAU 003_continuous_aggregates.sql
-- =============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- V1. latest_telemetry_per_device
-- Snapshot mới nhất của mỗi thiết bị — dùng cho trang "Tổng quan trang trại".
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW latest_telemetry_per_device AS
SELECT DISTINCT ON (t.device_id)
    t.device_id,
    d.device_id   AS device_code,
    d.name        AS device_name,
    d.location,
    t.time        AS timestamp,
    t.weight,
    t.nh3,
    t.metrics
FROM telemetry t
JOIN devices   d ON d.id = t.device_id::UUID
ORDER BY t.device_id, t.time DESC;

COMMENT ON VIEW latest_telemetry_per_device IS
    'Most recent telemetry row for each device.';


-- ─────────────────────────────────────────────────────────────────────────────
-- V2. device_health_summary
-- Kết hợp trạng thái kết nối + telemetry mới nhất cho API overview.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW device_health_summary AS
SELECT
    d.id,
    d.device_id    AS device_code,
    d.name,
    d.location,
    d.firmware_version,
    d.is_active,
    ds.status      AS connection_status,
    ds.updated_at  AS last_seen,
    lt.timestamp   AS last_telemetry_at,
    lt.weight      AS last_weight,
    lt.nh3         AS last_nh3
FROM devices                      d
LEFT JOIN device_status           ds ON ds.device_id = d.id
LEFT JOIN latest_telemetry_per_device lt ON lt.device_id = d.id;

COMMENT ON VIEW device_health_summary IS
    'Combined device info, connection status, and latest sensor snapshot.';


-- ─────────────────────────────────────────────────────────────────────────────
-- F1. get_telemetry_range
-- Trả về telemetry đã tổng hợp theo bucket tùy chọn trong khoảng thời gian.
-- Dùng cho: GET /devices/{id}/telemetry?from=…&to=…&bucket=1h
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_telemetry_range(
    p_device_id UUID,
    p_from      TIMESTAMPTZ,
    p_to        TIMESTAMPTZ,
    p_bucket    INTERVAL DEFAULT '1 hour'
)
RETURNS TABLE (
    bucket       TIMESTAMPTZ,
    sample_count BIGINT,
    avg_weight   NUMERIC,
    min_weight   NUMERIC,
    max_weight   NUMERIC,
    avg_nh3      NUMERIC,
    max_nh3      NUMERIC
)
LANGUAGE SQL
STABLE
AS $$
    SELECT
        time_bucket(p_bucket, time)          AS bucket,
        COUNT(*)                             AS sample_count,
        ROUND(AVG(weight)::NUMERIC, 3)       AS avg_weight,
        ROUND(MIN(weight)::NUMERIC, 3)       AS min_weight,
        ROUND(MAX(weight)::NUMERIC, 3)       AS max_weight,
        ROUND(AVG(nh3)::NUMERIC, 4)          AS avg_nh3,
        ROUND(MAX(nh3)::NUMERIC, 4)          AS max_nh3
    FROM  telemetry
    WHERE device_id = p_device_id
      AND time BETWEEN p_from AND p_to
    GROUP BY bucket
    ORDER BY bucket ASC;
$$;

COMMENT ON FUNCTION get_telemetry_range IS
    'On-demand bucketed telemetry for arbitrary time ranges and bucket sizes.';


-- ─────────────────────────────────────────────────────────────────────────────
-- F2. get_nh3_threshold_breaches
-- Trả về các bản ghi NH3 vượt ngưỡng — cho Alert Engine.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_nh3_threshold_breaches(
    p_device_id UUID,
    p_threshold FLOAT,
    p_lookback  INTERVAL DEFAULT '24 hours'
)
RETURNS TABLE (
    "time"  TIMESTAMPTZ,
    nh3     DOUBLE PRECISION,
    weight  DOUBLE PRECISION
)
LANGUAGE SQL
STABLE
AS $$
    SELECT time, nh3, weight
    FROM   telemetry
    WHERE  device_id = p_device_id
      AND  nh3 > p_threshold
      AND  time >= NOW() - p_lookback
    ORDER BY time DESC;
$$;

COMMENT ON FUNCTION get_nh3_threshold_breaches IS
    'Returns rows where NH3 exceeded the threshold in the lookback window.';
