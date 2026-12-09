package vn.smartlocker.device;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;

import org.junit.jupiter.api.Test;

/** Bộ đệm bản tin của tab Truyền thông. */
class DeviceTrafficLogTest {

    private final DeviceTrafficLog log = new DeviceTrafficLog();

    @Test
    void filtersByLockerUnitAndKeepsSystemMessages() {
        log.system("Đã kết nối");
        log.incoming("tu/kiem_tra/TU-01", "{\"status\":\"online\"}");
        log.incoming("tu/kiem_tra/TU-02", "{\"status\":\"online\"}");
        log.outgoing("tu/dieu_khien/TU-01", "{\"action\":\"PING\"}");

        List<DeviceTrafficLog.Entry> tu01 = log.recent("TU-01", 50);

        assertEquals(3, tu01.size());
        assertNull(tu01.get(0).topic());
        assertEquals(DeviceTrafficLog.Direction.IN, tu01.get(1).direction());
        assertEquals("tu/dieu_khien/TU-01", tu01.get(2).topic());
    }

    @Test
    void doesNotMatchUnitWithSamePrefix() {
        log.incoming("tu/kiem_tra/TU-011", "{}");
        assertEquals(0, log.recent("TU-01", 50).size());
    }

    @Test
    void returnsNewestEntriesUpToLimitInChronologicalOrder() {
        for (int i = 1; i <= 5; i++) {
            log.incoming("tu/log/TU-01", "m" + i);
        }
        List<DeviceTrafficLog.Entry> last = log.recent("TU-01", 2);
        assertEquals(List.of("m4", "m5"), last.stream().map(DeviceTrafficLog.Entry::payload).toList());
    }

    @Test
    void dropsOldestWhenFull() {
        for (int i = 0; i < DeviceTrafficLog.CAPACITY + 10; i++) {
            log.incoming("tu/log/TU-01", "m" + i);
        }
        List<DeviceTrafficLog.Entry> all = log.recent("TU-01", Integer.MAX_VALUE);
        assertEquals(DeviceTrafficLog.CAPACITY, all.size());
        assertEquals("m10", all.get(0).payload());
    }
}
