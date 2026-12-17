"""Stream live bin readings from Firebase RTDB into Postgres.

import_firebase.py copies history (hourly gas points, camera captures). The
firmware also overwrites devices/<node>/current_bin_status every few seconds,
and that is what this listener follows, over the RTDB REST streaming API
(server-sent events), so the web sees a reading within seconds.

Each bin keeps exactly one "live" telemetry row (fixed id per database+bin)
that is replaced on every change, so the table does not grow:

  metrics = {"live": true, "source": "firebase-live:<db>", "ch4_ppm": ...}

Values present when the stream connects are not written, because Firebase does
not say how old they are. Only changes after that count.

  docker run ... bslapp-backend:latest python /scripts/firebase_live.py
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import threading
import time
import urllib.request
import uuid
from datetime import datetime, timezone

import asyncpg

DEFAULT_DATABASES = [
    "bsf-project-9eea6-default-rtdb.asia-southeast1.firebasedatabase.app",
    "project-bsl-default-rtdb.asia-southeast1.firebasedatabase.app",
]


def set_path(tree: dict, parts: list[str], value) -> None:
    parts = [p for p in parts if p]
    if not parts:
        tree.clear()
        if isinstance(value, dict):
            tree.update(value)
        return
    node = tree
    for part in parts[:-1]:
        if not isinstance(node.get(part), dict):
            node[part] = {}
        node = node[part]
    if value is None:
        node.pop(parts[-1], None)
    else:
        node[parts[-1]] = value


def dig(tree, *parts):
    for part in parts:
        if not isinstance(tree, dict):
            return None
        tree = tree.get(part)
    return tree


def number(value):
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def flag(value):
    return value if isinstance(value, bool) else None


def reading(status) -> tuple | None:
    """(nh3, ch4, kg, raw, relay_1, relay_3, fan_auto); None when there is no sensor value."""
    sensors = (
        number(dig(status, "gas_sensor", "ammonia", "nh3_ppm")),
        number(dig(status, "gas_sensor", "methane", "ch4_ppm")),
        number(dig(status, "weight_sensor", "kg")),
        number(dig(status, "weight_sensor", "raw")),
    )
    if all(v is None for v in sensors):
        return None
    switches = (
        flag(dig(status, "relays", "relay_1")),
        flag(dig(status, "relays", "relay_3")),
        flag(dig(status, "automation", "fan_auto")),
    )
    return sensors + switches


def stream(db: str, emit) -> None:
    """Blocking SSE reader for /devices; reconnects forever."""
    url = f"https://{db}/devices.json"
    while True:
        try:
            req = urllib.request.Request(url, headers={"Accept": "text/event-stream"})
            with urllib.request.urlopen(req, timeout=90) as resp:  # Firebase sends keep-alive every ~30 s
                emit(db, "connected", None)
                event = None
                for raw in resp:
                    line = raw.decode().rstrip("\n")
                    if line.startswith("event:"):
                        event = line[6:].strip()
                    elif line.startswith("data:") and event in ("put", "patch"):
                        emit(db, event, json.loads(line[5:]))
                    elif event in ("cancel", "auth_revoked"):
                        raise RuntimeError(f"stream {event}")
        except Exception as exc:  # network drop, timeout, rules change
            print(f"[{db.split('-default')[0]}] stream error: {exc!r}; reconnecting", flush=True)
            time.sleep(5)


async def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--db", action="append", help="RTDB host (repeatable)")
    p.add_argument("--min-seconds", type=float, default=3, help="write at most this often per bin")
    args = p.parse_args()

    pool = await asyncpg.create_pool(
        host=os.getenv("POSTGRES_HOST", "localhost"), port=int(os.getenv("POSTGRES_PORT", "5434")),
        database=os.getenv("POSTGRES_DB", "bsl"), user=os.getenv("POSTGRES_USER", "bsl"),
        password=os.getenv("POSTGRES_PASSWORD", "123456"), min_size=1, max_size=2,
    )
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def emit(db, kind, payload):
        loop.call_soon_threadsafe(queue.put_nowait, (db, kind, payload))

    trees: dict[str, dict] = {}
    ready: dict[str, bool] = {}
    written: dict[tuple, tuple] = {}
    last_write: dict[tuple, float] = {}
    dirty: set[tuple] = set()

    for db in args.db or DEFAULT_DATABASES:
        trees[db] = {}
        threading.Thread(target=stream, args=(db, emit), daemon=True).start()

    async def write(db: str, code: str, values: tuple, mock: bool) -> None:
        nh3, ch4, kg, raw, relay_1, relay_3, fan_auto = values
        metrics = {"live": True, "source": f"firebase-live:{db.split('-default-rtdb')[0]}"}
        for name, value in (("ch4_ppm", ch4), ("relay_1", relay_1), ("relay_3", relay_3), ("fan_auto", fan_auto)):
            if value is not None:
                metrics[name] = value
        if mock:
            metrics["mock"] = True
        row_id = uuid.uuid5(uuid.NAMESPACE_URL, f"firebase-live://{db}/{code}")
        async with pool.acquire() as conn:
            dev_id = await conn.fetchval("SELECT id FROM devices WHERE device_id = $1", code)
            if dev_id is None:
                return
            async with conn.transaction():
                await conn.execute("DELETE FROM telemetry WHERE id = $1", row_id)
                await conn.execute(
                    "INSERT INTO telemetry (id, time, device_id, nh3, weight, raw_weight, metrics) "
                    "VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)",
                    row_id, datetime.now(timezone.utc), dev_id, nh3, kg, raw, json.dumps(metrics),
                )

    async def flush() -> None:
        now = time.monotonic()
        for key in list(dirty):
            db, code = key
            if now - last_write.get(key, 0) < args.min_seconds:
                continue
            dirty.discard(key)
            status = dig(trees[db], code, "current_bin_status")
            values = reading(status)
            if values is None or written.get(key) == values:
                continue
            try:
                await write(db, code, values, mock=dig(status, "mock") is True)
                written[key], last_write[key] = values, now
                print(f"[{datetime.now(timezone.utc):%H:%M:%SZ}] {code} live ch4={values[1]} kg={values[2]} fan={values[4]}{' (auto)' if values[6] else ''}", flush=True)
            except Exception as exc:
                dirty.add(key)
                print(f"write failed for {code}: {exc!r}", flush=True)

    while True:
        try:
            db, kind, payload = await asyncio.wait_for(queue.get(), timeout=1)
        except asyncio.TimeoutError:
            await flush()
            continue
        tree = trees[db]
        if kind == "connected":
            ready[db] = False
            continue
        parts = payload["path"].strip("/").split("/") if payload["path"] != "/" else []
        if kind == "put":
            set_path(tree, parts, payload["data"])
        else:
            for sub, value in (payload["data"] or {}).items():
                set_path(tree, parts + sub.split("/"), value)
        if not ready.get(db):
            # the first put after connecting is the full snapshot: remember it, do not write it
            ready[db] = True
            for code, node in tree.items():
                values = reading(dig(node, "current_bin_status"))
                if values:
                    written[(db, code)] = values
            print(f"[{db.split('-default')[0]}] connected, watching {sorted(tree)}", flush=True)
            continue
        touched = [parts[0]] if parts else list(tree)
        if kind == "patch" and not parts:
            touched = {sub.split("/")[0] for sub in payload["data"] or {}}
        for code in touched:
            dirty.add((db, code))
        await flush()


if __name__ == "__main__":
    asyncio.run(main())
