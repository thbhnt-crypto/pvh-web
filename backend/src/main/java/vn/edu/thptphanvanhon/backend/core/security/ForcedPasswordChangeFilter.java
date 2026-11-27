package vn.edu.thptphanvanhon.backend.core.security;

import tools.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.URI;
import java.time.Instant;
import java.util.Set;

@RequiredArgsConstructor
public class ForcedPasswordChangeFilter extends OncePerRequestFilter {

    private final ObjectMapper objectMapper;

    private static final Set<String> ALLOWED_PATHS = Set.of(
            "/api/v1/auth/change-password",
            "/api/v1/auth/logout",
            "/api/v1/auth/me",
            "/api/v1/auth/csrf",
            "/actuator/health",
            "/actuator/info"
    );

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        if (authentication != null && authentication.isAuthenticated() && authentication.getPrincipal() instanceof UserPrincipal principal) {
            if (principal.isMustChangePassword()) {
                String uri = request.getRequestURI();
                boolean isAllowed = ALLOWED_PATHS.stream().anyMatch(uri::startsWith);

                if (!isAllowed) {
                    response.setStatus(HttpStatus.FORBIDDEN.value());
                    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);

                    ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                            HttpStatus.FORBIDDEN,
                            "Tài khoản yêu cầu đổi mật khẩu trước khi tiếp tục thao tác."
                    );
                    problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/forced-password-change"));
                    problem.setTitle("FORCED_PASSWORD_CHANGE_REQUIRED");
                    problem.setProperty("timestamp", Instant.now());

                    objectMapper.writeValue(response.getOutputStream(), problem);
                    return;
                }
            }
        }

        filterChain.doFilter(request, response);
    }
}
