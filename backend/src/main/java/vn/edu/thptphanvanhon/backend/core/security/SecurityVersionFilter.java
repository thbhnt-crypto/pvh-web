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
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.IOException;
import java.net.URI;
import java.time.Instant;

@RequiredArgsConstructor
public class SecurityVersionFilter extends OncePerRequestFilter {

    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        if (authentication != null && authentication.isAuthenticated() && authentication.getPrincipal() instanceof UserPrincipal principal) {
            var userOpt = userRepository.findById(principal.getId());
            boolean isStale = userOpt.isEmpty()
                    || userOpt.get().getSecurityVersion() > principal.getSecurityVersion()
                    || !"ACTIVE".equalsIgnoreCase(userOpt.get().getStatus());

            if (isStale) {
                var session = request.getSession(false);
                if (session != null) {
                    session.invalidate();
                }
                SecurityContextHolder.clearContext();

                response.setStatus(HttpStatus.UNAUTHORIZED.value());
                response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);

                ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                        HttpStatus.UNAUTHORIZED,
                        "Phiên đăng nhập đã hết hiệu lực do quyền hạn hoặc trạng thái tài khoản thay đổi. Vui lòng đăng nhập lại."
                );
                problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/session-invalidated"));
                problem.setTitle("SESSION_INVALIDATED");
                problem.setProperty("timestamp", Instant.now());

                objectMapper.writeValue(response.getOutputStream(), problem);
                return;
            }
        }

        filterChain.doFilter(request, response);
    }
}
