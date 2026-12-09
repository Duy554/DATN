# firmware

Đưa project ESP32 (PlatformIO / Arduino) của nhóm vào đây, thiết kế RevD2: ESP32 DevKit V1 30 chân, 3 relay SRD-05VDC + khóa solenoid 12 V, 3 micro-switch, 3 OLED SSD1306 qua TCA9548A, 3 keypad 4×4 qua PCF8574, DS3231, HX711.

Hợp đồng MQTT phải khớp `device-sim/sim.py` và `backend/.../device/MqttGateway.java`:

| Topic | Hướng | QoS |
|---|---|---|
| `tu/dieu_khien/{ma_tu}` | Backend → ESP32 (lệnh `OPEN` / `PING` có `cmdId`, `expiresAt`; `PING` chỉ cần trả `COMMAND_RESULT` `ACCEPTED`) | 1 |
| `tu/trang_thai/{ma_tu}` | ESP32 → Backend (kết quả lệnh, sự kiện cửa có `eventId`) | 1 |
| `tu/kiem_tra/{ma_tu}` | heartbeat, LWT | 0 |
| `tu/qr/{ma_tu}` | Backend → ESP32, retain | 1 |
| `tu/log/{ma_tu}` | log ngoại tuyến | 1 |

Không commit mật khẩu Wi-Fi / MQTT: để trong `include/secrets.h` và thêm file đó vào `.gitignore`.
