"""Import legacy Firebase Realtime Database data into the BSL stack.

Copies, keeping the original Firebase timestamps:
  camera_history/<device>/<push-id>                       -> MinIO bsl-images + images rows
  devices/<device>/current_bin_status/gas_sensor/history  -> telemetry (nh3, weight_kg/weight_raw, metrics.ch4_ppm)
  devices/<device>/location                               -> devices.lat / devices.long

Devices missing from the web DB (e.g. BSFL_BIN_03, BSFL_BIN_04) are created.
Idempotent: row ids are derived from the Firebase path, so re-running only
imports what is not there yet. Images moved to the images_archive table (hidden
from the web) are treated as already imported and are not brought back.

--watch-seconds N keeps running and re-syncs every N seconds.

Every newly imported photo also goes through the backend's fill-level check
(app.ai.waste_level, black tape visibility), like an API upload does, and the
result is stored as an alert that /devices/<id>/waste-status reads. Photos
already in the DB are not re-checked. --no-waste-check turns this off.

Only needs the backend image (asyncpg + minio) and the compose network:
  docker compose run --rm --no-deps -T -v "$PWD/scripts:/scripts:ro" \
      backend python /scripts/import_firebase.py --dry-run
"""
from __future__ import annotations

import argparse
import asyncio
import base64
import io
import json
import os
import urllib.parse
import urllib.request
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import asyncpg
import sys
from minio import Minio

sys.path.insert(0, os.getenv("BSL_APP_PATH", "/app"))  # backend code inside the backend image
try:
    import cv2
    import numpy as np
    from app.ai.waste_level import check_waste_level
except ImportError as exc:  # running outside the backend image
    check_waste_level = None
    WASTE_IMPORT_ERROR = exc

DEFAULT_DATABASES = [
    "bsf-project-9eea6-default-rtdb.asia-southeast1.firebasedatabase.app",
    "project-bsl-default-rtdb.asia-southeast1.firebasedatabase.app",
]
BUCKET = "bsl-images"
# Firebase push ids start with 8 chars encoding the creation time in ms
PUSH_CHARS = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz"
# Fields of a gas history entry that describe time, not measurements
TIME_FIELDS = {"timestamp", "recorded_at", "year", "month", "day", "hour", "minute", "second"}


def fb_get(db: str, path: str, shallow: bool = False):
    url = f"https://{db}/{urllib.parse.quote(path)}.json" + ("?shallow=true" if shallow else "")
    with urllib.request.urlopen(url, timeout=120) as resp:
        return json.load(resp)


def push_id_ms(key: str) -> int | None:
    if len(key) != 20 or any(ch not in PUSH_CHARS for ch in key[:8]):
        return None
    ms = 0
    for ch in key[:8]:
        ms = ms * 64 + PUSH_CHARS.index(ch)
    return ms


def entry_time(value, key: str) -> datetime | None:
    ms = value if isinstance(value, (int, float)) and value > 1e12 else push_id_ms(key)
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc) if ms else None


def stable_id(*parts: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_URL, "firebase://" + "/".join(parts))


def decode_jpeg(blob) -> bytes | None:
    if not isinstance(blob, str) or "base64," not in blob:
        return None
    try:
        data = base64.b64decode(blob.split("base64,", 1)[1])
    except ValueError:
        return None
    return data if data[:2] == b"\xff\xd8" else None


async def ensure_device(conn, code: str, dry_run: bool, stats: Counter) -> uuid.UUID:
    row = await conn.fetchrow("SELECT id FROM devices WHERE device_id = $1", code)
    if row:
        return row["id"]
    stats["devices_created"] += 1
    if dry_run:
        return stable_id("device", code)
    name = f"Thùng nuôi BSF #{code.rsplit('_', 1)[-1]}"
    return await conn.fetchval(
        "INSERT INTO devices (device_id, name, is_active) VALUES ($1, $2, TRUE) RETURNING id", code, name
    )


async def import_location(conn, db: str, code: str, dev_id: uuid.UUID, dry_run: bool, stats: Counter) -> None:
    loc = fb_get(db, f"devices/{code}/location")
    if not isinstance(loc, dict):
        loc = fb_get(db, f"devices/{code}/current_bin_status") or {}
    lat, lng = loc.get("lat"), loc.get("lng", loc.get("long"))
    if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
        return
    if dry_run:
        stats["locations"] += 1
        return
    result = await conn.execute(
        "UPDATE devices SET lat = $2, long = $3, updated_at = NOW() "
        "WHERE id = $1 AND (lat IS DISTINCT FROM $2 OR long IS DISTINCT FROM $3)",
        dev_id, float(lat), float(lng),
    )
    stats["locations"] += int(result.split()[-1])


async def import_gas_history(conn, db: str, code: str, dev_id: uuid.UUID, dry_run: bool, stats: Counter) -> None:
    path = f"devices/{code}/current_bin_status/gas_sensor/history"
    history = fb_get(db, path) or {}
    rows = []
    for key, item in history.items():
        if not isinstance(item, dict):
            continue
        time = entry_time(item.get("timestamp"), key)
        metrics = {k: v for k, v in item.items() if k not in TIME_FIELDS and isinstance(v, (int, float))}
        if time is None or not metrics:
            stats["telemetry_invalid"] += 1
            continue
        nh3 = metrics.pop("nh3_ppm", None)
        weight, raw_weight = metrics.pop("weight_kg", None), metrics.pop("weight_raw", None)
        metrics["source"] = f"firebase:{db.split('-default-rtdb')[0]}"
        rows.append((stable_id(db, path, key), time, dev_id, nh3, weight, raw_weight, json.dumps(metrics)))
    if dry_run:
        stats["telemetry_found"] += len(rows)
        return
    before = await conn.fetchval("SELECT count(*) FROM telemetry WHERE device_id = $1", dev_id)
    await conn.executemany(
        "INSERT INTO telemetry (id, time, device_id, nh3, weight, raw_weight, metrics) "
        "VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) "
        "ON CONFLICT DO NOTHING",
        rows,
    )
    after = await conn.fetchval("SELECT count(*) FROM telemetry WHERE device_id = $1", dev_id)
    stats["telemetry_inserted"] += after - before
    stats["telemetry_skipped_existing"] += len(rows) - (after - before)


async def import_images(conn, minio: Minio, db: str, code: str, dev_id: uuid.UUID, args, stats: Counter) -> None:
    path = f"camera_history/{code}"
    keys = sorted(fb_get(db, path, shallow=True) or {})
    ids = {key: stable_id(db, path, key) for key in keys}
    id_list = list(ids.values())
    existing = {r["id"] for r in await conn.fetch("SELECT id FROM images WHERE id = ANY($1::uuid[])", id_list)}
    if await conn.fetchval("SELECT to_regclass('images_archive') IS NOT NULL"):
        existing |= {r["id"] for r in await conn.fetch("SELECT id FROM images_archive WHERE id = ANY($1::uuid[])", id_list)}
    todo = [key for key in keys if ids[key] not in existing]
    stats["images_found"] += len(keys)
    stats["images_skipped_existing"] += len(keys) - len(todo)
    if args.dry_run:
        if todo:  # validate one image so the dry run catches format problems
            sample = fb_get(db, f"{path}/{todo[-1]}") or {}
            print(f"    sample {todo[-1]}: jpeg={'ok' if decode_jpeg(sample.get('image')) else 'INVALID'}, "
                  f"time={entry_time(sample.get('timestamp'), todo[-1])}")
        return

    with ThreadPoolExecutor(args.workers) as pool:
        for start in range(0, len(todo), args.workers * 4):
            chunk = todo[start:start + args.workers * 4]
            for key, entry in zip(chunk, pool.map(lambda k: fb_get(db, f"{path}/{k}"), chunk)):
                if not isinstance(entry, dict):
                    stats["images_invalid"] += 1
                    continue
                if entry.get("isHidden") and not args.include_hidden:
                    stats["images_hidden_skipped"] += 1
                    continue
                data, time = decode_jpeg(entry.get("image")), entry_time(entry.get("timestamp"), key)
                if data is None or time is None:
                    stats["images_invalid"] += 1
                    continue
                prefix = "mock" if entry.get("mock") is True else "firebase"  # scripts/mock_esp32.py
                file_name = f"{prefix}_{time:%Y%m%dT%H%M%S}_{key}.jpg"
                object_key = f"devices/{dev_id}/{file_name}"
                minio.put_object(BUCKET, object_key, io.BytesIO(data), len(data), content_type="image/jpeg")
                await conn.execute(
                    "INSERT INTO images (id, device_id, file_name, object_key, content_type, created_at) "
                    "VALUES ($1, $2, $3, $4, 'image/jpeg', $5) ON CONFLICT (id) DO NOTHING",
                    ids[key], dev_id, file_name, object_key, time,
                )
                stats["images_inserted"] += 1
                stats["image_bytes"] += len(data)
                if args.waste_check:
                    await check_fill_level(conn, dev_id, ids[key], data, time, stats)
            print(f"    {code}: {min(start + len(chunk), len(todo))}/{len(todo)} images processed", flush=True)


async def check_fill_level(conn, dev_id: uuid.UUID, image_id: uuid.UUID, data: bytes,
                           time: datetime, stats: Counter) -> None:
    """Same record WasteLevelService writes for an uploaded photo (MQTT event skipped:
    nothing subscribes to it). One alert per photo, id derived from the photo."""
    try:
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        result = await asyncio.to_thread(check_waste_level, img)
    except Exception as exc:
        stats["waste_check_failed"] += 1
        print(f"    waste check failed for {image_id}: {exc!r}", flush=True)
        return
    is_full, percent = bool(result["is_full"]), result["visibility_percent"]
    code = await conn.fetchval("SELECT device_id FROM devices WHERE id = $1", dev_id)
    message = (f"Cảnh báo: Thùng nuôi {code} đã đạt ngưỡng rác đầy!" if is_full
               else f"Kiểm tra mức rác {code}: Chưa đầy (Tỉ lệ băng keo: {percent})")
    meta = {"image_id": str(image_id), "visibility_ratio": result["visibility_ratio"],
            "visibility_percent": percent, "is_full": is_full, "source": "firebase-sync"}
    alert_id = uuid.uuid5(uuid.NAMESPACE_URL, f"waste-check://{image_id}")
    try:  # alerts has no unique key on id alone, so check instead of ON CONFLICT
        if await conn.fetchval("SELECT 1 FROM alerts WHERE id = $1", alert_id):
            return
        await conn.execute(
            "INSERT INTO alerts (id, device_id, severity, message, metadata, created_at) "
            "VALUES ($1, $2, $3, $4, $5::jsonb, $6)",
            alert_id, dev_id, "warning" if is_full else "info", message, json.dumps(meta), time,
        )
    except Exception as exc:  # never lose the rest of the sync pass over one check
        stats["waste_check_failed"] += 1
        print(f"    waste check not saved for {image_id}: {exc!r}", flush=True)
        return
    stats["waste_full" if is_full else "waste_ok"] += 1


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--db", action="append", help="Firebase RTDB host (repeatable); default: both legacy DBs")
    parser.add_argument("--dry-run", action="store_true", help="only count what would be imported")
    parser.add_argument("--include-hidden", action="store_true", help="also import images marked isHidden")
    parser.add_argument("--workers", type=int, default=8, help="parallel Firebase downloads")
    parser.add_argument("--watch-seconds", type=int, default=0, help="keep running and re-sync every N seconds")
    parser.add_argument("--no-waste-check", dest="waste_check", action="store_false",
                        help="do not run the fill-level check on newly imported photos")
    args = parser.parse_args()
    if args.waste_check and check_waste_level is None:
        print(f"fill-level check disabled, backend code not importable: {WASTE_IMPORT_ERROR!r}", flush=True)
        args.waste_check = False
    if args.watch_seconds <= 0:
        await sync_once(args)
        return
    while True:
        try:
            await sync_once(args)
        except Exception as exc:  # keep the watcher alive through Firebase/network hiccups
            print(f"sync failed: {exc!r}", flush=True)
        await asyncio.sleep(args.watch_seconds)


async def sync_once(args) -> None:
    started = datetime.now(timezone.utc)

    conn = await asyncpg.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=int(os.getenv("POSTGRES_PORT", "5434")),
        database=os.getenv("POSTGRES_DB", "bsl"),
        user=os.getenv("POSTGRES_USER", "bsl"),
        password=os.getenv("POSTGRES_PASSWORD", "123456"),
    )
    minio = Minio(
        os.getenv("MINIO_ENDPOINT", "localhost:9000"),
        access_key=os.getenv("MINIO_ROOT_USER", "admin"),
        secret_key=os.getenv("MINIO_ROOT_PASSWORD", "12345678"),
        secure=False,
    )
    if not args.dry_run and not minio.bucket_exists(BUCKET):
        minio.make_bucket(BUCKET)

    total = Counter()
    try:
        for db in args.db or DEFAULT_DATABASES:
            print(f"== {db}{' (dry run)' if args.dry_run else ''}")
            codes = set(fb_get(db, "devices", shallow=True) or {}) | set(fb_get(db, "camera_history", shallow=True) or {})
            for code in sorted(codes):
                stats = Counter()
                dev_id = await ensure_device(conn, code, args.dry_run, stats)
                await import_location(conn, db, code, dev_id, args.dry_run, stats)
                await import_gas_history(conn, db, code, dev_id, args.dry_run, stats)
                await import_images(conn, minio, db, code, dev_id, args, stats)
                print(f"  {code}: " + ", ".join(f"{k}={v}" for k, v in sorted(stats.items())))
                total.update(stats)
    finally:
        await conn.close()
    took = (datetime.now(timezone.utc) - started).total_seconds()
    print(f"[{started:%Y-%m-%d %H:%M:%S}Z] TOTAL ({took:.0f}s): " + ", ".join(f"{k}={v}" for k, v in sorted(total.items())), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
