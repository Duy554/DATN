package vn.smartlocker.pricing;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

/** Ca kiểm thử cho quy tắc giá mục 3.4.3 (minh chứng cho mục 4.3.2). */
class PricingServiceTest {

    private static final BigDecimal RATE = BigDecimal.valueOf(10_000);

    private final PricingService service = new PricingService(new PricingProperties(
        RATE, 20, 10, 30, 20, new BigDecimal("0.8"), new BigDecimal("2.5")));

    @Test
    void ninetyMinutesAtBaseRate() {
        assertEquals(15_000, service.rentalFee(RATE, 90));
    }

    @Test
    void shortRentalIsBilledAtMinimumTwentyMinutes() {
        // 10.000 × 20 / 60 = 3.333,33 → 3.333
        assertEquals(3_333, service.rentalFee(RATE, 5));
        assertEquals(20, service.billableMinutes(5));
    }

    @Test
    void roundsHalfUpOnce() {
        // 10.000 × 25 / 60 = 4.166,67 → 4.167
        assertEquals(4_167, service.rentalFee(RATE, 25));
    }

    @Test
    void clampsPriceFactor() {
        assertEquals(0, new BigDecimal("2.5").compareTo(service.clampK(new BigDecimal("3.0"))));
        assertEquals(0, new BigDecimal("0.8").compareTo(service.clampK(new BigDecimal("0.5"))));
        assertEquals(0, BigDecimal.ONE.compareTo(service.clampK(null)));
        assertEquals(0, new BigDecimal("1.4").compareTo(service.clampK(new BigDecimal("1.4"))));
    }

    @Test
    void adjustedRateAtUpperBound() {
        BigDecimal rate = service.hourlyRate(new BigDecimal("9"));
        assertEquals(0, BigDecimal.valueOf(25_000).compareTo(rate));
        assertEquals(37_500, service.rentalFee(rate, 90));
    }

    @Test
    void noSurchargeWithinGracePeriod() {
        assertEquals(0, service.surcharge(RATE, 8, 0));
    }

    @Test
    void surchargeCountsMinutesAfterGrace() {
        // quá hạn 25 phút → tính 15 phút → 2.500
        assertEquals(2_500, service.surcharge(RATE, 25, 0));
    }

    @Test
    void surchargeAndAbandonedItemsShareThirtyMinuteCap() {
        assertEquals(5_000, service.surcharge(RATE, 60, 20));
    }

    @Test
    void holdFeeIsTwentyMinutes() {
        assertEquals(3_333, service.holdFee(RATE));
    }

    @Test
    void quoteUsesBaseRateWhenNoForecast() {
        PricingService.Quote quote = service.quote(null, 90);
        assertEquals(10_000, quote.hourlyRate());
        assertEquals(90, quote.billableMinutes());
        assertEquals(15_000, quote.rentalFee());
    }
}
