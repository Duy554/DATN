package vn.smartlocker.device;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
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
    private final Set<String> seenEventIds = Collections.synchronizedSet(Collections.newSetFromMap(
        new LinkedHashMap<String, Boolean>() {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Boolean> eldest) {
                return size() > 5_000;
            }
        }));

    private MqttClient client;

    public MqttGateway(MqttProperties props, SimpMessagingTemplate messaging) {
        this.props = props;
        this.messaging = messaging;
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
        }
    }

    /**
     * Gửi lệnh OPEN tới tủ. Trả về cmdId để lưu vào phiên thuê và nhật ký kiểm toán.
     * Chỉ gọi sau khi Service đã kiểm tra quyền, phiên thuê và trạng thái ngăn.
     */
    public String publishOpen(String lockerUnitId, String lockerNo, String actionId) {
        requireSafe(lockerUnitId, "lockerUnitId");
        requireSafe(lockerNo, "lockerNo");
        requireSafe(actionId, "actionId");
        if (client == null || !client.isConnected()) {
            throw new IllegalStateException("MQTT chưa kết nối");
        }
        String cmdId = UUID.randomUUID().toString();
        Instant now = Instant.now();
        String payload = """
            {"schemaVersion":1,"cmdId":"%s","actionId":"%s","action":"OPEN","lockerUnitId":"%s","lockerNo":"%s","issuedAt":"%s","expiresAt":"%s"}"""
            .formatted(cmdId, actionId, lockerUnitId, lockerNo, now, now.plusSeconds(15));
        try {
            MqttMessage message = new MqttMessage(payload.getBytes(StandardCharsets.UTF_8));
            message.setQos(1);
            message.setRetained(false);
            client.publish("tu/dieu_khien/" + lockerUnitId, message);
        } catch (MqttException e) {
            throw new IllegalStateException("Gửi lệnh MQTT thất bại", e);
        }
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
        messaging.convertAndSend("/topic/devices/" + lockerUnitId, Map.of(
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
            } catch (MqttException e) {
                log.error("Đăng ký topic thất bại: {}", e.getMessage());
            }
        }

        @Override
        public void connectionLost(Throwable cause) {
            log.warn("Mất kết nối MQTT: {}", cause == null ? "không rõ" : cause.getMessage());
        }

        @Override
        public void messageArrived(String topic, MqttMessage message) {
            try {
                handle(topic, new String(message.getPayload(), StandardCharsets.UTF_8));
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
