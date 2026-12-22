package vn.edu.thptphanvanhon.backend.modules.admission;

import tools.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import vn.edu.thptphanvanhon.backend.core.error.AppException;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.Applicant;

@Component
final class AdmissionApiSource implements AdmissionSource {
    private static final int RESPONSE_LIMIT = 5 * 1024 * 1024;
    private final ObjectMapper json;
    private final String configuredUrl;
    private final String key;
    private final boolean mockEnabled;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private HttpServer server;

    AdmissionApiSource(ObjectMapper json, @Value("${ADMISSION_SOURCE_URL:}") String url,
                       @Value("${ADMISSION_SOURCE_KEY:}") String key,
                       @Value("${ADMISSION_MOCK_ENABLED:false}") boolean mockEnabled) {
        this.json = json;
        this.configuredUrl = url.strip();
        this.key = key;
        this.mockEnabled = mockEnabled;
    }

    @PostConstruct
    void startMock() throws IOException {
        if (!mockEnabled) return;
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/admissions", exchange -> {
            try (exchange) {
                var uri = exchange.getRequestURI();
                if (!"GET".equals(exchange.getRequestMethod()) || !"/admissions".equals(uri.getPath())
                        || !"intakeYear=2027".equals(uri.getRawQuery())) {
                    exchange.sendResponseHeaders(404, -1);
                    return;
                }
                byte[] body = json.writeValueAsBytes(new SourceResponse(sample()));
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.getResponseHeaders().set("Cache-Control", "no-store");
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
            }
        });
        server.start();
    }

    @PreDestroy
    void stopMock() {
        if (server != null) server.stop(0);
    }

    boolean isMock() { return server != null; }

    @Override
    public List<AdmissionSource.Row> read(int intakeYear) {
        if (server == null && configuredUrl.isBlank()) {
            throw new AppException(HttpStatus.CONFLICT, "ADMISSION_SOURCE_DISABLED", "Chưa cấu hình nguồn dữ liệu tuyển sinh.");
        }
        try {
            URI endpoint = server == null ? URI.create(configuredUrl)
                    : URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/admissions");
            if (endpoint.getHost() == null || endpoint.getUserInfo() != null || endpoint.getFragment() != null
                    || endpoint.getQuery() != null || (server == null && !"https".equals(endpoint.getScheme()))) {
                throw upstreamUnavailable();
            }
            var request = HttpRequest.newBuilder(URI.create(endpoint.toASCIIString() + "?intakeYear=" + intakeYear))
                    .timeout(Duration.ofSeconds(12)).header("Accept", "application/json");
            if (server == null && !key.isBlank()) request.header("Authorization", "Bearer " + key);
            var response = client.send(request.GET().build(), HttpResponse.BodyHandlers.ofInputStream());
            List<Applicant> apps;
            try (var body = response.body()) {
                if (response.statusCode() != 200) throw upstreamUnavailable();
                byte[] bytes = body.readNBytes(RESPONSE_LIMIT + 1);
                if (bytes.length > RESPONSE_LIMIT) throw upstreamUnavailable();
                apps = json.readValue(bytes, SourceResponse.class).applications();
            }
            if (apps == null || apps.size() > AdmissionWorkbook.LIMIT) throw upstreamUnavailable();
            var rows = new ArrayList<AdmissionSource.Row>();
            for (int i = 0; i < apps.size(); i++) {
                rows.add(new AdmissionSource.Row(i + 1, apps.get(i), List.of()));
            }
            return rows;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw upstreamUnavailable();
        } catch (IOException | IllegalArgumentException | tools.jackson.core.JacksonException ex) {
            throw upstreamUnavailable();
        }
    }

    record SourceResponse(List<Applicant> applications) {}

    static List<Applicant> sample() {
        List<String> lastNames = List.of("Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Võ", "Đặng", "Bùi");
        List<String> firstNames = List.of("An", "Linh", "Huy", "Hà", "Bảo", "Nhi", "Khang", "Mai");
        List<String> schools = List.of(
                "THCS Phan Công Hớn", "THCS Nguyễn Ảnh Thủ", "THCS Xuân Thới Thượng", "THCS Bà Điểm",
                "THCS Đông Thạnh", "THCS Trung Mỹ Tây 1", "THCS Lý Chính Thắng 1", "THCS Tân Xuân");
        var sample = new ArrayList<Applicant>();
        for (int i = 1; i <= 180; i++) {
            BigDecimal math = BigDecimal.valueOf(60L + i % 39, 1);
            BigDecimal lit = BigDecimal.valueOf(59L + (i * 3) % 39, 1);
            BigDecimal lang = BigDecimal.valueOf(60L + (i * 7) % 39, 1);
            String fullName = lastNames.get((i - 1) % lastNames.size()) + " Minh " + firstNames.get((i - 1) % firstNames.size()) + " " + i;
            sample.add(new Applicant("TS27-" + String.format("%04d", i), "27" + String.format("%04d", i),
                    fullName,
                    LocalDate.of(2012, 1 + i % 12, 1 + i % 28), i % 2 == 0 ? "FEMALE" : "MALE",
                    "Kinh", schools.get(i % schools.size()), math, lit, lang, math.add(lit).add(lang),
                    1 + i % 3, null, "ph-m10-2027-" + i + "@thptphanvanhon.edu.vn", null));
        }
        return List.copyOf(sample);
    }

    private static AppException upstreamUnavailable() {
        return new AppException(HttpStatus.BAD_GATEWAY, "ADMISSION_SOURCE_UNAVAILABLE",
                "Không tải được danh sách từ nguồn tuyển sinh đã cấu hình.");
    }
}
