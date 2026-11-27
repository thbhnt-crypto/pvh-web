package vn.edu.thptphanvanhon.backend.modules.auth.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MailQueue;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
@Service @RequiredArgsConstructor
public class SmtpEmailService implements EmailService {
 private final MailQueue queue;
 @Value("${app.public-base-url:http://127.0.0.1:5173}") private String publicBaseUrl;
 private String link(String path,String token) { return publicBaseUrl.replaceAll("/+$","")+path+"?token="+URLEncoder.encode(token,StandardCharsets.UTF_8); }
 @Override public void sendVerificationEmail(String email,String token) { queue.enqueue(email,"Kích hoạt tài khoản - THPT Phan Văn Hớn","Mở liên kết và bấm Xác thực để kích hoạt tài khoản (24 giờ):\n"+link("/xac-thuc-email",token)+"\n\nMã kích hoạt nếu cần nhập tay:\n"+token,Duration.ofHours(24)); }
 @Override public void sendPasswordResetEmail(String email,String token) { queue.enqueue(email,"Đặt lại mật khẩu - THPT Phan Văn Hớn","Mở liên kết để đặt lại mật khẩu (15 phút, dùng một lần):\n"+link("/dat-lai-mat-khau",token)+"\n\nMã đặt lại mật khẩu nếu cần nhập tay:\n"+token,Duration.ofMinutes(15)); }
}
