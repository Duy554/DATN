package vn.smartlocker.rental;

import java.time.Instant;
import java.util.Objects;

/**
 * Một phiên thuê ngăn tủ cùng trạng thái thanh toán của nó.
 * Không chứa mã QR mở tủ: STAFF tra cứu không cần và không được thấy mã này.
 */
public record RentalRecord(
    String id,
    String renter,
    String stationId,
    String lockerNo,
    Instant startsAt,
    Instant endsAt,
    long amount,
    String transferCode,
    RentalStatus status,
    PaymentStatus paymentStatus) {

    public RentalRecord {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(renter, "renter");
        Objects.requireNonNull(stationId, "stationId");
        Objects.requireNonNull(lockerNo, "lockerNo");
        Objects.requireNonNull(startsAt, "startsAt");
        Objects.requireNonNull(endsAt, "endsAt");
        Objects.requireNonNull(transferCode, "transferCode");
        Objects.requireNonNull(status, "status");
        Objects.requireNonNull(paymentStatus, "paymentStatus");
    }
}
