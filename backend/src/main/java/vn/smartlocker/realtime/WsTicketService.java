package vn.smartlocker.realtime;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Vé dùng một lần, hạn 30 giây, để mở WebSocket trực tiếp tới backend khi frontend chạy trên
 * domain khác (Vercel không proxy WebSocket). Vé được lấy qua /api/ws/ticket (đi qua proxy, có phiên).
 */
@Service
public class WsTicketService {

    static final Duration TTL = Duration.ofSeconds(30);

    private final SecureRandom random = new SecureRandom();
    private final Map<String, Entry> tickets = new ConcurrentHashMap<>();

    public String issue(String username) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String ticket = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tickets.put(ticket, new Entry(username, Instant.now().plus(TTL)));
        return ticket;
    }

    /** Trả về username nếu vé hợp lệ; vé bị xóa ngay khi dùng. */
    public Optional<String> consume(String ticket) {
        if (ticket == null || ticket.isBlank()) {
            return Optional.empty();
        }
        Entry entry = tickets.remove(ticket);
        if (entry == null || entry.expiresAt().isBefore(Instant.now())) {
            return Optional.empty();
        }
        return Optional.of(entry.username());
    }

    @Scheduled(fixedDelay = 60_000)
    void purgeExpired() {
        Instant now = Instant.now();
        tickets.values().removeIf(e -> e.expiresAt().isBefore(now));
    }

    private record Entry(String username, Instant expiresAt) {
    }
}
