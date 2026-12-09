package vn.smartlocker.device;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Tab Truyền thông (STAFF, ADMIN qua quy tắc /api/staff/** của SecurityConfig):
 * xem trạng thái MQTT, bản tin gần nhất của một cụm tủ, gửi lệnh chẩn đoán PING / OPEN.
 *
 * <p>Không có endpoint publish tùy ý: lệnh xuống tủ luôn đi qua {@link MqttGateway} để có cmdId,
 * expiresAt và đúng topic ACL tu/dieu_khien/&lt;mã tủ&gt;.
 */
@RestController
@RequestMapping("/api/staff/comm")
public class CommController {

    private static final Logger log = LoggerFactory.getLogger(CommController.class);
    private static final Pattern SAFE_ID = Pattern.compile("[A-Za-z0-9_-]{1,32}");
    private static final int MESSAGE_LIMIT = 200;
    private static final int MIN_REASON_LENGTH = 8;

    public record CommandRequest(@NotBlank String action, String lockerNo, @Size(max = 500) String reason) {
    }

    public record CommandResult(String cmdId, String status) {
    }

    /** Bản tin trả cho web: at là chuỗi ISO-8601, topic = null với bản tin hệ thống. */
    public record MessageView(long id, DeviceTrafficLog.Direction direction, String topic, String payload, String at) {
    }

    private final MqttGateway gateway;
    private final DeviceTrafficLog trafficLog;

    public CommController(MqttGateway gateway, DeviceTrafficLog trafficLog) {
        this.gateway = gateway;
        this.trafficLog = trafficLog;
    }

    @GetMapping("/status")
    public MqttGateway.Status status() {
        return gateway.status();
    }

    @GetMapping("/{stationId}/messages")
    public List<MessageView> messages(@PathVariable String stationId) {
        requireSafe(stationId, "Mã tủ");
        return trafficLog.recent(stationId, MESSAGE_LIMIT).stream()
            .map(e -> new MessageView(e.id(), e.direction(), e.topic(), e.payload(), e.at().toString()))
            .toList();
    }

    @PostMapping("/{stationId}/commands")
    public CommandResult command(@PathVariable String stationId, @Valid @RequestBody CommandRequest request,
                                 Principal principal) {
        requireSafe(stationId, "Mã tủ");
        String actionId = "COMM-" + UUID.randomUUID().toString().substring(0, 8);
        String cmdId = switch (request.action()) {
            case "PING" -> gateway.publishPing(stationId, actionId);
            case "OPEN" -> {
                requireSafe(request.lockerNo(), "Số ngăn");
                String reason = request.reason() == null ? "" : request.reason().trim();
                if (reason.length() < MIN_REASON_LENGTH) {
                    throw new IllegalArgumentException("Nhập lý do mở ngăn (ít nhất 8 ký tự).");
                }
                String id = gateway.publishOpen(stationId, request.lockerNo(), actionId);
                // Cần làm tiếp: ghi vào bảng nhật ký kiểm toán (action COMM_OPEN) khi có AuditService
                log.info("COMM_OPEN actor={} target={}/{} cmdId={} reason={}",
                    principal.getName(), stationId, request.lockerNo(), id, reason);
                yield id;
            }
            default -> throw new IllegalArgumentException("Lệnh không hợp lệ. Chỉ hỗ trợ PING và OPEN.");
        };
        return new CommandResult(cmdId, "SENT");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<Map<String, String>> badRequest(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Map<String, String>> invalid(MethodArgumentNotValidException e) {
        return ResponseEntity.badRequest().body(Map.of("message", "Dữ liệu lệnh không hợp lệ."));
    }

    @ExceptionHandler(IllegalStateException.class)
    ResponseEntity<Map<String, String>> unavailable(IllegalStateException e) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("message",
            "Backend chưa kết nối được MQTT broker nên không gửi được lệnh (" + e.getMessage() + ")."));
    }

    private static void requireSafe(String value, String name) {
        if (value == null || !SAFE_ID.matcher(value).matches()) {
            throw new IllegalArgumentException(name + " không hợp lệ.");
        }
    }
}
