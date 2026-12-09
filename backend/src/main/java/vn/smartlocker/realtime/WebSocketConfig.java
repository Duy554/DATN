package vn.smartlocker.realtime;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * STOMP qua WebSocket tại /ws. Kênh:
 * <ul>
 *   <li>/topic/devices/{maTu}: bản tin MQTT đã nhận từ ESP32 (trạng thái cửa, heartbeat, log)</li>
 *   <li>/topic/alerts: cảnh báo cho STAFF/ADMIN</li>
 * </ul>
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final TicketHandshakeInterceptor ticketInterceptor;
    private final String[] allowedOrigins;

    public WebSocketConfig(TicketHandshakeInterceptor ticketInterceptor,
                           @Value("${smartlocker.ws.allowed-origins}") String[] allowedOrigins) {
        this.ticketInterceptor = ticketInterceptor;
        this.allowedOrigins = allowedOrigins;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
            .setAllowedOriginPatterns(allowedOrigins)
            .addInterceptors(ticketInterceptor);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic");
        registry.setApplicationDestinationPrefixes("/app");
    }
}
