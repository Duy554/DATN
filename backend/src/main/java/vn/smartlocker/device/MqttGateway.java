package vn.smartlocker.device;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken;
import org.eclipse.paho.client.mqttv3.MqttCallbackExtended;
import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttConnectOptions;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.eclipse.paho.client.mqttv3.MqttMessage;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

/**
 * Cầu nối Backend ↔ MQTT Broker theo Bảng 3.7.
 *
 * <p>Đã làm: kết nối lại tự động, đăng ký lại topic sau khi kết nối lại, chống xử lý trùng theo
 * eventId (trong bộ nhớ), đẩy bản tin lên WebSocket, gửi lệnh OPEN có cmdId.
 * <p>Cần làm tiếp: lưu sự kiện vào bảng có unique eventId, cập nhật trạng thái cửa của Locker,
 * đánh dấu UNKNOWN khi nhận LWT, kiểm tra lệnh hết hạn.
 */
@Component
public class MqttGateway implements DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(MqttGateway.class);
    private static final Pattern EVENT_ID = Pattern.compile("\"eventId\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern SAFE_ID = Pattern.compile("[A-Za-z0-9_-]{1,32}");
    private static final String[] SUBSCRIPTIONS = {"tu/trang_thai/+", "tu/kiem_tra/+", "tu/log/+"};
    private static final int[] SUBSCRIPTION_QOS = {1, 0, 1};

    private final MqttProperties props;
    private final SimpMessagingTemplate messaging;
    private final DeviceTrafficLog trafficLog;
    private final Set<String> seenEventIds = Collections.synchronizedSet(Collections.newSetFromMap(
        new LinkedHashMap<String, Boolean>() {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Boolean> eldest) {
                return size() > 5_000;
            }
        }));

    private MqttClient client;

    public MqttGateway(MqttProperties props, SimpMessagingTemplate messaging, DeviceTrafficLog trafficLog) {
        this.props = props;
        this.messaging = messaging;
        this.trafficLog = trafficLog;
    }

    /** Trạng thái kết nối cho tab Truyền thông. */
    public record Status(boolean mqttEnabled, boolean connected, String brokerUri, String clientId,
                         List<String> subscriptions) {
    }

    public Status status() {
        return new Status(props.enabled(), client != null && client.isConnected(), props.uri(), props.clientId(),
            List.of(SUBSCRIPTIONS));
    }

    @EventListener(ApplicationReadyEvent.class)
    public void connect() {
        if (!props.enabled()) {
            log.info("MQTT đang tắt (MQTT_ENABLED=false), bỏ qua kết nối broker");
            return;
        }
        try {
            client = new MqttClient(props.uri(), props.clientId(), new MemoryPersistence());
            client.setCallback(new Callback());
            MqttConnectOptions options = new MqttConnectOptions();
            options.setAutomaticReconnect(true);
            options.setCleanSession(false);
            options.setKeepAliveInterval(30);
            if (props.username() != null && !props.username().isBlank()) {
                options.setUserName(props.username());
                options.setPassword(props.password() == null ? new char[0] : props.password().toCharArray());
            }
            client.connect(options);
        } catch (MqttException e) {
            log.error("Không kết nối được MQTT broker {}: {}", props.uri(), e.getMessage());
            trafficLog.system("Không kết nối được " + props.uri() + ": " + e.getMessage());
        }
    }

    /**
     * Gửi lệnh OPEN tới tủ. Trả về cmdId để lưu vào phiên thuê và nhật ký kiểm toán.
     * Chỉ gọi sau khi Service đã kiểm tra quyền, phiên thuê và trạng thái ngăn.
     */
    public String publishOpen(String lockerUnitId, String lockerNo, String actionId) {
        requireSafe(lockerNo, "lockerNo");
        return publishCommand(lockerUnitId, "OPEN", lockerNo, actionId);
    }

    /**
     * Gửi lệnh PING (không mở cửa) để kiểm tra đường truyền backend → broker → ESP32 → backend.
     * Tủ trả COMMAND_RESULT ACCEPTED với cùng cmdId.
     */
    public String publishPing(String lockerUnitId, String actionId) {
        return publishCommand(lockerUnitId, "PING", null, actionId);
    }

    private String publishCommand(String lockerUnitId, String action, String lockerNo, String actionId) {
        requireSafe(lockerUnitId, "lockerUnitId");
        requireSafe(actionId, "actionId");
        if (client == null || !client.isConnected()) {
            throw new IllegalStateException("MQTT chưa kết nối");
        }
        String cmdId = UUID.randomUUID().toString();
        Instant now = Instant.now();
        // Mọi giá trị chèn vào đều đã qua SAFE_ID hoặc là UUID / Instant nên không cần escape JSON
        String lockerField = lockerNo == null ? "" : ",\"lockerNo\":\"" + lockerNo + "\"";
        String payload = """
            {"schemaVersion":1,"cmdId":"%s","actionId":"%s","action":"%s","lockerUnitId":"%s"%s,"issuedAt":"%s","expiresAt":"%s"}"""
            .formatted(cmdId, actionId, action, lockerUnitId, lockerField, now, now.plusSeconds(15));
        String topic = "tu/dieu_khien/" + lockerUnitId;
        try {
            MqttMessage message = new MqttMessage(payload.getBytes(StandardCharsets.UTF_8));
            message.setQos(1);
            message.setRetained(false);
            client.publish(topic, message);
        } catch (MqttException e) {
            trafficLog.system("Gửi " + action + " tới " + topic + " thất bại: " + e.getMessage());
            throw new IllegalStateException("Gửi lệnh MQTT thất bại", e);
        }
        trafficLog.outgoing(topic, payload);
        return cmdId;
    }

    @Override
    public void destroy() throws Exception {
        if (client != null && client.isConnected()) {
            client.disconnect();
            client.close();
        }
    }

    private static void requireSafe(String value, String name) {
        if (value == null || !SAFE_ID.matcher(value).matches()) {
            throw new IllegalArgumentException(name + " không hợp lệ");
        }
    }

    private void handle(String topic, String payload) {
        String[] parts = topic.split("/");
        if (parts.length != 3) {
            return;
        }
        String kind = parts[1];
        String lockerUnitId = parts[2];
        Matcher m = EVENT_ID.matcher(payload);
        if (m.find() && !seenEventIds.add(m.group(1))) {
            log.debug("Bỏ qua sự kiện trùng {}", m.group(1));
            return;
        }
        // Ép kiểu Object: Spring 7 có thêm overload convertAndSend(Object, Map headers) gây mơ hồ với Map payload
        messaging.convertAndSend("/topic/devices/" + lockerUnitId, (Object) Map.of(
            "kind", kind,
            "lockerUnitId", lockerUnitId,
            "payload", payload,
            "receivedAt", Instant.now().toString()));
    }

    private final class Callback implements MqttCallbackExtended {
        @Override
        public void connectComplete(boolean reconnect, String serverURI) {
            log.info("MQTT {} tới {}", reconnect ? "kết nối lại" : "đã kết nối", serverURI);
            try {
                client.subscribe(SUBSCRIPTIONS, SUBSCRIPTION_QOS);
                trafficLog.system((reconnect ? "Đã kết nối lại " : "Đã kết nối ") + serverURI
                    + ", đăng ký " + String.join(", ", SUBSCRIPTIONS));
            } catch (MqttException e) {
                log.error("Đăng ký topic thất bại: {}", e.getMessage());
                trafficLog.system("Đăng ký topic thất bại: " + e.getMessage());
            }
        }

        @Override
        public void connectionLost(Throwable cause) {
            String reason = cause == null ? "không rõ" : cause.getMessage();
            log.warn("Mất kết nối MQTT: {}", reason);
            trafficLog.system("Mất kết nối broker: " + reason);
        }

        @Override
        public void messageArrived(String topic, MqttMessage message) {
            try {
                String payload = new String(message.getPayload(), StandardCharsets.UTF_8);
                trafficLog.incoming(topic, payload);
                handle(topic, payload);
            } catch (RuntimeException e) {
                log.error("Lỗi xử lý bản tin {}: {}", topic, e.getMessage());
            }
        }

        @Override
        public void deliveryComplete(IMqttDeliveryToken token) {
            // PUBACK tầng giao thức; xác nhận cửa mở dựa vào sự kiện cảm biến, không dựa vào đây
        }
    }
}
