package vn.smartlocker.rental;

import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

/**
 * GET /api/staff/rentals?q=khach02&amp;limit=200: tra cứu phiên thuê để hỗ trợ khách
 * (STAFF, ADMIN qua quy tắc /api/staff/** của SecurityConfig).
 *
 * <p>q khớp không phân biệt hoa thường với tài khoản, mã phiên, mã chuyển khoản hoặc "mã tủ/số ngăn".
 * Không trả mã QR mở tủ.
 *
 * <p>Không gắn @Validated: để Spring MVC tự kiểm tra ràng buộc tham số và ném
 * HandlerMethodValidationException (trả 400), thay vì ConstraintViolationException (500).
 */
@RestController
@RequestMapping("/api/staff/rentals")
public class StaffRentalController {

    public static final int MAX_LIMIT = 500;

    /** Thời điểm dạng chuỗi ISO-8601, giống các API khác của web quản trị. */
    public record RentalView(String id, String renter, String stationId, String lockerNo, long minutes,
                             String startsAt, String endsAt, long amount, String transferCode,
                             RentalStatus status, PaymentStatus paymentStatus) {

        static RentalView of(RentalRecord r) {
            return new RentalView(r.id(), r.renter(), r.stationId(), r.lockerNo(),
                Duration.between(r.startsAt(), r.endsAt()).toMinutes(),
                r.startsAt().toString(), r.endsAt().toString(), r.amount(), r.transferCode(),
                r.status(), r.paymentStatus());
        }
    }

    private final RentalLookup lookup;

    public StaffRentalController(RentalLookup lookup) {
        this.lookup = lookup;
    }

    @GetMapping
    public List<RentalView> rentals(@RequestParam(required = false) @Size(max = 64) String q,
                                    @RequestParam(defaultValue = "200") @Min(1) @Max(MAX_LIMIT) int limit) {
        String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return lookup.findAllNewestFirst().stream()
            .filter(r -> needle.isEmpty() || matches(r, needle))
            .limit(Math.min(limit, MAX_LIMIT))
            .map(RentalView::of)
            .toList();
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    ResponseEntity<Map<String, String>> invalid(HandlerMethodValidationException e) {
        return ResponseEntity.badRequest().body(Map.of("message", "Tham số tra cứu không hợp lệ."));
    }

    private static boolean matches(RentalRecord r, String needle) {
        return contains(r.renter(), needle)
            || contains(r.id(), needle)
            || contains(r.transferCode(), needle)
            || contains(r.stationId() + "/" + r.lockerNo(), needle);
    }

    private static boolean contains(String value, String needle) {
        return value.toLowerCase(Locale.ROOT).contains(needle);
    }
}
