package vn.smartlocker.realtime;

import java.util.Map;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** GET /api/ws/ticket → {"ticket": "...", "expiresInSeconds": 30} */
@RestController
@RequestMapping("/api/ws")
public class WsTicketController {

    private final WsTicketService ticketService;

    public WsTicketController(WsTicketService ticketService) {
        this.ticketService = ticketService;
    }

    @GetMapping("/ticket")
    @PreAuthorize("hasAnyRole('STAFF','ADMIN')")
    public Map<String, Object> ticket(Authentication authentication) {
        return Map.of(
            "ticket", ticketService.issue(authentication.getName()),
            "expiresInSeconds", WsTicketService.TTL.toSeconds());
    }
}
