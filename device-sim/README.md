# device-sim

Giả lập ESP32 của cụm tủ 3 ngăn (A1–A3) để kiểm thử Backend ↔ Broker khi chưa có phần cứng. Kết quả chạy bằng script này phải ghi là **MÔ PHỎNG** trong Chương 4, không thay cho kiểm thử với ESP32 thật.

```powershell
pip install -r requirements.txt
python sim.py --host localhost --port 1883 --unit TU-01 --user TU-01 --password <mat-khau-mqtt-cua-TU-01>
```

Tạo tài khoản MQTT cho tủ (username = mã tủ, khớp ACL trong `infra/mosquitto/acl`):

```powershell
cd ../infra
docker compose run --rm mosquitto mosquitto_passwd -b /mosquitto/config/passwd TU-01 <mat-khau>
docker compose restart mosquitto
```

Script làm gì: heartbeat 15 giây và LWT "offline"; nhận `OPEN` và `PING` (chỉ phản hồi, không mở cửa) ở `tu/dieu_khien/TU-01`; bỏ qua lệnh trùng `cmdId` hoặc hết hạn; gửi kết quả lệnh và sự kiện cửa OPEN → CLOSED (mỗi sự kiện một `eventId`) lên `tu/trang_thai/TU-01`.
