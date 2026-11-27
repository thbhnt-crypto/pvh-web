package vn.edu.thptphanvanhon.backend.modules.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.auth.dto.*;
import vn.edu.thptphanvanhon.backend.modules.auth.service.AuthService;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @GetMapping("/csrf")
    public ResponseEntity<ApiResponse<CsrfResponse>> getCsrfToken(HttpServletRequest request) {
        CsrfToken csrfToken = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
        String token = csrfToken != null ? csrfToken.getToken() : "";
        String headerName = csrfToken != null ? csrfToken.getHeaderName() : "X-XSRF-TOKEN";
        return ResponseEntity.ok(ApiResponse.ok(new CsrfResponse(token, headerName)));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthPrincipalDto>> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        AuthPrincipalDto principal = authService.login(request, httpRequest, httpResponse);
        return ResponseEntity.ok(ApiResponse.ok(principal));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<AuthPrincipalDto>> getMe(Authentication authentication) {
        AuthPrincipalDto principal = authService.getMe(authentication);
        return ResponseEntity.ok(ApiResponse.ok(principal));
    }

    @PutMapping("/me")
    public ApiResponse<Void> updateProfile(@Valid @RequestBody ProfileUpdateRequest request, Authentication authentication) {
        authService.updateProfile(request, extractPrincipal(authentication));
        return ApiResponse.ok(null);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication) {
        authService.logout(request, response, authentication);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        UserPrincipal principal = extractPrincipal(authentication);
        authService.changePassword(request, principal, httpRequest, httpResponse);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reset-password-request")
    public ResponseEntity<Void> resetPasswordRequest(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPasswordRequest(request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordConfirmRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<Void>> registerGuardian(@Valid @RequestBody RegisterRequest request) {
        authService.registerGuardian(request);
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(ApiResponse.ok(null, "Đăng ký thành công. Vui lòng kiểm tra email để kích hoạt tài khoản."));
    }

    @PostMapping("/verify-email")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        authService.verifyEmail(request);
        return ResponseEntity.noContent().build();
    }

    private UserPrincipal extractPrincipal(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal;
        }
        throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Chưa đăng nhập");
    }
}
