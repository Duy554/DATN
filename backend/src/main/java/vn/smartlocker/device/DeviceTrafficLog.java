package vn.smartlocker.device;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

import org.springframework.stereotype.Component;

/**
 * Bộ đệm vòng trong bộ nhớ chứa các bản tin MQTT gần nhất (vào, ra, hệ thống) cho tab Truyền thông.
 *
 * <p>Chỉ phục vụ chẩn đoán, mất khi khởi động lại. Sự kiện nghiệp vụ cần lưu lâu dài vẫn đi qua bảng
 * sự kiện có unique eventId (xem ghi chú ở {@link MqttGateway}).
 */
@Component
public class DeviceTrafficLog {

    public enum Direction { IN, OUT, SYSTEM }

    /** topic = null với bản tin hệ thống (kết nối / mất kết nối broker). */
    public record Entry(long id, Direction direction, String topic, String payload, Instant at) {
    }

    static final int CAPACITY = 1_000;

    private final Deque<Entry> entries = new ArrayDeque<>(CAPACITY);
    private long sequence;

    public void incoming(String topic, String payload) {
        add(Direction.IN, topic, payload);
    }

    public void outgoing(String topic, String payload) {
        add(Direction.OUT, topic, payload);
    }

    public void system(String message) {
        add(Direction.SYSTEM, null, message);
    }

    /**
     * Tối đa {@code limit} bản tin mới nhất của một cụm tủ (topic tu/&lt;loại&gt;/&lt;mã tủ&gt;) cộng các bản tin
     * hệ thống, theo thứ tự cũ → mới.
     */
    public synchronized List<Entry> recent(String lockerUnitId, int limit) {
        String suffix = "/" + lockerUnitId;
        List<Entry> matched = new ArrayList<>();
        for (Entry entry : entries) {
            if (entry.topic() == null || entry.topic().endsWith(suffix)) {
                matched.add(entry);
            }
        }
        int from = Math.max(0, matched.size() - limit);
        return List.copyOf(matched.subList(from, matched.size()));
    }

    private synchronized void add(Direction direction, String topic, String payload) {
        if (entries.size() >= CAPACITY) {
            entries.removeFirst();
        }
        entries.addLast(new Entry(++sequence, direction, topic, payload, Instant.now()));
    }
}
