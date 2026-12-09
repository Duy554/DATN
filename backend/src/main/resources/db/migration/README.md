# Flyway migrations

Copy hai migration hiện có của nhóm vào thư mục này, giữ nguyên tên:

- `V1__core_persistence.sql` (6 bảng Users, Stations, Lockers, Transactions, Payments, Audit_Logs)
- `V2__allocation_and_history_guards.sql` (4 trigger chống trùng phân bổ, bảo vệ lịch sử và nhật ký)

Migration mới đánh số tiếp: `V3__device_events.sql` (bảng sự kiện thiết bị có unique `event_id`), ...
Không sửa file đã chạy; muốn đổi lược đồ thì thêm migration mới.
