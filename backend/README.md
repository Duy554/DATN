# Backend Smart Locker

Spring Boot 4.0.10 · Java 21 · SQL Server 2022 · Flyway · Spring Security · Paho MQTT · WebSocket STOMP.

## Đã có trong khung này

| Gói | Nội dung |
|---|---|
| `config/` | `SecurityConfig`: phiên JSESSIONID, CSRF cookie cho SPA, 401/403, logout 204, BCrypt 12. `DevUsersConfig`: 3 tài khoản demo ở profile `dev` |
| `auth/` | `GET /api/auth/csrf`, `POST /api/auth/login`, `GET /api/auth/me` |
| `pricing/` | `PricingService` theo mục 3.4.3 (tối thiểu 20 phút, half-up, ân hạn 10 phút, trần 30 phút, k ∈ [0,8; 2,5]) + `PricingServiceTest`. `GET /api/pricing/quote` |
| `realtime/` | STOMP `/ws`, vé dùng một lần `GET /api/ws/ticket` cho frontend khác domain |
| `device/` | `MqttGateway`: kết nối lại, đăng ký topic Bảng 3.7, chống trùng `eventId`, `publishOpen()` / `publishPing()` có `cmdId`. `CommController` (`/api/staff/comm`) + `DeviceTrafficLog`: tab Truyền thông |

## Gộp code hiện có của nhóm

1. Copy `V1__core_persistence.sql`, `V2__allocation_and_history_guards.sql` vào `src/main/resources/db/migration/`.
2. Copy entity, repository, `AllocationActivationGate` và các test (`AllocationActivationGateTests`, `SqlServerPersistenceIT`, `AuthenticationSecurityTests`).
3. Nếu nhóm đã có `SecurityConfig` / `AuthController`: giữ bản của nhóm, chỉ mang sang phần còn thiếu ghi trong comment đầu file. Web gửi `{"username", "password"}` và đọc `{"username", "role"}`.
4. Ở profile `prod`, cần một `UserDetailsService` đọc bảng `Users`.

## Cần làm tiếp (khớp với web-admin)

Bản GitHub Pages đang giả lập các API dưới đây bằng MSW (`web-admin/src/mocks/handlers.ts`). Backend cần trả đúng dạng JSON trong `web-admin/src/api/types.ts`:

- `GET /api/stations`, `GET /api/stations/{id}/lockers`
- `GET /api/staff/dashboard`
- `POST /api/staff/stations/{id}/lockers/{no}/emergency-open` (body `{reason}`), `.../offline-pin`
- `POST /api/rentals`, `GET /api/rentals/me`, `GET /api/rentals/{id}`, `POST /api/rentals/{id}/open|return`
- `GET /api/admin/payments`, `POST /api/admin/payments/{code}/confirm`, `POST /api/payments/{code}/simulate-paid`
- `GET/PATCH /api/admin/users`, `GET /api/admin/audit-logs`

## Chạy

```powershell
$env:SPRING_PROFILES_ACTIVE="dev"; $env:DB_PASSWORD="<mat-khau-sa>"; $env:DEV_USER_PASSWORD="<mat-khau-demo>"
./mvnw spring-boot:run
```

Tài khoản dev: `admin`, `staff`, `user`, cùng mật khẩu trong `DEV_USER_PASSWORD`. Muốn giống bản GitHub Pages thì đặt `DEV_USER_PASSWORD=1` khi chạy local, không dùng mật khẩu này khi deploy.

Test: `./mvnw verify` (unit test không cần DB).
