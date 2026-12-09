# web-admin

React + Vite + TypeScript. Một app cho cả ADMIN/STAFF (`/dashboard`, `/monitor`, `/payments`, `/admin/*`) và USER (`/u/*`, giao diện dạng điện thoại).

## Màn hình

- **Tổng quan:** Ngăn đang thuê, Doanh thu hôm nay, Cảnh báo mở; mô hình 3D tủ nguyên mẫu 3 ngăn (three.js). Kéo để xoay, bấm vào linh kiện (ESP32, relay, khóa solenoid, micro-switch, OLED, keypad, PCF8574, TCA9548A, DS3231, Load Cell + HX711, LM2596, buzzer, dây bus I²C) để làm nổi bật và xem vai trò, giao tiếp, trạng thái.
- **Giám sát:** chú thích Trống / Đã đặt / Sắp đến hạn / Nhầm lẫn và các ô A1, A2, A3…; bấm ô để cấp PIN ngoại tuyến hoặc mở khẩn cấp.
- **Thanh toán:** mã VietQR (EMVCo) có sẵn số tiền và nội dung chuyển khoản `SLK<mã phiên>`, nhật ký giao dịch, xác nhận đã nhận tiền.
- **Người dùng**, **Nhật ký kiểm toán** (chỉ ADMIN).
- **USER:** tìm tủ → đặt → QR thanh toán → QR mở tủ, đếm ngược, mở / trả → lịch sử.

## Lệnh

```powershell
npm install
npm run dev                         # proxy /api, /ws sang http://localhost:8080
$env:VITE_USE_MOCK="true"; npm run dev   # dữ liệu giả, không cần backend
npm run lint
npm run build
```

## Biến môi trường

Xem `.env.example`. Tài khoản nhận tiền cho VietQR đặt bằng `VITE_BANK_BIN`, `VITE_BANK_ACCOUNT`, `VITE_BANK_ACCOUNT_NAME`, `VITE_BANK_NAME`. Nếu không đặt, app dùng tài khoản demo `0000000000` và hiện cảnh báo.
