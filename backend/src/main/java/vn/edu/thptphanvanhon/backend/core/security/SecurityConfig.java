package vn.edu.thptphanvanhon.backend.core.security;

import tools.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.session.config.SessionRepositoryCustomizer;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.session.jdbc.config.annotation.web.http.EnableJdbcHttpSession;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.session.web.http.DefaultCookieSerializer;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import javax.sql.DataSource;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@EnableJdbcHttpSession
@RequiredArgsConstructor
public class SecurityConfig {

    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    @Bean
    public SessionRepositoryCustomizer<JdbcIndexedSessionRepository> sessionRepositoryCustomizer(
            @Value("${spring.session.timeout:30m}") Duration timeout) {
        return repository -> repository.setDefaultMaxInactiveInterval(timeout);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        // Enforces bcrypt cost factor 12 per project specification
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    public CookieSerializer cookieSerializer(@Value("${app.security.cookie-secure:true}") boolean cookieSecure) {
        DefaultCookieSerializer serializer = new DefaultCookieSerializer();
        serializer.setCookieName("SESSIONID");
        serializer.setUseHttpOnlyCookie(true);
        serializer.setSameSite("Lax");
        serializer.setUseSecureCookie(cookieSecure);
        return serializer;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        CookieCsrfTokenRepository tokenRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        tokenRepository.setCookiePath("/");

        http
            .csrf(csrf -> csrf
                .csrfTokenRepository(tokenRepository)
                .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler())
                // Hộp hỏi đáp của trang chính HTML (không dùng cookie phiên): bảo vệ bằng mã chống spam
                // một lần + giới hạn tần suất (CODEX-M1), không dùng CSRF token.
                // Quy ước: /api/v1/portal/** CHỈ chứa API đọc công khai + POST /questions; các method khác phải
                // tới MVC để trả 405 giống bản Node, nên miễn CSRF cho cả nhánh này (không có handler ghi nào khác).
                .ignoringRequestMatchers(
                    "/api/v1/portal/**",
                    "/api/v1/library/chat",
                    "/api/v1/public/site-stats/hit",
                    "/api/v1/public/site-stats/leave"
                )
            )
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
            .authorizeHttpRequests(auth -> auth
                // Actuator endpoints
                .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                // Public auth endpoints
                .requestMatchers(org.springframework.http.HttpMethod.GET,"/api/v1/public/**").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST,
                    "/api/v1/public/admission/lookup", "/api/v1/public/admission/confirm",
                    "/api/v1/public/admission/choices").permitAll()
                // API công khai của trang chính (thay backend Node của phan-van-hon-local), giai đoạn 0b.
                // Mọi method đều tới MVC: GET/HEAD đọc, POST /questions ghi, method khác → 405 như bản Node.
                .requestMatchers("/api/v1/portal/**").permitAll()
                // API đọc công khai của thư viện số & tra cứu đầu sách giấy (AGY-BE-M4, giai đoạn 6).
                .requestMatchers(
                    org.springframework.http.HttpMethod.GET,
                    "/api/v1/library/catalog",
                    "/api/v1/library/library/catalog",
                    "/api/v1/library/search",
                    "/api/v1/library/library/search",
                    "/api/v1/library/books/**",
                    "/api/v1/library/library/books/**",
                    "/api/v1/library/library/session",
                    "/api/v1/library/library/loans",
                    "/api/v1/library/textbooks/**",
                    "/api/v1/library/resources/**",
                    "/api/v1/library/news",
                    "/api/v1/library/news/**",
                    "/api/v1/library/status",
                    "/api/v1/library/history",
                    "/api/v1/library/settings",
                    "/api/v1/library/physical/titles",
                    "/api/v1/library/physical/titles/*"
                ).permitAll()
                .requestMatchers(
                    org.springframework.http.HttpMethod.HEAD,
                    "/api/v1/library/catalog",
                    "/api/v1/library/library/catalog",
                    "/api/v1/library/search",
                    "/api/v1/library/library/search",
                    "/api/v1/library/books/**",
                    "/api/v1/library/library/books/**",
                    "/api/v1/library/textbooks/**",
                    "/api/v1/library/resources/**",
                    "/api/v1/library/news",
                    "/api/v1/library/news/**",
                    "/api/v1/library/status",
                    "/api/v1/library/history"
                ).permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/library/chat").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST,"/api/v1/public/admin-requests","/api/v1/public/admin-request-files","/api/v1/public/site-stats/hit","/api/v1/public/site-stats/leave","/api/v1/public/ai/ask","/api/v1/public/ai/search","/api/v1/public/ai/route").permitAll()
                .requestMatchers(
                    "/api/v1/auth/csrf",
                    "/api/v1/auth/login",
                    "/api/v1/auth/register",
                    "/api/v1/auth/verify-email",
                    "/api/v1/auth/reset-password-request",
                    "/api/v1/auth/reset-password",
                    "/api/v1/auth/activation-info",
                    "/api/v1/auth/activate",
                    "/api/v1/auth/parent-register/request-otp",
                    "/api/v1/auth/parent-register/verify"
                ).permitAll()
                // All other business endpoints strictly require authentication
                .anyRequest().authenticated()
            )
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(HttpStatus.UNAUTHORIZED.value());
                    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);

                    ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                            HttpStatus.UNAUTHORIZED,
                            "Yêu cầu xác thực tài khoản để truy cập tài nguyên"
                    );
                    problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/unauthorized"));
                    problem.setTitle("UNAUTHORIZED");
                    problem.setProperty("timestamp", Instant.now());

                    objectMapper.writeValue(response.getOutputStream(), problem);
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(HttpStatus.FORBIDDEN.value());
                    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);

                    ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                            HttpStatus.FORBIDDEN,
                            "Bạn không có quyền truy cập tài nguyên này hoặc mã chống CSRF không hợp lệ"
                    );
                    problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/forbidden"));
                    problem.setTitle("FORBIDDEN");
                    problem.setProperty("timestamp", Instant.now());

                    objectMapper.writeValue(response.getOutputStream(), problem);
                })
            )
            .addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
            .addFilterAfter(new SecurityVersionFilter(userRepository, objectMapper), SecurityContextHolderFilter.class)
            .addFilterAfter(new ForcedPasswordChangeFilter(objectMapper), SecurityVersionFilter.class)
            .httpBasic(AbstractHttpConfigurer::disable)
            .formLogin(AbstractHttpConfigurer::disable);

        return http.build();
    }
}
