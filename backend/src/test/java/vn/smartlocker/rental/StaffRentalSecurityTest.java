package vn.smartlocker.rental;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import vn.smartlocker.config.SecurityConfig;

/** Quyền truy cập GET /api/staff/rentals theo SecurityConfig thật (mục 3.3.2). */
@WebMvcTest(StaffRentalController.class)
@Import({SecurityConfig.class, InMemoryRentalStore.class})
class StaffRentalSecurityTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    InMemoryRentalStore store;

    @MockitoBean
    UserDetailsService userDetailsService;

    @Test
    void anonymousGets401() throws Exception {
        mvc.perform(get("/api/staff/rentals")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(roles = "USER")
    void renterGets403() throws Exception {
        mvc.perform(get("/api/staff/rentals")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "STAFF")
    void staffGetsListWithoutQrToken() throws Exception {
        Instant start = Instant.parse("2026-12-10T08:00:00Z");
        store.save(new RentalRecord("R-1", "khach02", "TU-01", "A3", start, start.plusSeconds(3600), 10_000,
            "SLK1", RentalStatus.ACTIVE, PaymentStatus.PAID));

        mvc.perform(get("/api/staff/rentals").param("q", "khach02"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value("R-1"))
            .andExpect(jsonPath("$[0].renter").value("khach02"))
            .andExpect(jsonPath("$[0].paymentStatus").value("PAID"))
            .andExpect(jsonPath("$[0].qrToken").doesNotExist());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminAllowed() throws Exception {
        mvc.perform(get("/api/staff/rentals")).andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "STAFF")
    void rejectsOutOfRangeLimit() throws Exception {
        mvc.perform(get("/api/staff/rentals").param("limit", "0")).andExpect(status().isBadRequest());
    }
}
