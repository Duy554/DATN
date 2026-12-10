package vn.smartlocker.rental;

import java.util.List;

/**
 * Nguồn dữ liệu phiên thuê cho màn tra cứu. Bản hiện tại là {@link InMemoryRentalStore};
 * khi có migration V1 (bảng Transactions, Payments) thì thay bằng bản đọc JPA,
 * controller không phải đổi.
 */
public interface RentalLookup {

    /** Mọi phiên, phiên bắt đầu muộn nhất đứng đầu. */
    List<RentalRecord> findAllNewestFirst();
}
