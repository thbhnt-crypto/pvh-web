package vn.edu.thptphanvanhon.backend.modules.portal;

import javax.net.ssl.SSLException;
import java.net.UnknownHostException;
import java.net.http.HttpTimeoutException;
import java.security.cert.CertPathBuilderException;
import java.security.cert.CertPathValidatorException;
import java.util.Locale;

final class NewsSyncFailure {
    private NewsSyncFailure() {
    }

    static boolean isPkix(Throwable error) {
        for (Throwable current = error; current != null; current = current.getCause()) {
            if (current instanceof CertPathBuilderException || current instanceof CertPathValidatorException) {
                return true;
            }
            if (current instanceof SSLException && current.getMessage() != null
                    && current.getMessage().toLowerCase(Locale.ROOT).contains("pkix")) {
                return true;
            }
        }
        return false;
    }

    static String label(Throwable error) {
        if (isPkix(error)) {
            return "TLS: không xác minh được chuỗi chứng chỉ (PKIX)";
        }
        for (Throwable current = error; current != null; current = current.getCause()) {
            if (current instanceof NewsSourceHttpClient.SourceStatusException status) {
                return "HTTP " + status.status();
            }
            if (current instanceof HttpTimeoutException) {
                return "Timeout khi tải nguồn";
            }
            if (current instanceof SSLException) {
                return "TLS: bắt tay thất bại";
            }
            if (current instanceof UnknownHostException || current instanceof java.nio.channels.UnresolvedAddressException) {
                return "DNS: không phân giải được máy chủ";
            }
        }
        return "Không lấy được dữ liệu nguồn";
    }
}
