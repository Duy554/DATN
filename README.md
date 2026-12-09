# Smart Locker – Giải pháp tủ thông minh tích hợp AI

Đồ án tốt nghiệp, Khoa Viễn thông 1, PTIT. Monorepo gồm backend, web quản trị / người thuê, giả lập thiết bị và hạ tầng.

**Bản xem trước (dữ liệu giả):** https://duy554.github.io/DATN/
Tài khoản demo: `admin` / `1` (quản trị) và `user` / `1` (người thuê). Bản này chạy hoàn toàn trên trình duyệt, không có backend, thiết bị hay giao dịch thật.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `backend/` | Spring Boot 4.0.10, Java 21, SQL Server 2022, Flyway, Spring Security (phiên + CSRF), MQTT (Paho), WebSocket STOMP |
| `web-admin/` | React + Vite + TypeScript. Màn hình ADMIN/STAFF và màn hình USER dạng điện thoại |
| `device-sim/` | Script Python giả lập ESP32 qua MQTT để test khi chưa có phần cứng |
| `firmware/` | Firmware ESP32 (PlatformIO), đưa code của nhóm vào đây |
| `ml-service/` | FastAPI + XGBoost dự báo nhu cầu (giai đoạn mở rộng, đang hoãn) |
| `infra/` | `docker-compose.yml`, cấu hình Mosquitto (bắt buộc đăng nhập + ACL theo topic) |
| `.github/workflows/` | CI backend, CI web, deploy GitHub Pages |

## Phân quyền

| Chức năng | ADMIN | USER |
|---|---|---|
| Tổng quan: ngăn đang thuê, doanh thu, cảnh báo mở, mô hình 3D tủ (bấm linh kiện để xem) | ✓ | |
| Giám sát ngăn: Trống / Đã đặt / Sắp đến hạn / Nhầm lẫn | ✓ | |
| Mở khẩn cấp (bắt nhập lý do), cấp PIN ngoại tuyến | ✓ | |
| Truyền thông: trạng thái MQTT, nhật ký bản tin vào/ra, gửi `PING` / `OPEN` (bắt nhập lý do) và đo thời gian khứ hồi | ✓ | |
| Thanh toán: mã VietQR có số tiền + nội dung CK, xác nhận đã nhận tiền, nhật ký giao dịch | ✓ | |
| Người dùng (khóa / mở khóa), nhật ký kiểm toán | ✓ | |
| Tìm tủ, đặt tủ, thanh toán bằng mã QR chuyển khoản | | ✓ |
| Mã QR mở tủ, đếm ngược, mở ngăn, trả tủ | | ✓ |
| Lịch sử thuê và thanh toán của mình | | ✓ |

STAFF (theo draft) dùng chung màn hình vận hành với ADMIN, trừ Người dùng và Nhật ký kiểm toán. Backend vẫn kiểm tra quyền ở từng API.

## Chạy local

Cần: Docker Desktop, JDK 21, Node 22+.

```powershell
cd infra
copy .env.example .env      # sửa mật khẩu trong .env
docker compose run --rm mosquitto mosquitto_passwd -c -b /mosquitto/config/passwd backend <mat-khau-mqtt>
docker compose up -d --build
```

Web (dev, proxy `/api` và `/ws` sang `localhost:8080`):

```powershell
cd web-admin
npm install
npm run dev
```

Chỉ xem giao diện với dữ liệu giả, không cần backend:

```powershell
cd web-admin
$env:VITE_USE_MOCK="true"; npm run dev
```

## Deploy

- **GitHub Pages (bản dữ liệu giả):** Settings → Pages → Source: **GitHub Actions**. Mỗi lần push `web-admin/**` lên `main`, workflow `pages.yml` tự build và deploy.
- **Vercel (bản thật):** import repo, Root Directory `web-admin`, sửa domain backend trong `web-admin/vercel.json`. Vercel chuyển `/api/*` sang backend nên cookie phiên và CSRF hoạt động như chạy local.
- **Backend:** không chạy được trên GitHub Pages hay Vercel. Dùng `infra/docker-compose.yml` trên laptop + `tailscale funnel 8080`, hoặc Render (Docker) + Azure SQL.

Chi tiết từng phần: [backend/README.md](backend/README.md), [web-admin/README.md](web-admin/README.md), [device-sim/README.md](device-sim/README.md).
