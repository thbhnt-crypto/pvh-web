package vn.edu.thptphanvanhon.backend.core.security;

import jakarta.servlet.http.HttpServletRequest;

import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Xác định địa chỉ IP thực của máy khách phía sau reverse proxy nội bộ (nginx / Vite dev proxy).
 *
 * Nguyên tắc chống giả mạo header:
 * - Chỉ tin tưởng {@code X-Forwarded-For} / {@code X-Real-IP} khi kết nối trực tiếp đến từ proxy nội bộ
 *   (loopback {@code 127.0.0.0/8}, {@code ::1} hoặc dải mạng riêng RFC1918/CGNAT/ULA).
 * - Khi {@code server.forward-headers-strategy=native} (Tomcat {@code RemoteIpValve}) đã giải mã sẵn
 *   {@code request.getRemoteAddr()} thành IP công khai bên ngoài, hàm trả thẳng {@code remoteAddr} và không đọc lại
 *   phần dư của {@code X-Forwarded-For} để tránh bị đánh lừa bởi header giả mạo ở đầu chuỗi.
 * - Khi đi qua proxy nội bộ (hoặc trong kiểm thử {@code MockMvc}), duyệt chuỗi {@code X-Forwarded-For} từ phải sang trái
 *   để lấy hop hợp lệ đầu tiên không thuộc proxy nội bộ (hoặc hop mạng LAN không phải loopback gần nhất).
 */
public final class ClientIpResolver {

    private static final Pattern IPV4_PATTERN = Pattern.compile(
            "^(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)){3}$");
    private static final Pattern IPV6_CHARS = Pattern.compile("^[0-9a-fA-F:]{2,45}$");

    private ClientIpResolver() {}

    public static String resolve(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String remoteAddr = normalizeCandidate(request.getRemoteAddr());
        if (remoteAddr.isEmpty()) {
            remoteAddr = "unknown";
        }
        if (!isInternalProxy(remoteAddr)) {
            return remoteAddr;
        }

        List<String> chain = extractForwardedChain(request);
        if (!chain.isEmpty()) {
            for (int i = chain.size() - 1; i >= 0; i--) {
                String hop = chain.get(i);
                if (!isInternalProxy(hop)) {
                    return hop;
                }
            }
            for (int i = chain.size() - 1; i >= 0; i--) {
                String hop = chain.get(i);
                if (!isLoopback(hop)) {
                    return hop;
                }
            }
            return chain.getFirst();
        }

        String xRealIp = normalizeCandidate(request.getHeader("X-Real-IP"));
        if (isValidIp(xRealIp)) {
            return xRealIp;
        }
        return remoteAddr;
    }

    private static List<String> extractForwardedChain(HttpServletRequest request) {
        List<String> valid = new ArrayList<>();
        Enumeration<String> headers = request.getHeaders("X-Forwarded-For");
        if (headers == null) {
            String single = request.getHeader("X-Forwarded-For");
            if (single != null && !single.isBlank()) {
                collectHeaderParts(single, valid);
            }
            return valid;
        }
        while (headers.hasMoreElements()) {
            String h = headers.nextElement();
            if (h != null && !h.isBlank()) {
                collectHeaderParts(h, valid);
            }
        }
        return valid;
    }

    private static void collectHeaderParts(String headerValue, List<String> out) {
        for (String part : headerValue.split(",")) {
            String candidate = normalizeCandidate(part);
            if (isValidIp(candidate)) {
                out.add(candidate);
            }
        }
    }

    static String normalizeCandidate(String raw) {
        if (raw == null) {
            return "";
        }
        String s = raw.trim();
        if (s.isEmpty() || s.length() > 64) {
            return "";
        }
        if (s.startsWith("[")) {
            int close = s.indexOf(']');
            if (close > 1) {
                s = s.substring(1, close);
            }
        } else {
            int firstColon = s.indexOf(':');
            int lastColon = s.lastIndexOf(':');
            if (firstColon > 0 && firstColon == lastColon && s.indexOf('.') > 0) {
                s = s.substring(0, firstColon);
            }
        }
        int zoneIdx = s.indexOf('%');
        if (zoneIdx > 0) {
            s = s.substring(0, zoneIdx);
        }
        if (s.toLowerCase(Locale.ROOT).startsWith("::ffff:") && s.indexOf('.') > 0) {
            s = s.substring(7);
        }
        return s.trim();
    }

    static boolean isValidIp(String ip) {
        if (ip == null || ip.isEmpty()) {
            return false;
        }
        if (IPV4_PATTERN.matcher(ip).matches()) {
            return true;
        }
        return ip.indexOf(':') >= 0 && IPV6_CHARS.matcher(ip).matches();
    }

    static boolean isLoopback(String ip) {
        if (ip == null || ip.isEmpty()) {
            return false;
        }
        if (ip.startsWith("127.")) {
            return true;
        }
        String lower = ip.toLowerCase(Locale.ROOT);
        return "::1".equals(lower) || "0:0:0:0:0:0:0:1".equals(lower);
    }

    static boolean isInternalProxy(String ip) {
        if (isLoopback(ip)) {
            return true;
        }
        if (IPV4_PATTERN.matcher(ip).matches()) {
            String[] parts = ip.split("\\.");
            int o1 = Integer.parseInt(parts[0]);
            int o2 = Integer.parseInt(parts[1]);
            if (o1 == 10) return true;
            if (o1 == 172 && o2 >= 16 && o2 <= 31) return true;
            if (o1 == 192 && o2 == 168) return true;
            if (o1 == 169 && o2 == 254) return true;
            return o1 == 100 && o2 >= 64 && o2 <= 127;
        }
        String lower = ip.toLowerCase(Locale.ROOT);
        return lower.startsWith("fc") || lower.startsWith("fd")
                || lower.startsWith("fe8") || lower.startsWith("fe9")
                || lower.startsWith("fea") || lower.startsWith("feb");
    }
}
