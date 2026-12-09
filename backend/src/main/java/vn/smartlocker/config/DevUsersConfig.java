package vn.smartlocker.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.util.Assert;

/**
 * Ba tài khoản demo cho profile dev: admin, staff, user (cùng tên với bản GitHub Pages).
 * Mật khẩu lấy từ biến môi trường DEV_USER_PASSWORD, không viết cứng trong code.
 * Thay bằng UserDetailsService đọc bảng Users khi gộp code auth của nhóm.
 */
@Configuration
@Profile("dev")
class DevUsersConfig {

    @Bean
    UserDetailsService devUsers(PasswordEncoder encoder,
                                @Value("${smartlocker.dev.password:}") String password) {
        Assert.hasText(password, "Đặt biến môi trường DEV_USER_PASSWORD trước khi chạy profile dev");
        String hash = encoder.encode(password);
        return new InMemoryUserDetailsManager(
            User.withUsername("user").password(hash).roles("USER").build(),
            User.withUsername("staff").password(hash).roles("STAFF").build(),
            User.withUsername("admin").password(hash).roles("ADMIN").build());
    }
}
