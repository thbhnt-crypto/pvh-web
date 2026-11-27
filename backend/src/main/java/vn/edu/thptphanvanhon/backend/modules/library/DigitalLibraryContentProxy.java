package vn.edu.thptphanvanhon.backend.modules.library;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class DigitalLibraryContentProxy {

    private static final Pattern RANGE_PATTERN = Pattern.compile("^bytes=(\\d*)-(\\d*)$");

    private final HttpClient client = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    private final ObjectMapper json;

    @Value("${app.library.content-service-url:http://127.0.0.1:5180}")
    private String contentServiceUrl;

    public DigitalLibraryContentProxy(ObjectMapper json) {
        this.json = json;
    }

    public String contentBaseUrl() {
        return contentServiceUrl.endsWith("/")
                ? contentServiceUrl.substring(0, contentServiceUrl.length() - 1)
                : contentServiceUrl;
    }

    public ResponseEntity<byte[]> proxyBinary(String upstreamPath, String method, String rangeHeader, Duration timeout) {
        try {
            HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(contentBaseUrl() + upstreamPath))
                    .timeout(timeout);
            if (rangeHeader != null && !rangeHeader.isBlank()) {
                req.header("Range", rangeHeader);
            }
            if ("HEAD".equalsIgnoreCase(method)) {
                req.method("HEAD", HttpRequest.BodyPublishers.noBody());
            } else {
                req.GET();
            }
            HttpResponse<byte[]> upstream = client.send(req.build(), HttpResponse.BodyHandlers.ofByteArray());
            int status = upstream.statusCode();
            ResponseEntity.BodyBuilder builder = ResponseEntity.status(status)
                    .header("X-Content-Type-Options", "nosniff");
            for (String h : List.of("Content-Type", "Content-Range", "Accept-Ranges", "Cache-Control", "Content-Disposition")) {
                upstream.headers().firstValue(h).ifPresent(val -> builder.header(h, val));
            }
            byte[] body = "HEAD".equalsIgnoreCase(method) ? null : upstream.body();
            if ("HEAD".equalsIgnoreCase(method)) {
                upstream.headers().firstValue("Content-Length").ifPresent(val -> builder.header("Content-Length", val));
            }
            return builder.body(body);
        } catch (DigitalLibraryException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new DigitalLibraryException(503, "Dịch vụ nội dung thư viện đang gián đoạn. Vui lòng thử lại.");
        }
    }

    public ResponseEntity<byte[]> proxyEpubWithRange(int postId, String method, String rangeHeader) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(contentBaseUrl() + "/api/library/books/" + postId + "/epub"))
                    .timeout(Duration.ofSeconds(90))
                    .GET()
                    .build();
            HttpResponse<byte[]> upstream = client.send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (upstream.statusCode() != 200) {
                String contentType = upstream.headers().firstValue("Content-Type").orElse("application/json; charset=utf-8");
                return ResponseEntity.status(upstream.statusCode())
                        .header(HttpHeaders.CONTENT_TYPE, contentType)
                        .header("X-Content-Type-Options", "nosniff")
                        .body("HEAD".equalsIgnoreCase(method) ? null : upstream.body());
            }
            byte[] full = upstream.body();
            return sliceBytes(full, "application/epub+zip", "gdl-" + postId + ".epub", method, rangeHeader);
        } catch (DigitalLibraryException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new DigitalLibraryException(503, "Chưa xuất được tệp EPUB từ dịch vụ nội dung.");
        }
    }

    public ResponseEntity<byte[]> sliceBytes(byte[] data, String contentType, String filename, String method, String rangeHeader) {
        int total = data.length;
        int start = 0;
        int end = Math.max(0, total - 1);
        int status = 200;

        if (rangeHeader != null && !rangeHeader.isBlank()) {
            Matcher m = RANGE_PATTERN.matcher(rangeHeader.trim());
            if (!m.matches() || (m.group(1).isEmpty() && m.group(2).isEmpty()) || total == 0) {
                return ResponseEntity.status(416)
                        .header(HttpHeaders.CONTENT_RANGE, "bytes */" + total)
                        .header(HttpHeaders.CONTENT_LENGTH, "0")
                        .build();
            }
            if (!m.group(1).isEmpty()) {
                start = Integer.parseInt(m.group(1));
                end = m.group(2).isEmpty() ? total - 1 : Math.min(total - 1, Integer.parseInt(m.group(2)));
            } else {
                int suffix = Integer.parseInt(m.group(2));
                start = Math.max(0, total - suffix);
                end = total - 1;
            }
            if (start >= total || start > end) {
                return ResponseEntity.status(416)
                        .header(HttpHeaders.CONTENT_RANGE, "bytes */" + total)
                        .header(HttpHeaders.CONTENT_LENGTH, "0")
                        .build();
            }
            status = 206;
        }

        byte[] slice = (total == 0) ? new byte[0] : (status == 206 ? Arrays.copyOfRange(data, start, end + 1) : data);
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(status)
                .header(HttpHeaders.CONTENT_TYPE, contentType)
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_LENGTH, Integer.toString(slice.length))
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=300");
        if (filename != null) {
            builder.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"");
        }
        if (status == 206) {
            builder.header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + total);
        }
        return builder.body("HEAD".equalsIgnoreCase(method) ? null : slice);
    }

    public ResponseEntity<StreamingResponseBody> streamResourcePdf(
            String slug, String method, String rangeHeader, boolean download, HttpServletResponse servletResponse) {
        try {
            String path = "/api/resources/" + slug + "/pdf" + (download ? "?download=1" : "");
            HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(contentBaseUrl() + path))
                    .timeout(Duration.ofSeconds(60));
            if (rangeHeader != null && !rangeHeader.isBlank()) {
                req.header("Range", rangeHeader);
            }
            if ("HEAD".equalsIgnoreCase(method)) {
                req.method("HEAD", HttpRequest.BodyPublishers.noBody());
            } else {
                req.GET();
            }
            HttpResponse<InputStream> upstream = client.send(req.build(), HttpResponse.BodyHandlers.ofInputStream());
            int status = upstream.statusCode();
            ResponseEntity.BodyBuilder builder = ResponseEntity.status(status)
                    .header("X-Content-Type-Options", "nosniff")
                    .header(HttpHeaders.CACHE_CONTROL, "no-store");
            for (String h : List.of("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Content-Disposition")) {
                upstream.headers().firstValue(h).ifPresent(val -> builder.header(h, val));
            }
            if (download && upstream.headers().firstValue("Content-Disposition").isEmpty()) {
                builder.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + slug + ".pdf\"");
            }
            if ("HEAD".equalsIgnoreCase(method)) {
                upstream.body().close();
                return builder.body(null);
            }
            StreamingResponseBody stream = out -> {
                try (InputStream in = upstream.body()) {
                    in.transferTo(out);
                }
            };
            return builder.body(stream);
        } catch (Exception ex) {
            throw new DigitalLibraryException(503, "Nguồn tài liệu PDF đang gián đoạn. Hãy thử lại.");
        }
    }

    public JsonNode fetchTextbookReaderJson(String bookId) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(contentBaseUrl() + "/api/textbooks/books/" + bookId + "/content"))
                    .timeout(Duration.ofSeconds(30))
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> res = client.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() == 200) {
                return json.readTree(res.body());
            }
            if (res.statusCode() == 404) {
                throw new DigitalLibraryException(404, "Không tìm thấy sách giáo khoa trong danh mục.");
            }
            throw new DigitalLibraryException(503, "Chưa mở được nội dung tại nguồn NXB. Bạn có thể mở trang nguồn hoặc thử lại.");
        } catch (DigitalLibraryException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new DigitalLibraryException(503, "Chưa mở được nội dung tại nguồn NXB. Bạn có thể mở trang nguồn hoặc thử lại.");
        }
    }

    public List<Integer> fetchRemoteGdlSearchIds(String phrase) {
        HttpClient https = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(Duration.ofSeconds(4))
                .build();
        List<Integer> ids = new java.util.ArrayList<>();
        java.util.Set<Integer> seen = new java.util.HashSet<>();
        int offset = 0;
        while (offset < 220) {
            String q = java.net.URLEncoder.encode(phrase, StandardCharsets.UTF_8);
            URI uri = URI.create("https://content.digitallibrary.io/wp-json/content-api/v1/contentsearch?language=vi&query=" + q + "&_skip=" + offset);
            HttpRequest req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(10))
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            try {
                HttpResponse<String> resp = https.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                if (resp.statusCode() != 200) {
                    throw new IllegalStateException("Upstream search status " + resp.statusCode());
                }
                JsonNode root = json.readTree(resp.body());
                JsonNode rows = root.path("books");
                if (!rows.isArray()) {
                    throw new IllegalStateException("Invalid search payload");
                }
                for (JsonNode item : rows) {
                    if (item.has("postId") && item.get("postId").isInt()) {
                        int pid = item.get("postId").asInt();
                        if (seen.add(pid)) {
                            ids.add(pid);
                        }
                    }
                }
                if (rows.isEmpty() || rows.size() < 20) {
                    break;
                }
                offset += 20;
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }
        return ids;
    }
}
