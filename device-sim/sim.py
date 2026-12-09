"""Giả lập ESP32 của một cụm tủ 3 ngăn qua MQTT (Bảng 3.7).

- Gửi heartbeat lên tu/kiem_tra/<ma_tu> mỗi 15 giây, đăng ký LWT "offline".
- Nhận lệnh OPEN ở tu/dieu_khien/<ma_tu>, bỏ qua lệnh trùng cmdId hoặc đã hết hạn.
- Nhận lệnh PING (tab Truyền thông), chỉ trả COMMAND_RESULT ACCEPTED, không mở cửa.
- Phản hồi kết quả lệnh, rồi sự kiện cửa OPEN và CLOSED (mỗi sự kiện có eventId riêng)
  lên tu/trang_thai/<ma_tu>.

Chạy:  pip install -r requirements.txt
       python sim.py --host localhost --port 1883 --unit TU-01 --user TU-01 --password <mat-khau>
"""

from __future__ import annotations

import argparse
import json
import threading
import time
import uuid
from datetime import datetime, timezone

import paho.mqtt.client as mqtt

LOCKERS = ("A1", "A2", "A3")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class LockerUnit:
    def __init__(self, unit: str, door_open_seconds: float) -> None:
        self.unit = unit
        self.door_open_seconds = door_open_seconds
        self.doors = {no: "CLOSED" for no in LOCKERS}
        self.seen_cmd_ids: set[str] = set()
        self.client: mqtt.Client | None = None

    # ---- MQTT ----
    def topic(self, kind: str) -> str:
        return f"tu/{kind}/{self.unit}"

    def publish(self, kind: str, payload: dict, qos: int = 1) -> None:
        assert self.client is not None
        self.client.publish(self.topic(kind), json.dumps(payload), qos=qos, retain=False)

    def on_connect(self, client, userdata, flags, reason_code, properties):  # noqa: ARG002
        print(f"[{self.unit}] kết nối broker: {reason_code}")
        client.subscribe(self.topic("dieu_khien"), qos=1)
        self.publish("kiem_tra", {"schemaVersion": 1, "status": "online", "at": now_iso()}, qos=0)
        # Đồng bộ trạng thái cửa hiện tại sau khi (kết nối lại)
        for no, door in self.doors.items():
            self.door_event(no, door)

    def on_message(self, client, userdata, msg):  # noqa: ARG002
        try:
            cmd = json.loads(msg.payload.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            print(f"[{self.unit}] bỏ qua bản tin không phải JSON")
            return
        self.handle_command(cmd)

    # ---- Nghiệp vụ thiết bị ----
    def handle_command(self, cmd: dict) -> None:
        cmd_id = str(cmd.get("cmdId", ""))
        locker_no = str(cmd.get("lockerNo", ""))
        if not cmd_id or cmd_id in self.seen_cmd_ids:
            print(f"[{self.unit}] lệnh trùng hoặc thiếu cmdId, bỏ qua: {cmd_id}")
            return
        self.seen_cmd_ids.add(cmd_id)

        expires_at = cmd.get("expiresAt")
        if expires_at and datetime.fromisoformat(expires_at.replace("Z", "+00:00")) < datetime.now(timezone.utc):
            self.publish("trang_thai", self.ack(cmd_id, locker_no, "REJECTED", "EXPIRED"))
            return
        if cmd.get("action") == "PING":
            print(f"[{self.unit}] PING (cmdId {cmd_id[:8]})")
            self.publish("trang_thai", self.ack(cmd_id, None, "ACCEPTED", None))
            return
        if cmd.get("action") != "OPEN" or locker_no not in self.doors:
            self.publish("trang_thai", self.ack(cmd_id, locker_no, "REJECTED", "INVALID_TARGET"))
            return

        print(f"[{self.unit}] OPEN {locker_no} (cmdId {cmd_id[:8]})")
        self.publish("trang_thai", self.ack(cmd_id, locker_no, "ACCEPTED", None))
        self.set_door(locker_no, "OPEN")
        threading.Timer(self.door_open_seconds, self.set_door, args=(locker_no, "CLOSED")).start()

    def ack(self, cmd_id: str, locker_no: str | None, result: str, reason: str | None) -> dict:
        return {
            "schemaVersion": 1,
            "type": "COMMAND_RESULT",
            "eventId": str(uuid.uuid4()),
            "cmdId": cmd_id,
            "lockerNo": locker_no,
            "result": result,
            "reason": reason,
            "at": now_iso(),
        }

    def set_door(self, locker_no: str, door: str) -> None:
        self.doors[locker_no] = door
        self.door_event(locker_no, door)

    def door_event(self, locker_no: str, door: str) -> None:
        self.publish(
            "trang_thai",
            {
                "schemaVersion": 1,
                "type": "DOOR",
                "eventId": str(uuid.uuid4()),
                "lockerNo": locker_no,
                "door": door,
                "at": now_iso(),
            },
        )

    def heartbeat_loop(self, interval: float) -> None:
        while True:
            time.sleep(interval)
            self.publish("kiem_tra", {"schemaVersion": 1, "status": "online", "at": now_iso()}, qos=0)


def main() -> None:
    parser = argparse.ArgumentParser(description="Giả lập ESP32 Smart Locker qua MQTT")
    parser.add_argument("--host", default="localhost")
    parser.add_argument("--port", type=int, default=1883)
    parser.add_argument("--unit", default="TU-01", help="Mã cụm tủ, cũng là username MQTT theo ACL")
    parser.add_argument("--user", default=None)
    parser.add_argument("--password", default=None)
    parser.add_argument("--heartbeat", type=float, default=15.0)
    parser.add_argument("--door-open-seconds", type=float, default=5.0)
    args = parser.parse_args()

    unit = LockerUnit(args.unit, args.door_open_seconds)
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"sim-{args.unit}", clean_session=False)
    if args.user:
        client.username_pw_set(args.user, args.password)
    client.will_set(
        f"tu/kiem_tra/{args.unit}",
        json.dumps({"schemaVersion": 1, "status": "offline"}),
        qos=0,
        retain=False,
    )
    client.on_connect = unit.on_connect
    client.on_message = unit.on_message
    unit.client = client

    client.connect(args.host, args.port, keepalive=30)
    threading.Thread(target=unit.heartbeat_loop, args=(args.heartbeat,), daemon=True).start()
    print(f"[{args.unit}] đang chạy, Ctrl+C để dừng")
    try:
        client.loop_forever()
    except KeyboardInterrupt:
        client.disconnect()


if __name__ == "__main__":
    main()
