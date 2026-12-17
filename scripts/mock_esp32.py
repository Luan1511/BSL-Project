"""Simulate an ESP32 bin node writing to Firebase RTDB, for end-to-end testing.

Writes the same paths as the V1_1 firmware (current_bin_status/gas_sensor,
weight_sensor, camera, relays and the commands/* handshake) plus the history
nodes that import_firebase.py picks up:

  devices/<node>/current_bin_status/gas_sensor/history/<push>   nh3, ch4, weight
  camera_history/<node>/<push>                                   synthetic JPEG

Every mock record carries ``mock: true`` so it can be removed later:

  python scripts/mock_esp32.py --purge            # Firebase side
  -- database side
  DELETE FROM telemetry WHERE metrics->>'mock' = 'true';
  DELETE FROM images WHERE file_name LIKE 'mock_%';   -- objects stay in MinIO

Only stdlib + numpy/cv2 (both in the backend image). Real bins are refused.
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import random
import signal
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

import cv2
import numpy as np

DEFAULT_DB = "bsf-project-9eea6-default-rtdb.asia-southeast1.firebasedatabase.app"
PROTECTED_NODES = {"BSFL_BIN_04"}  # real hardware: never write mock data here
LOCAL_TZ = timezone(timedelta(hours=7))
RELAYS = ("relay_1", "relay_2", "relay_3", "relay_4")
RAW_OFFSET, RAW_PER_KG = 8000, 20500


class Firebase:
    def __init__(self, db: str):
        self.base = f"https://{db}"

    def call(self, method: str, path: str, body=None, query: str = ""):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(f"{self.base}/{path}.json{query}", data=data, method=method,
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read() or b"null")

    def get(self, path, query=""):
        return self.call("GET", path, query=query)

    def put(self, path, body):
        return self.call("PUT", path, body)

    def patch(self, path, body):
        return self.call("PATCH", path, body)

    def push(self, path, body):
        return self.call("POST", path, body)["name"]

    def delete(self, path):
        return self.call("DELETE", path)


class Sensors:
    """Plausible readings for a rearing bin: slow larval growth, a daily feed,
    mean-reverting gas levels with the occasional ammonia spike."""

    def __init__(self, start_kg: float, growth_kg_per_day: float):
        self.t0 = time.time()
        self.start_kg = start_kg
        self.growth = growth_kg_per_day
        self.tare_kg = 0.0
        self.nh3 = 8.0
        self.ch4 = 18.0
        self.spike_left = 0

    def weight(self) -> tuple[float, int]:
        days = (time.time() - self.t0) / 86400
        hour = datetime.now(LOCAL_TZ).hour + datetime.now(LOCAL_TZ).minute / 60
        feed = 1.2 * max(0.0, 1 - ((hour - 7) % 24) / 20)  # 1.2 kg substrate added at 07:00, eaten over the day
        kg = self.start_kg + self.growth * days + feed + random.gauss(0, 0.015) - self.tare_kg
        return round(kg, 3), int(RAW_OFFSET + kg * RAW_PER_KG)

    def gas(self) -> tuple[float, float]:
        if self.spike_left == 0 and random.random() < 0.01:
            self.spike_left = random.randint(3, 8)  # e.g. a burst after feeding / poor ventilation
        target = 32.0 if self.spike_left else 8.0
        self.spike_left = max(0, self.spike_left - 1)
        self.nh3 += 0.25 * (target - self.nh3) + random.gauss(0, 0.6)
        hour = datetime.now(LOCAL_TZ).hour
        self.ch4 += 0.2 * (18 + 8 * math.sin((hour - 9) / 24 * 2 * math.pi) - self.ch4) + random.gauss(0, 1.2)
        self.nh3, self.ch4 = max(0.0, self.nh3), max(0.0, self.ch4)
        return round(self.nh3, 3), round(self.ch4, 3)


def tray_jpeg(node: str, kg: float, seed: int) -> bytes:
    """A top-down 'larvae tray' picture, clearly labelled MOCK."""
    rng = np.random.default_rng(seed)
    h, w = 480, 640
    img = np.full((h, w, 3), (38, 62, 92), np.uint8)  # BGR: dark substrate
    img = cv2.add(img, rng.integers(0, 35, (h, w, 3), dtype=np.uint8))
    img = cv2.GaussianBlur(img, (5, 5), 0)
    for _ in range(int(140 + 30 * kg)):
        cx, cy = int(rng.integers(20, w - 20)), int(rng.integers(20, h - 20))
        axes = (int(rng.integers(7, 13)), int(rng.integers(3, 5)))
        tone = int(rng.integers(170, 225))
        cv2.ellipse(img, (cx, cy), axes, float(rng.integers(0, 180)), 0, 360, (tone - 60, tone - 10, tone), -1)
    cv2.rectangle(img, (0, 0), (w, 34), (20, 20, 20), -1)
    stamp = datetime.now(LOCAL_TZ).strftime("%d/%m/%Y %H:%M:%S")
    cv2.putText(img, f"MOCK {node}  {stamp}", (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 2)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])
    assert ok
    return buf.tobytes()


def time_fields(now: datetime) -> dict:
    return {"timestamp": int(now.timestamp() * 1000), "recorded_at": f"{now:%H:%M:%S} {now.day}/{now.month}/{now.year}",
            "year": now.year, "month": now.month, "day": now.day, "hour": now.hour}


class Node:
    def __init__(self, fb: Firebase, node: str, sensors: Sensors):
        self.fb, self.node, self.s = fb, node, sensors
        self.root = f"devices/{node}"
        self.relays = dict.fromkeys(RELAYS, False)

    def log(self, msg):
        print(f"[{datetime.now(LOCAL_TZ):%Y-%m-%d %H:%M:%S}] {self.node} {msg}", flush=True)

    def boot(self):
        commands = self.fb.get(f"{self.root}/commands") or {}
        defaults = {"capture_now": False, "tare_scale": False, "reset_esp32": False, **dict.fromkeys(RELAYS, False)}
        missing = {k: v for k, v in defaults.items() if k not in commands}
        if missing:
            self.fb.patch(f"{self.root}/commands", missing)
        self.relays = {r: bool(commands.get(r, False)) for r in RELAYS}
        self.fb.put(f"{self.root}/current_bin_status/relays", self.relays)
        self.log(f"boot ok (relays {self.relays})")

    def publish_status(self):
        nh3, ch4 = self.s.gas()
        kg, raw = self.s.weight()
        self.fb.patch(f"{self.root}/current_bin_status", {
            "gas_sensor/ammonia": {"nh3_ppm": nh3},
            "gas_sensor/methane": {"ch4_ppm": ch4},
            "weight_sensor": {"kg": kg, "raw": raw},
            "mock": True,  # lets firebase_live.py tag the live row
        })
        if nh3 > 25:
            self.log(f"NH3 alert {nh3} ppm")
        return nh3, ch4, kg, raw

    def publish_history(self):
        nh3, ch4, kg, raw = self.publish_status()
        entry = {"nh3_ppm": nh3, "ch4_ppm": ch4, "weight_kg": kg, "weight_raw": raw, "mock": True,
                 **time_fields(datetime.now(LOCAL_TZ))}
        key = self.fb.push(f"{self.root}/current_bin_status/gas_sensor/history", entry)
        self.log(f"history {key}: nh3={nh3} ch4={ch4} kg={kg}")

    def capture(self) -> bool:
        kg, _ = self.s.weight()
        jpeg = tray_jpeg(self.node, max(kg, 0), seed=int(time.time()))
        b64 = base64.b64encode(jpeg).decode()
        self.fb.patch(f"{self.root}/current_bin_status/camera", {
            "latest_jpeg": "base64," + b64, "meta": {"format": "jpeg", "size": len(jpeg)}})
        key = self.fb.push(f"camera_history/{self.node}",
                           {"image": "blob,base64," + b64, "timestamp": int(time.time() * 1000), "mock": True})
        self.log(f"capture {key}: {len(jpeg)} bytes")
        return True

    def ack(self, command: str, success: bool, **extra):
        self.fb.patch(f"{self.root}/commands", {command: False, "status": {"last_command": command, "success": success}, **extra})

    def poll_commands(self):
        cmd = self.fb.get(f"{self.root}/commands") or {}
        if cmd.get("capture_now"):
            self.ack("capture_now", self.capture())
        if cmd.get("tare_scale"):
            self.s.tare_kg += self.s.weight()[0]
            self.ack("tare_scale", True)
            self.log("tare done")
        if cmd.get("reset_esp32"):
            self.ack("reset_esp32", True)
            self.log("reset requested, rebooting")
            time.sleep(5)
            self.boot()
        relays = {r: bool(cmd.get(r, False)) for r in RELAYS}
        if relays != self.relays:
            self.relays = relays
            self.fb.put(f"{self.root}/current_bin_status/relays", relays)
            self.log(f"relays {relays}")


def purge(fb: Firebase, node: str):
    for path in (f"devices/{node}/current_bin_status/gas_sensor/history", f"camera_history/{node}"):
        shallow = fb.get(path, "?shallow=true") or {}
        removed = 0
        for key in shallow:
            if fb.get(f"{path}/{key}/mock") is True:
                fb.delete(f"{path}/{key}")
                removed += 1
        print(f"{path}: removed {removed} mock entries")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--db", default=DEFAULT_DB)
    p.add_argument("--node", default="BSFL_BIN_03")
    p.add_argument("--status-seconds", type=float, default=10, help="live reading refresh (firmware: 1.5-5 s)")
    p.add_argument("--history-seconds", type=float, default=300, help="telemetry history point")
    p.add_argument("--camera-seconds", type=float, default=1800, help="scheduled capture, 0 = only on command")
    p.add_argument("--command-seconds", type=float, default=5, help="commands/* poll")
    p.add_argument("--start-kg", type=float, default=6.0)
    p.add_argument("--growth-kg-per-day", type=float, default=0.35)
    p.add_argument("--purge", action="store_true", help="delete mock history/camera entries and exit")
    args = p.parse_args()

    if args.node in PROTECTED_NODES:
        sys.exit(f"{args.node} is a real bin; refusing to write mock data to it")
    fb = Firebase(args.db)
    if args.purge:
        return purge(fb, args.node)

    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    node = Node(fb, args.node, Sensors(args.start_kg, args.growth_kg_per_day))
    print(f"mock ESP32 {args.node} -> {args.db}", flush=True)

    due = dict.fromkeys(("status", "history", "camera", "command"), 0.0)
    every = {"status": args.status_seconds, "history": args.history_seconds,
             "camera": args.camera_seconds, "command": args.command_seconds}
    actions = {"status": node.publish_status, "history": node.publish_history,
               "camera": node.capture, "command": node.poll_commands}
    booted = False
    while True:
        try:
            if not booted:
                node.boot()
                booted = True
            now = time.monotonic()
            for name in ("command", "history", "status", "camera"):
                if every[name] > 0 and now >= due[name]:
                    actions[name]()
                    due[name] = now + every[name]
                    if name == "history":  # history already refreshed the live values
                        due["status"] = now + every["status"]
        except (urllib.error.URLError, TimeoutError, OSError) as exc:  # WiFi drop on a real node; keep going
            print(f"firebase error: {exc!r}", flush=True)
            time.sleep(5)
        time.sleep(0.5)


if __name__ == "__main__":
    main()
