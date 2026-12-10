package vn.smartlocker.rental;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Tra cứu phiên thuê cho STAFF/ADMIN: sắp xếp, tìm kiếm, giới hạn số dòng. */
class StaffRentalControllerTest {

    private static final Instant T0 = Instant.parse("2026-12-10T08:00:00Z");

    private final InMemoryRentalStore store = new InMemoryRentalStore();
    private final StaffRentalController controller = new StaffRentalController(store);

    @BeforeEach
    void seed() {
        store.save(rental("R-1099", "khach02", "TU-01", "A3", T0, RentalStatus.ACTIVE));
        store.save(rental("R-1100", "khach03", "TU-02", "A2", T0.plusSeconds(600), RentalStatus.RESERVED));
        store.save(rental("R-1080", "user", "TU-01", "A1", T0.minusSeconds(86_400), RentalStatus.COMPLETED));
    }

    @Test
    void listsNewestFirst() {
        assertEquals(List.of("R-1100", "R-1099", "R-1080"), ids(controller.rentals(null, 200)));
    }

    @Test
    void searchesByRenterIdTransferCodeAndLocker() {
        assertEquals(List.of("R-1099"), ids(controller.rentals("KHACH02", 200)));
        assertEquals(List.of("R-1100"), ids(controller.rentals("r-1100", 200)));
        assertEquals(List.of("R-1080"), ids(controller.rentals("SLK1080", 200)));
        assertEquals(List.of("R-1099", "R-1080"), ids(controller.rentals("TU-01/", 200)));
        assertEquals(List.of(), ids(controller.rentals("khong-co", 200)));
    }

    @Test
    void blankQueryMeansNoFilter() {
        assertEquals(3, controller.rentals("   ", 200).size());
    }

    @Test
    void capsResultSize() {
        assertEquals(List.of("R-1100"), ids(controller.rentals(null, 1)));
    }

    @Test
    void viewExposesIsoTimesAndMinutes() {
        StaffRentalController.RentalView v = controller.rentals("R-1099", 200).get(0);
        assertEquals("2026-12-10T08:00:00Z", v.startsAt());
        assertEquals("2026-12-10T09:30:00Z", v.endsAt());
        assertEquals(90, v.minutes());
        assertEquals(PaymentStatus.PAID, v.paymentStatus());
    }

    @Test
    void saveReplacesExistingRental() {
        store.save(rental("R-1099", "khach02", "TU-01", "A3", T0, RentalStatus.COMPLETED));
        assertEquals(RentalStatus.COMPLETED, controller.rentals("R-1099", 200).get(0).status());
        assertEquals(3, controller.rentals(null, 200).size());
    }

    private static List<String> ids(List<StaffRentalController.RentalView> rows) {
        return rows.stream().map(StaffRentalController.RentalView::id).toList();
    }

    private static RentalRecord rental(String id, String renter, String station, String locker, Instant start,
                                       RentalStatus status) {
        return new RentalRecord(id, renter, station, locker, start, start.plusSeconds(90 * 60), 15_000,
            "SLK" + id.substring(2), status, PaymentStatus.PAID);
    }
}
