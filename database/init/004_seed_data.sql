-- =============================================================================
-- 004_seed_data.sql
-- Dữ liệu mặc định khi khởi tạo hệ thống lần đầu.
-- ON CONFLICT DO NOTHING → idempotent (chạy lại nhiều lần vẫn an toàn).
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- Admin user
-- password: 123456  (bcrypt $2b$12$... hash)
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO users (email, full_name, password_hash, role, is_active)
VALUES (
    'admin@example.com',
    'Admin',
    '$2b$12$lqBM784y4A5e41ZtQOUWmeoC48Szd0ZgPcI1R1perraCVJIlMLhke',
    'admin',
    TRUE
)
ON CONFLICT (email) DO NOTHING;


-- ─────────────────────────────────────────────────────────────────────────────
-- Demo device — UUID được giữ cố định để khớp với data test hiện có
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO devices (id, device_id, name, location, firmware_version, is_active, created_at, updated_at)
VALUES (
    'f25e8f4b-46e0-446d-9491-d15bb308493e'::UUID,
    'BSFL_BIN_01',
    'Thùng nuôi BSF #01',
    'Nhà xưởng A - Kệ 1',
    '1.0.0',
    TRUE,
    NOW(),
    NOW()
)
ON CONFLICT (device_id) DO NOTHING;


-- ─────────────────────────────────────────────────────────────────────────────
-- Initial device status
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO device_status (id, device_id, status, details, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    'f25e8f4b-46e0-446d-9491-d15bb308493e'::UUID,
    'offline',
    '{"note": "Initialized by seed script"}',
    NOW(),
    NOW()
)
ON CONFLICT (device_id) DO NOTHING;
