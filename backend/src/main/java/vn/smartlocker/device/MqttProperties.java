package vn.smartlocker.device;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Khóa smartlocker.mqtt trong application.yml; giá trị thật lấy từ biến môi trường MQTT_*. */
@ConfigurationProperties(prefix = "smartlocker.mqtt")
public record MqttProperties(
    boolean enabled,
    String uri,
    String username,
    String password,
    String clientId) {
}
