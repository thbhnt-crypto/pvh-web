package vn.edu.thptphanvanhon.backend.modules.auth.service;

public interface EmailService {
    void sendVerificationEmail(String toEmail, String rawToken);
    void sendPasswordResetEmail(String toEmail, String rawToken);
}
