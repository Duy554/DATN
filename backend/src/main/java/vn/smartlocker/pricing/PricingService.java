package vn.smartlocker.pricing;

import java.math.BigDecimal;
import java.math.RoundingMode;

import org.springframework.stereotype.Service;

/**
 * Tính phí theo mục 3.4.3. Mọi khoản trả về là số nguyên đồng, làm tròn half-up đúng một lần
 * ở bước cuối của từng khoản.
 */
@Service
public class PricingService {

    private static final BigDecimal SIXTY = BigDecimal.valueOf(60);

    private final PricingProperties props;

    public PricingService(PricingProperties props) {
        this.props = props;
    }

    /** Kẹp hệ số k vào [kMin, kMax]; thiếu dự báo hợp lệ (null) thì dùng k = 1. */
    public BigDecimal clampK(BigDecimal k) {
        if (k == null) {
            return BigDecimal.ONE;
        }
        if (k.compareTo(props.kMin()) < 0) {
            return props.kMin();
        }
        if (k.compareTo(props.kMax()) > 0) {
            return props.kMax();
        }
        return k;
    }

    /** P_adjusted = P_base × k. Ghi nhận giá trị này vào phiên thuê tại thời điểm đặt. */
    public BigDecimal hourlyRate(BigDecimal k) {
        return props.baseHourlyRate().multiply(clampK(k));
    }

    /** Phí thuê cơ bản: đơn giá giờ × phút tính phí ÷ 60, tối thiểu minBillableMinutes. */
    public long rentalFee(BigDecimal hourlyRate, long minutes) {
        return feeFor(hourlyRate, billableMinutes(minutes));
    }

    public long billableMinutes(long minutes) {
        return Math.max(Math.max(minutes, 0), props.minBillableMinutes());
    }

    /** Phí giữ chỗ khi khách hủy hoặc không đến nhận ngăn. */
    public long holdFee(BigDecimal hourlyRate) {
        return feeFor(hourlyRate, props.holdFeeMinutes());
    }

    /**
     * Phụ phí quá hạn + phí bỏ lại đồ, dùng chung một mức trần.
     * Cách hiểu đang dùng: chỉ tính các phút quá hạn vượt quá thời gian ân hạn.
     * Nếu nhóm chốt "quá ân hạn thì tính từ phút đầu", sửa dòng tính {@code overdueChargeable}.
     */
    public long surcharge(BigDecimal hourlyRate, long overdueMinutes, long abandonedItemMinutes) {
        long overdueChargeable = Math.max(0, overdueMinutes - props.graceMinutes());
        long total = overdueChargeable + Math.max(0, abandonedItemMinutes);
        return feeFor(hourlyRate, Math.min(total, props.surchargeCapMinutes()));
    }

    public Quote quote(BigDecimal k, long minutes) {
        BigDecimal kUsed = clampK(k);
        BigDecimal rate = hourlyRate(kUsed);
        return new Quote(rate.setScale(0, RoundingMode.HALF_UP).longValue(), kUsed,
            billableMinutes(minutes), rentalFee(rate, minutes));
    }

    private long feeFor(BigDecimal hourlyRate, long minutes) {
        return hourlyRate.multiply(BigDecimal.valueOf(minutes))
            .divide(SIXTY, 0, RoundingMode.HALF_UP)
            .longValueExact();
    }

    public record Quote(long hourlyRate, BigDecimal k, long billableMinutes, long rentalFee) {
    }
}
