package vn.edu.thptphanvanhon.backend.core.security;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
@Component
public class ApiPrivacyFilter extends OncePerRequestFilter {
    @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain) throws ServletException,IOException {
        if(request.getRequestURI().startsWith("/api/")) { response.setHeader("Cache-Control","no-store"); response.setHeader("Referrer-Policy","no-referrer"); response.setHeader("X-Content-Type-Options","nosniff"); }
        chain.doFilter(request,response);
    }
}
