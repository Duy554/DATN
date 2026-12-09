package vn.smartlocker.pricing;

import java.math.BigDecimal;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Chính sách giá (mục 3.4.3). Giá trị mặc định nằm ở application.yml, khóa smartlocker.pricing.
 *
 * @param baseHourlyRate      đơn giá cơ sở, đồng/giờ
 * @param minBillableMinutes  thời lượng tính phí tối thiểu (20)
 * @param graceMinutes        ân hạn trước khi tính phụ phí quá hạn (10)
 * @param surchargeCapMinutes trần chung của phụ phí quá hạn + phí bỏ lại đồ (30)
 * @param holdFeeMinutes      phí giữ chỗ khi không nhận ngăn (20)
 * @param kMin                cận dưới hệ số giá (0,8)
 * @param kMax                cận trên hệ số giá (2,5)
 */
@ConfigurationProperties(prefix = "smartlocker.pricing")
public record PricingProperties(
    BigDecimal baseHourlyRate,
    int minBillableMinutes,
    int graceMinutes,
    int surchargeCapMinutes,
    int holdFeeMinutes,
    BigDecimal kMin,
    BigDecimal kMax) {
}
