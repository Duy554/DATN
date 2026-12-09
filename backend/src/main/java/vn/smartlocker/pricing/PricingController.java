package vn.smartlocker.pricing;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * GET /api/pricing/quote?stationId=TU-02&minutes=90
 * Phạm vi hiện tại dùng giá cơ sở (k = 1). stationId để sẵn cho dịch vụ dự báo ở giai đoạn mở rộng.
 */
@RestController
@RequestMapping("/api/pricing")
@Validated
public class PricingController {

    private final PricingService pricingService;

    public PricingController(PricingService pricingService) {
        this.pricingService = pricingService;
    }

    @GetMapping("/quote")
    public PricingService.Quote quote(@RequestParam(required = false) String stationId,
                                      @RequestParam @Min(1) @Max(24 * 60) long minutes) {
        return pricingService.quote(null, minutes);
    }
}
