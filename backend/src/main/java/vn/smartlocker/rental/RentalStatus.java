package vn.smartlocker.rental;

/** Vòng đời phiên thuê: chờ thanh toán → đã đặt (chưa gửi đồ) → đang gửi đồ → đã trả tủ. */
public enum RentalStatus {
    AWAITING_PAYMENT,
    RESERVED,
    ACTIVE,
    COMPLETED
}
