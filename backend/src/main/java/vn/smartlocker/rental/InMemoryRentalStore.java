package vn.smartlocker.rental;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/**
 * Kho phiên thuê tạm trong bộ nhớ, mất khi khởi động lại. Chỉ dùng cho giai đoạn nguyên mẫu,
 * trước khi gộp lược đồ cơ sở dữ liệu của nhóm.
 */
@Component
public class InMemoryRentalStore implements RentalLookup {

    private final Map<String, RentalRecord> rentals = new ConcurrentHashMap<>();

    /** Thêm mới hoặc ghi đè phiên cùng id. */
    public void save(RentalRecord rental) {
        rentals.put(rental.id(), rental);
    }

    @Override
    public List<RentalRecord> findAllNewestFirst() {
        return rentals.values().stream()
            .sorted(Comparator.comparing(RentalRecord::startsAt).reversed().thenComparing(RentalRecord::id))
            .toList();
    }
}
