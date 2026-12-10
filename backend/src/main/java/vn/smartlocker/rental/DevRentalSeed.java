package vn.smartlocker.rental;

import java.time.Duration;
import java.time.Instant;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Profile dev: vài phiên thuê mẫu (cùng mã với bản GitHub Pages) để màn Tra cứu phiên thuê
 * có dữ liệu khi chưa có API đặt tủ phía USER.
 */
@Component
@Profile("dev")
class DevRentalSeed implements ApplicationRunner {

    private final InMemoryRentalStore store;

    DevRentalSeed(InMemoryRentalStore store) {
        this.store = store;
    }

    @Override
    public void run(ApplicationArguments args) {
        Instant now = Instant.now();
        seed("R-1096", "khach05", "TU-02", "A5", now.minus(Duration.ofMinutes(64)), 60, RentalStatus.ACTIVE, PaymentStatus.PAID);
        seed("R-1098", "khach04", "TU-02", "A6", now, 60, RentalStatus.AWAITING_PAYMENT, PaymentStatus.PENDING);
        seed("R-1099", "khach02", "TU-01", "A3", now.minus(Duration.ofMinutes(111)), 120, RentalStatus.ACTIVE, PaymentStatus.PAID);
        seed("R-1100", "khach03", "TU-02", "A2", now.minus(Duration.ofMinutes(5)), 120, RentalStatus.RESERVED, PaymentStatus.PAID);
        seed("R-1101", "user", "TU-01", "A2", now.minus(Duration.ofMinutes(20)), 90, RentalStatus.ACTIVE, PaymentStatus.PAID);
        seed("R-1080", "user", "TU-01", "A1", now.minus(Duration.ofDays(2)), 60, RentalStatus.COMPLETED, PaymentStatus.PAID);
    }

    private void seed(String id, String renter, String station, String locker, Instant start, int minutes,
                      RentalStatus status, PaymentStatus payment) {
        long amount = Math.max(minutes, 20) * 10_000L / 60;
        store.save(new RentalRecord(id, renter, station, locker, start, start.plus(Duration.ofMinutes(minutes)),
            amount, "SLK" + id.substring(2), status, payment));
    }
}
