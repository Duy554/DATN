# ml-service (giai đoạn mở rộng)

Theo quyết định phạm vi ngày 22/11/2026, định giá động bằng XGBoost được hoãn. Thư mục này giữ chỗ cho:

- `POST /forecast` (FastAPI): nhận `stationId`, khung giờ → trả dự báo số lượt thuê.
- Backend chuyển dự báo thành hệ số `k`, kẹp trong [0,8; 2,5] (`PricingService.clampK`). Thiếu dự báo thì `k = 1`.
- Đánh giá: so sánh XGBoost với trung bình cùng cụm, cùng thứ, cùng khung giờ; báo cáo MAE, RMSE (mục 4.3.1).
