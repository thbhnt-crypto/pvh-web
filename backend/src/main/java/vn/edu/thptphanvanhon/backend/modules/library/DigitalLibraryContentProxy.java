package vn.edu.thptphanvanhon.backend.modules.library;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import javax.net.ssl.CertPathTrustManagerParameters;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.cert.CertStore;
import java.security.cert.CertificateFactory;
import java.security.cert.CollectionCertStoreParameters;
import java.security.cert.PKIXBuilderParameters;
import java.security.cert.TrustAnchor;
import java.security.cert.X509CertSelector;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Gọi trực tiếp nguồn sách bên thứ 3 (GDL, taphuan.nxbgd.vn/cdn3.olm.vn, OpenStax, nguồn tin giáo dục)
 * và chuyển luồng về trình duyệt — tuyệt đối không ghi file nội dung xuống đĩa hay DB (Quyết định số 8 KH1).
 */
@Component
public class DigitalLibraryContentProxy {

    public enum UpstreamKind {
        GDL_EPUB,
        GDL_MEDIA,
        GDL_API,
        TEXTBOOK_HTML,
        TEXTBOOK_IMAGE,
        OPENSTAX_COVER,
        OPENSTAX_PDF,
        NEWS_IMAGE
    }

    public record GdlBookEpubSpec(
            int postId,
            int h5pId,
            String title,
            String sourceUrl,
            String epubUrl,
            String licenseName,
            String licenseUrl,
            String licenseSlug,
            List<Map<String, Object>> credits,
            List<Map<String, Object>> pages
    ) {}

    public record TextbookReaderPayload(List<String> pages, String readerSourceUrl) {}

    private record AssetData(String url, byte[] data, String mediaType) {}

    private static final Set<String> GDL_HOSTS = Set.of(
            "content.digitallibrary.io", "digitallibrary.io", "www.digitallibrary.io"
    );
    private static final Set<String> TEXTBOOK_HOSTS = Set.of(
            "taphuan.nxbgd.vn", "cdn3.olm.vn"
    );
    private static final Set<String> OPENSTAX_HOSTS = Set.of(
            "assets.openstax.org"
    );
    private static final Set<String> NEWS_EXACT_HOSTS = Set.of(
            "vqa.moet.gov.vn",
            "thptphanvanhon.hcm.edu.vn",
            "thpttruongchinh.hcm.edu.vn",
            "filethpt.hcm.shieldix.app",
            "filethpt.hcm.edu.vn"
    );

    private static final String BROWSER_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

    private static final int MAX_MEDIA_BYTES = 8_000_000;
    private static final int MAX_COVER_BYTES = 2_000_000;
    private static final int MAX_HTML_BYTES = 2_000_000;
    private static final int MAX_EPUB_BYTES = 100_000_000;
    private static final long MAX_EPUB_EXPANDED_BYTES = 240_000_000L;

    private static final Pattern RANGE_PATTERN = Pattern.compile("^bytes=(\\d*)-(\\d*)$");
    private static final Pattern PDF_RANGE_PATTERN = Pattern.compile("^bytes=(?:\\d+-\\d*|-\\d+)$");
    private static final Pattern GDL_EPUB_PATH = Pattern.compile("^/(?:wp-json/epub-generator/v1/book/\\d+|wp-content/uploads/[^?]+)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern GDL_MEDIA_PATH = Pattern.compile("^/wp-content/uploads/.+\\.(?:jpe?g|png|webp|gif|avif|mp3|m4a|ogg|wav)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern TEXTBOOK_HTML_PATH = Pattern.compile("^/tap-huan(?:/[A-Za-z0-9._-]+)*$");
    private static final Pattern TEXTBOOK_IMG_PATH = Pattern.compile("^/(?:storage/)?(?:upload|uploads)/[A-Za-z0-9_./-]+\\.(?:png|jpe?g|webp)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern OPENSTAX_PDF_PATH = Pattern.compile("^/oscms-prodcms/media/documents/[^/]+\\.pdf$", Pattern.CASE_INSENSITIVE);
    private static final Pattern NEWS_IMG_PATH = Pattern.compile("^/.+\\.(?:png|jpe?g|webp|gif)$", Pattern.CASE_INSENSITIVE);

    private static final Pattern DOC_SACH_ANCHOR = Pattern.compile(
            "<a\\b[^>]*href=[\"']([^\"']*/tap-huan/doc-sach/[^\"']+)[\"'][^>]*>(.*?)</a>",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL
    );
    private static final Pattern STUDENT_BOOK_LABEL = Pattern.compile(
            "^(?:SGK\\b|Sách\\s+(?:giáo\\s+khoa|học\\s+sinh)\\b).*",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.DOTALL
    );
    private static final Pattern DOWNLOAD_PAGES_REGEX = Pattern.compile(
            "download_book_pages_urls\\s*:\\s*(\\[.*?])\\s*,",
            Pattern.DOTALL
    );
    private static final Pattern CONTAINER_ROOTFILE = Pattern.compile(
            "full-path\\s*=\\s*[\"']([^\"']+)[\"']"
    );
    private static final DateTimeFormatter ISO_UTC = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss'Z'").withZone(ZoneOffset.UTC);

    private static final String SECTIGO_DV_R36_PEM = "/portal/tls/sectigo-dv-r36.pem";

    private final HttpClient client = buildVerifiedHttpClient();

    private final ObjectMapper json;

    /**
     * Chỉ dùng cho máy chủ giả trong unit/integration test cục bộ (mặc định rỗng ở production).
     * Ví dụ: {@code http://127.0.0.1:54321}. Mọi host khác ngoài danh sách cố định vẫn bị chặn SSRF.
     */
    @Value("${app.library.test-mock-origin:}")
    private String testMockOrigin;

    @Value("${app.library.textbook-source-origin:https://taphuan.nxbgd.vn}")
    private String textbookSourceOrigin;

    public DigitalLibraryContentProxy(ObjectMapper json) {
        this.json = json;
    }

    private static HttpClient buildVerifiedHttpClient() {
        HttpClient.Builder builder = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(Duration.ofSeconds(6));
        try (InputStream in = DigitalLibraryContentProxy.class.getResourceAsStream(SECTIGO_DV_R36_PEM)) {
            if (in != null) {
                X509Certificate intermediate = (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(in);
                TrustManagerFactory defaults = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
                defaults.init((KeyStore) null);
                Set<TrustAnchor> anchors = Arrays.stream(defaults.getTrustManagers())
                        .filter(X509TrustManager.class::isInstance)
                        .map(X509TrustManager.class::cast)
                        .flatMap(tm -> Arrays.stream(tm.getAcceptedIssuers()))
                        .map(cert -> new TrustAnchor(cert, null))
                        .collect(java.util.stream.Collectors.toUnmodifiableSet());
                PKIXBuilderParameters pkix = new PKIXBuilderParameters(anchors, new X509CertSelector());
                pkix.setRevocationEnabled(Boolean.getBoolean("com.sun.net.ssl.checkRevocation"));
                pkix.addCertStore(CertStore.getInstance("Collection", new CollectionCertStoreParameters(List.of(intermediate))));
                TrustManagerFactory supplemented = TrustManagerFactory.getInstance("PKIX");
                supplemented.init(new CertPathTrustManagerParameters(pkix));
                SSLContext sslContext = SSLContext.getInstance("TLS");
                sslContext.init(null, supplemented.getTrustManagers(), null);
                SSLParameters sslParams = new SSLParameters();
                sslParams.setEndpointIdentificationAlgorithm("HTTPS");
                builder.sslContext(sslContext).sslParameters(sslParams);
            }
        } catch (Exception ignored) {
        }
        return builder.build();
    }

    public static Set<String> allowedProductionHosts() {
        Set<String> all = new LinkedHashSet<>();
        all.addAll(GDL_HOSTS);
        all.addAll(TEXTBOOK_HOSTS);
        all.addAll(OPENSTAX_HOSTS);
        all.addAll(NEWS_EXACT_HOSTS);
        all.add("*.hcm.edu.vn");
        return Set.copyOf(all);
    }

    public URI validateExternalUrl(String rawUrl, UpstreamKind kind) {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw new DigitalLibraryException(400, "Địa chỉ nguồn tài liệu trống hoặc không hợp lệ.");
        }
        URI uri;
        try {
            uri = URI.create(rawUrl.trim());
        } catch (Exception ex) {
            throw new DigitalLibraryException(400, "Địa chỉ nguồn tài liệu không hợp lệ.");
        }
        if (uri.getUserInfo() != null || uri.getRawFragment() != null) {
            throw new DigitalLibraryException(400, "Địa chỉ nguồn tài liệu không được phép chứa thông tin định danh.");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        int port = uri.getPort();
        String path = uri.getRawPath() == null ? "" : uri.getRawPath();

        if (isPermittedTestMockOrigin(scheme, host, port)) {
            validatePathForKind(path, kind);
            return uri;
        }

        if (!"https".equals(scheme) || (port != -1 && port != 443) || host.isEmpty()) {
            throw new DigitalLibraryException(400, "Chỉ cho phép kết nối HTTPS tiêu chuẩn tới danh sách nguồn thư viện đã duyệt.");
        }
        boolean hostOk = switch (kind) {
            case GDL_EPUB, GDL_MEDIA, GDL_API -> GDL_HOSTS.contains(host);
            case TEXTBOOK_HTML -> "taphuan.nxbgd.vn".equals(host);
            case TEXTBOOK_IMAGE -> TEXTBOOK_HOSTS.contains(host);
            case OPENSTAX_COVER, OPENSTAX_PDF -> OPENSTAX_HOSTS.contains(host);
            case NEWS_IMAGE -> NEWS_EXACT_HOSTS.contains(host) || host.endsWith(".hcm.edu.vn");
        };
        if (!hostOk) {
            throw new DigitalLibraryException(400, "Địa chỉ nguồn tài liệu không nằm trong danh sách host cho phép.");
        }
        validatePathForKind(path, kind);
        return uri;
    }

    private boolean isPermittedTestMockOrigin(String scheme, String host, int port) {
        if (testMockOrigin == null || testMockOrigin.isBlank()) {
            return false;
        }
        try {
            URI mock = URI.create(testMockOrigin.trim());
            return "http".equalsIgnoreCase(mock.getScheme())
                    && "127.0.0.1".equals(mock.getHost())
                    && mock.getPort() > 0
                    && "http".equals(scheme)
                    && "127.0.0.1".equals(host)
                    && port == mock.getPort();
        } catch (Exception ex) {
            return false;
        }
    }

    private static void validatePathForKind(String path, UpstreamKind kind) {
        if (path == null || path.isEmpty() || path.contains("..")) {
            throw new DigitalLibraryException(400, "Đường dẫn nguồn tài liệu không hợp lệ.");
        }
        boolean pathOk = switch (kind) {
            case GDL_EPUB -> GDL_EPUB_PATH.matcher(path).matches();
            case GDL_MEDIA -> GDL_MEDIA_PATH.matcher(path).matches();
            case GDL_API -> path.startsWith("/wp-json/");
            case TEXTBOOK_HTML -> TEXTBOOK_HTML_PATH.matcher(path).matches();
            case TEXTBOOK_IMAGE -> TEXTBOOK_IMG_PATH.matcher(path).matches();
            case OPENSTAX_COVER -> path.startsWith("/");
            case OPENSTAX_PDF -> OPENSTAX_PDF_PATH.matcher(path).matches();
            case NEWS_IMAGE -> NEWS_IMG_PATH.matcher(path).matches();
        };
        if (!pathOk) {
            throw new DigitalLibraryException(400, "Đường dẫn nguồn tài liệu không khớp định dạng cho phép.");
        }
    }

    public ResponseEntity<byte[]> streamMediaUrl(
            String rawUrl, UpstreamKind kind, String method, String rangeHeader, Duration timeout) {
        URI target = validateExternalUrl(rawUrl, kind);
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Accept", "image/*,audio/*;q=0.9,*/*;q=0.1");
        if (kind != UpstreamKind.GDL_MEDIA) {
            headers.put("User-Agent", BROWSER_UA);
        }
        FetchedBytes fetched = fetchBoundedBytesWithRedirects(
                target, kind, headers, MAX_MEDIA_BYTES, timeout,
                "Nguồn ảnh/âm thanh bên thứ ba đang gián đoạn. Vui lòng thử lại sau."
        );
        String verifiedType = detectAndVerifyMediaType(fetched.data(), fetched.contentType());
        return sliceBytes(fetched.data(), verifiedType, null, method, rangeHeader);
    }

    public ResponseEntity<byte[]> streamOpenStaxCover(String coverUrl, String method, String rangeHeader) {
        URI target = validateExternalUrl(coverUrl, UpstreamKind.OPENSTAX_COVER);
        FetchedBytes fetched = fetchBoundedBytesWithRedirects(
                target, UpstreamKind.OPENSTAX_COVER,
                Map.of("Accept", "image/svg+xml,image/*;q=0.9,*/*;q=0.1"),
                MAX_COVER_BYTES, Duration.ofSeconds(15),
                "Nguồn ảnh bìa OpenStax đang gián đoạn. Vui lòng thử lại sau."
        );
        String lowerPath = target.getPath().toLowerCase(Locale.ROOT);
        if (lowerPath.endsWith(".svg") || fetched.contentType().contains("svg")) {
            byte[] safeSvg = sanitizeSvg(fetched.data());
            return sliceBytes(safeSvg, "image/svg+xml", null, method, rangeHeader);
        }
        String verifiedType = detectAndVerifyMediaType(fetched.data(), fetched.contentType());
        return sliceBytes(fetched.data(), verifiedType, null, method, rangeHeader);
    }

    public void streamOpenStaxPdf(
            String slug, String pdfUrl, String method, String rangeHeader, boolean download, HttpServletResponse response) {
        URI current = validateExternalUrl(pdfUrl, UpstreamKind.OPENSTAX_PDF);
        if (rangeHeader != null && !rangeHeader.isBlank()) {
            if (rangeHeader.length() > 80 || !PDF_RANGE_PATTERN.matcher(rangeHeader.trim()).matches()) {
                response.setStatus(416);
                response.setHeader(HttpHeaders.CONTENT_LENGTH, "0");
                return;
            }
        }

        try {
            for (int hop = 0; hop < 3; hop++) {
                HttpRequest.Builder req = HttpRequest.newBuilder(current)
                        .timeout(Duration.ofSeconds(30))
                        .header("Accept", "application/pdf")
                        .header("Accept-Encoding", "identity");
                if (rangeHeader != null && !rangeHeader.isBlank()) {
                    req.header("Range", rangeHeader.trim());
                }
                if ("HEAD".equalsIgnoreCase(method)) {
                    req.method("HEAD", HttpRequest.BodyPublishers.noBody());
                } else {
                    req.GET();
                }

                HttpResponse<InputStream> upstream = client.send(req.build(), HttpResponse.BodyHandlers.ofInputStream());
                int status = upstream.statusCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    upstream.body().close();
                    String loc = upstream.headers().firstValue("Location").orElse("");
                    current = validateExternalUrl(current.resolve(loc).toString(), UpstreamKind.OPENSTAX_PDF);
                    continue;
                }
                if (status == 416) {
                    upstream.body().close();
                    response.setStatus(416);
                    response.setHeader("X-Content-Type-Options", "nosniff");
                    response.setHeader(HttpHeaders.CONTENT_LENGTH, "0");
                    upstream.headers().firstValue("Content-Range").ifPresent(v -> response.setHeader(HttpHeaders.CONTENT_RANGE, v));
                    return;
                }
                String ct = upstream.headers().firstValue("Content-Type").orElse("");
                if ((status != 200 && status != 206) || !ct.toLowerCase(Locale.ROOT).contains("application/pdf")) {
                    upstream.body().close();
                    throw new DigitalLibraryException(502, "Nguồn tài liệu PDF OpenStax đang gián đoạn hoặc trả sai định dạng.");
                }

                response.setStatus(status);
                response.setHeader("X-Content-Type-Options", "nosniff");
                response.setHeader(HttpHeaders.CACHE_CONTROL, "public, max-age=300");
                for (String h : List.of("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges")) {
                    upstream.headers().firstValue(h).ifPresent(val -> response.setHeader(h, val));
                }
                if (upstream.headers().firstValue("Accept-Ranges").isEmpty()) {
                    response.setHeader(HttpHeaders.ACCEPT_RANGES, "bytes");
                }
                if (download) {
                    response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + slug + ".pdf\"");
                }
                if ("HEAD".equalsIgnoreCase(method)) {
                    upstream.body().close();
                    return;
                }
                try (InputStream in = upstream.body()) {
                    in.transferTo(response.getOutputStream());
                    response.flushBuffer();
                }
                return;
            }
            throw new DigitalLibraryException(502, "Nguồn tài liệu PDF chuyển hướng quá nhiều lần.");
        } catch (DigitalLibraryException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            if (response.isCommitted()) {
                return;
            }
            throw new DigitalLibraryException(502, "Kết nối tới nguồn tài liệu PDF bị ngắt quãng.");
        } catch (Exception ex) {
            if (vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler.isClientDisconnect(ex)
                    || response.isCommitted()) {
                return;
            }
            throw new DigitalLibraryException(502, "Nguồn tài liệu PDF OpenStax đang gián đoạn. Vui lòng thử lại sau.");
        }
    }

    public ResponseEntity<byte[]> streamGdlEpub(GdlBookEpubSpec book, String method, String rangeHeader) {
        if (book.licenseSlug() == null || book.licenseSlug().isBlank()) {
            throw new DigitalLibraryException(409, "Nguồn chưa xác định giấy phép để xuất tài liệu.");
        }
        byte[] epubBytes = null;
        if (book.epubUrl() != null && !book.epubUrl().isBlank()) {
            URI epubUri = validateExternalUrl(book.epubUrl(), UpstreamKind.GDL_EPUB);
            try {
                FetchedBytes raw = fetchBoundedBytesWithRedirects(
                        epubUri, UpstreamKind.GDL_EPUB,
                        Map.of("Accept", "application/epub+zip,application/octet-stream;q=0.9,*/*;q=0.1"),
                        MAX_EPUB_BYTES, Duration.ofSeconds(25),
                        "Nguồn EPUB GDL đang gián đoạn."
                );
                epubBytes = validateAndRepairEpub(raw.data());
            } catch (DigitalLibraryException ex) {
                if (ex.status() == 400) {
                    throw ex;
                }
                if (book.pages() == null || book.pages().isEmpty()) {
                    throw ex;
                }
            }
        }
        if (epubBytes == null) {
            epubBytes = buildEpub3InMemory(book);
        }
        return sliceBytes(epubBytes, "application/epub+zip", "gdl-" + book.postId() + ".epub", method, rangeHeader);
    }

    public TextbookReaderPayload fetchTextbookPagesFromNxb(String sourcePath) {
        String baseOrigin = textbookSourceOrigin.endsWith("/")
                ? textbookSourceOrigin.substring(0, textbookSourceOrigin.length() - 1)
                : textbookSourceOrigin;
        URI detailUri = validateExternalUrl(baseOrigin + sourcePath, UpstreamKind.TEXTBOOK_HTML);
        String detailHtml = fetchUtf8Html(detailUri, "Nguồn sách giáo khoa NXB Giáo dục Việt Nam đang gián đoạn.");

        String docSachHref = null;
        Matcher m = DOC_SACH_ANCHOR.matcher(detailHtml);
        while (m.find()) {
            String href = m.group(1).trim();
            String label = m.group(2).replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
            if (STUDENT_BOOK_LABEL.matcher(label).matches()) {
                docSachHref = href;
                break;
            }
        }
        if (docSachHref == null) {
            throw new DigitalLibraryException(502, "Chưa mở được bản đọc công khai tại nguồn NXB Giáo dục Việt Nam.");
        }

        URI readerUri = validateExternalUrl(detailUri.resolve(docSachHref).toString(), UpstreamKind.TEXTBOOK_HTML);
        String readerHtml = fetchUtf8Html(readerUri, "Chưa tải được dữ liệu trang đọc từ nguồn NXB Giáo dục Việt Nam.");

        Matcher pagesMatcher = DOWNLOAD_PAGES_REGEX.matcher(readerHtml);
        if (!pagesMatcher.find()) {
            throw new DigitalLibraryException(502, "Nguồn NXB chưa cung cấp danh sách ảnh trang sách hợp lệ.");
        }
        List<String> pages;
        try {
            pages = json.readValue(pagesMatcher.group(1), new TypeReference<>() {});
        } catch (Exception ex) {
            throw new DigitalLibraryException(502, "Dữ liệu danh sách trang sách từ nguồn NXB không hợp lệ.");
        }
        if (pages == null || pages.isEmpty() || pages.size() > 1200) {
            throw new DigitalLibraryException(502, "Số lượng trang sách từ nguồn NXB không hợp lệ.");
        }
        for (String pageUrl : pages) {
            validateExternalUrl(pageUrl, UpstreamKind.TEXTBOOK_IMAGE);
        }
        return new TextbookReaderPayload(List.copyOf(pages), readerUri.toString());
    }

    public List<Integer> fetchRemoteGdlSearchIds(String phrase) {
        List<Integer> ids = new ArrayList<>();
        Set<Integer> seen = new LinkedHashSet<>();
        int offset = 0;
        while (offset < 220) {
            String q = URLEncoder.encode(phrase, StandardCharsets.UTF_8);
            URI uri = validateExternalUrl(
                    "https://content.digitallibrary.io/wp-json/content-api/v1/contentsearch?language=vi&query=" + q + "&_skip=" + offset,
                    UpstreamKind.GDL_API
            );
            HttpRequest req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(10))
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            try {
                HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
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
            try {
                if (!m.group(1).isEmpty()) {
                    start = Integer.parseInt(m.group(1));
                    end = m.group(2).isEmpty() ? total - 1 : Math.min(total - 1, Integer.parseInt(m.group(2)));
                } else {
                    int suffix = Integer.parseInt(m.group(2));
                    if (suffix <= 0) {
                        return ResponseEntity.status(416)
                                .header(HttpHeaders.CONTENT_RANGE, "bytes */" + total)
                                .header(HttpHeaders.CONTENT_LENGTH, "0")
                                .build();
                    }
                    start = Math.max(0, total - suffix);
                    end = total - 1;
                }
            } catch (NumberFormatException ex) {
                return ResponseEntity.status(416)
                        .header(HttpHeaders.CONTENT_RANGE, "bytes */" + total)
                        .header(HttpHeaders.CONTENT_LENGTH, "0")
                        .build();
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

    private record FetchedBytes(byte[] data, String contentType) {}

    private FetchedBytes fetchBoundedBytesWithRedirects(
            URI initial, UpstreamKind kind, Map<String, String> headers,
            int maxBytes, Duration timeout, String badGatewayMessage) {
        URI current = initial;
        try {
            for (int hop = 0; hop < 3; hop++) {
                HttpRequest.Builder req = HttpRequest.newBuilder(current).timeout(timeout).GET();
                headers.forEach(req::header);
                HttpResponse<InputStream> resp = client.send(req.build(), HttpResponse.BodyHandlers.ofInputStream());
                int status = resp.statusCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    resp.body().close();
                    String loc = resp.headers().firstValue("Location").orElse("");
                    URI next = validateExternalUrl(current.resolve(loc).toString(), kind);
                    if ((kind == UpstreamKind.GDL_EPUB || kind == UpstreamKind.GDL_MEDIA)
                            && !Objects.equals(next.getRawPath(), current.getRawPath())) {
                        throw new DigitalLibraryException(502, "Nguồn tài liệu chuyển hướng sang đường dẫn không hợp lệ.");
                    }
                    current = next;
                    continue;
                }
                if (status != 200) {
                    resp.body().close();
                    throw new DigitalLibraryException(502, badGatewayMessage);
                }
                long declaredLen = resp.headers().firstValueAsLong("Content-Length").orElse(-1L);
                if (declaredLen > maxBytes) {
                    resp.body().close();
                    throw new DigitalLibraryException(502, "Tài nguyên từ nguồn bên thứ ba vượt dung lượng cho phép.");
                }
                byte[] body;
                try (InputStream in = resp.body(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[65536];
                    int read;
                    int total = 0;
                    while ((read = in.read(buf)) != -1) {
                        total += read;
                        if (total > maxBytes) {
                            throw new DigitalLibraryException(502, "Tài nguyên từ nguồn bên thứ ba vượt dung lượng cho phép.");
                        }
                        out.write(buf, 0, read);
                    }
                    body = out.toByteArray();
                }
                String ct = resp.headers().firstValue("Content-Type").orElse("").split(";")[0].trim().toLowerCase(Locale.ROOT);
                return new FetchedBytes(body, ct);
            }
            throw new DigitalLibraryException(502, "Nguồn bên thứ ba chuyển hướng quá nhiều lần.");
        } catch (DigitalLibraryException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new DigitalLibraryException(502, badGatewayMessage);
        } catch (Exception ex) {
            throw new DigitalLibraryException(502, badGatewayMessage);
        }
    }

    private String fetchUtf8Html(URI uri, String badGatewayMessage) {
        FetchedBytes fetched = fetchBoundedBytesWithRedirects(
                uri, UpstreamKind.TEXTBOOK_HTML,
                Map.of("User-Agent", BROWSER_UA, "Accept", "text/html,application/xhtml+xml"),
                MAX_HTML_BYTES, Duration.ofSeconds(18),
                badGatewayMessage
        );
        String text = new String(fetched.data(), StandardCharsets.UTF_8);
        return text.startsWith("\uFEFF") ? text.substring(1) : text;
    }

    private static String detectAndVerifyMediaType(byte[] data, String declaredContentType) {
        if (data.length >= 2 && (data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8) {
            return "image/jpeg";
        }
        if (data.length >= 8
                && (data[0] & 0xFF) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G'
                && data[4] == '\r' && data[5] == '\n' && data[6] == 0x1A && data[7] == '\n') {
            return "image/png";
        }
        if (data.length >= 6 && data[0] == 'G' && data[1] == 'I' && data[2] == 'F' && data[3] == '8'
                && (data[4] == '7' || data[4] == '9') && data[5] == 'a') {
            return "image/gif";
        }
        if (data.length >= 12 && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F') {
            if (data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P') {
                return "image/webp";
            }
            if (data[8] == 'W' && data[9] == 'A' && data[10] == 'V' && data[11] == 'E') {
                return "audio/wav";
            }
        }
        if (data.length >= 4 && data[0] == 'O' && data[1] == 'g' && data[2] == 'g' && data[3] == 'S') {
            return "audio/ogg";
        }
        if (data.length >= 3 && data[0] == 'I' && data[1] == 'D' && data[2] == '3') {
            return "audio/mpeg";
        }
        if (data.length >= 2 && (data[0] & 0xFF) == 0xFF && (data[1] & 0xE0) == 0xE0) {
            return "audio/mpeg";
        }
        if (data.length > 12 && data[4] == 'f' && data[5] == 't' && data[6] == 'y' && data[7] == 'p') {
            if ("image/avif".equalsIgnoreCase(declaredContentType)) {
                return "image/avif";
            }
            return "audio/mp4";
        }
        throw new DigitalLibraryException(502, "Nguồn bên thứ ba trả tệp ảnh hoặc âm thanh không hợp lệ.");
    }

    private static byte[] sanitizeSvg(byte[] raw) {
        String svg = new String(raw, StandardCharsets.UTF_8);
        if (!svg.toLowerCase(Locale.ROOT).contains("<svg")) {
            throw new DigitalLibraryException(502, "Ảnh bìa SVG từ nguồn không hợp lệ.");
        }
        String cleaned = svg
                .replaceAll("(?is)<script\\b[^>]*>.*?</script>", "")
                .replaceAll("(?is)<foreignObject\\b[^>]*>.*?</foreignObject>", "")
                .replaceAll("(?i)\\s+on[a-z0-9_-]+\\s*=\\s*(\"[^\"]*\"|'[^']*'|[^\\s>]+)", "")
                .replaceAll("(?i)\\s+(?:xlink:)?href\\s*=\\s*\"(?!#)[^\"]*\"", "")
                .replaceAll("(?i)\\s+(?:xlink:)?href\\s*=\\s*'(?!#)[^']*'", "");
        return cleaned.getBytes(StandardCharsets.UTF_8);
    }

    public static byte[] validateAndRepairEpub(byte[] input) {
        byte[] data = input;
        int eocd = lastIndexOfEocd(data);
        if (eocd >= 0 && (data.length - eocd) >= 18 && (data.length - eocd) < 22) {
            int pad = 22 - (data.length - eocd);
            data = Arrays.copyOf(data, data.length + pad);
        }
        if (data.length < 22 || data[0] != 'P' || data[1] != 'K') {
            throw new DigitalLibraryException(502, "Tệp EPUB từ nguồn bên thứ ba không đúng định dạng nén.");
        }

        boolean hasMimetype = false;
        String packagePath = null;
        Set<String> seenEntries = new LinkedHashSet<>();
        long expandedTotal = 0L;
        int entryCount = 0;

        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(data), StandardCharsets.UTF_8)) {
            ZipEntry entry;
            byte[] buf = new byte[32768];
            while ((entry = zis.getNextEntry()) != null) {
                if (++entryCount > 700) {
                    throw new DigitalLibraryException(502, "Tệp EPUB chứa quá nhiều mục bên trong.");
                }
                String name = entry.getName();
                if (name.startsWith("/") || name.contains("..")) {
                    throw new DigitalLibraryException(502, "Tệp EPUB có đường dẫn nội bộ không an toàn.");
                }
                seenEntries.add(name);
                ByteArrayOutputStream entryBytes = ("mimetype".equals(name) || "META-INF/container.xml".equals(name))
                        ? new ByteArrayOutputStream() : null;
                int r;
                while ((r = zis.read(buf)) != -1) {
                    expandedTotal += r;
                    if (expandedTotal > MAX_EPUB_EXPANDED_BYTES) {
                        throw new DigitalLibraryException(502, "Tệp EPUB giải nén vượt giới hạn an toàn.");
                    }
                    if (entryBytes != null) {
                        entryBytes.write(buf, 0, r);
                    }
                }
                if ("mimetype".equals(name)) {
                    String mime = entryBytes.toString(StandardCharsets.UTF_8);
                    if (!"application/epub+zip".equals(mime)) {
                        throw new DigitalLibraryException(502, "Tệp EPUB có mimetype không hợp lệ.");
                    }
                    hasMimetype = true;
                } else if ("META-INF/container.xml".equals(name)) {
                    String xml = entryBytes.toString(StandardCharsets.UTF_8);
                    Matcher m = CONTAINER_ROOTFILE.matcher(xml);
                    if (m.find()) {
                        packagePath = m.group(1);
                    }
                }
            }
        } catch (DigitalLibraryException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new DigitalLibraryException(502, "Tệp EPUB từ nguồn bên thứ ba bị lỗi cấu trúc.");
        }

        if (!hasMimetype || packagePath == null || packagePath.startsWith("/") || packagePath.contains("..")
                || !seenEntries.contains(packagePath)) {
            throw new DigitalLibraryException(502, "Tệp EPUB thiếu container.xml hoặc package.opf hợp lệ.");
        }
        return data;
    }

    private byte[] buildEpub3InMemory(GdlBookEpubSpec book) {
        if (book.pages() == null || book.pages().isEmpty()) {
            throw new DigitalLibraryException(502, "Cuốn sách chưa có trang đọc để dựng EPUB.");
        }
        Set<String> distinctUrls = new LinkedHashSet<>();
        Pattern h5pAssetPath = Pattern.compile(
                "^/wp-content/uploads/h5p/content/" + book.h5pId() + "/(?:images|audios)/[A-Za-z0-9_.%+-]+\\.(?:jpe?g|png|webp|gif|mp3|m4a|ogg|wav)$",
                Pattern.CASE_INSENSITIVE
        );
        for (Map<String, Object> page : book.pages()) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> blocks = (List<Map<String, Object>>) page.getOrDefault("blocks", List.of());
            for (Map<String, Object> block : blocks) {
                String type = String.valueOf(block.getOrDefault("type", ""));
                if ("image".equals(type) || "audio".equals(type)) {
                    String src = String.valueOf(block.getOrDefault("src", ""));
                    URI u = validateExternalUrl(src, UpstreamKind.GDL_MEDIA);
                    if (!h5pAssetPath.matcher(u.getRawPath()).matches()) {
                        throw new DigitalLibraryException(400, "Đường dẫn tài nguyên H5P của sách không hợp lệ.");
                    }
                    distinctUrls.add(src);
                }
            }
        }
        if (distinctUrls.size() > 180) {
            throw new DigitalLibraryException(502, "Cuốn sách vượt giới hạn tài nguyên tải về.");
        }

        List<AssetData> assets = new ArrayList<>(distinctUrls.size());
        if (!distinctUrls.isEmpty()) {
            ExecutorService pool = Executors.newFixedThreadPool(Math.min(4, distinctUrls.size()));
            try {
                List<CompletableFuture<AssetData>> futures = distinctUrls.stream()
                        .map(url -> CompletableFuture.supplyAsync(() -> {
                            URI u = validateExternalUrl(url, UpstreamKind.GDL_MEDIA);
                            FetchedBytes fb = fetchBoundedBytesWithRedirects(
                                    u, UpstreamKind.GDL_MEDIA,
                                    Map.of("Accept", "image/*,audio/*;q=0.9,*/*;q=0.1"),
                                    MAX_MEDIA_BYTES, Duration.ofSeconds(18),
                                    "Chưa tải được tài nguyên của sách từ nguồn GDL."
                            );
                            String kind = detectAndVerifyMediaType(fb.data(), fb.contentType());
                            return new AssetData(url, fb.data(), kind);
                        }, pool))
                        .toList();
                for (CompletableFuture<AssetData> f : futures) {
                    assets.add(f.join());
                }
            } catch (Exception ex) {
                Throwable cause = ex.getCause() != null ? ex.getCause() : ex;
                if (cause instanceof DigitalLibraryException dle) {
                    throw dle;
                }
                throw new DigitalLibraryException(502, "Chưa tải được tài nguyên để xuất EPUB từ nguồn GDL.");
            } finally {
                pool.shutdownNow();
            }
        }

        long totalAssetsBytes = assets.stream().mapToLong(a -> a.data().length).sum();
        if (totalAssetsBytes > MAX_EPUB_BYTES) {
            throw new DigitalLibraryException(502, "Cuốn sách vượt dung lượng cho phép.");
        }

        try {
            Map<String, byte[]> files = new LinkedHashMap<>();
            Map<String, String> assetNames = new LinkedHashMap<>();
            StringBuilder manifest = new StringBuilder();

            for (int i = 0; i < assets.size(); i++) {
                AssetData a = assets.get(i);
                String path = URI.create(a.url()).getPath();
                int dot = path.lastIndexOf('.');
                String ext = dot >= 0 ? path.substring(dot).toLowerCase(Locale.ROOT) : ".bin";
                String filename = "assets/resource-" + i + ext;
                assetNames.put(a.url(), filename);
                files.put(filename, a.data());
                manifest.append("<item id=\"r").append(i).append("\" href=\"").append(filename)
                        .append("\" media-type=\"").append(escapeXml(a.mediaType())).append("\"/>");
            }

            String css = "body{font-family:serif;line-height:1.6;margin:1.2em}img{max-width:100%;height:auto}p{white-space:pre-wrap}audio{max-width:100%}";
            files.put("style.css", css.getBytes(StandardCharsets.UTF_8));
            manifest.append("<item id=\"css\" href=\"style.css\" media-type=\"text/css\"/>");

            StringBuilder spine = new StringBuilder();
            StringBuilder toc = new StringBuilder();
            List<Map<String, Object>> credits = book.credits() == null ? List.of() : book.credits();

            for (int idx = 0; idx < book.pages().size(); idx++) {
                Map<String, Object> page = book.pages().get(idx);
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> blocks = (List<Map<String, Object>>) page.getOrDefault("blocks", List.of());
                StringBuilder pieces = new StringBuilder();
                for (Map<String, Object> blk : blocks) {
                    String type = String.valueOf(blk.getOrDefault("type", ""));
                    if ("text".equals(type)) {
                        pieces.append("<p>").append(escapeXml(blk.get("value"))).append("</p>");
                    } else if ("image".equals(type)) {
                        String local = assetNames.get(String.valueOf(blk.get("src")));
                        pieces.append("<p><img src=\"").append(local).append("\" alt=\"")
                                .append(escapeXml(blk.getOrDefault("alt", ""))).append("\"/></p>");
                    } else if ("audio".equals(type)) {
                        String local = assetNames.get(String.valueOf(blk.get("src")));
                        pieces.append("<p><audio controls=\"controls\" src=\"").append(local)
                                .append("\">Âm thanh của trang sách</audio></p>");
                    }
                }
                if (idx == 0) {
                    List<String> creditItems = new ArrayList<>();
                    for (Map<String, Object> c : credits) {
                        creditItems.add(c.getOrDefault("name", "") + " (" + c.getOrDefault("role", "") + ")");
                    }
                    pieces.append("<p>").append(escapeXml(String.join(", ", creditItems)))
                            .append("</p><p>Nguồn: <a href=\"").append(escapeXml(book.sourceUrl()))
                            .append("\">Global Digital Library</a>. Giấy phép: <a href=\"")
                            .append(escapeXml(book.licenseUrl())).append("\">")
                            .append(escapeXml(book.licenseName()))
                            .append("</a>. Tệp EPUB được định dạng lại từ nội dung H5P của nguồn.</p>");
                }
                String pageFile = "page-" + (idx + 1) + ".xhtml";
                String xhtml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><html xmlns=\"http://www.w3.org/1999/xhtml\" lang=\"vi\"><head><title>"
                        + escapeXml(book.title())
                        + "</title><link href=\"style.css\" rel=\"stylesheet\" type=\"text/css\"/></head><body>"
                        + pieces + "</body></html>";
                files.put(pageFile, xhtml.getBytes(StandardCharsets.UTF_8));
                manifest.append("<item id=\"p").append(idx).append("\" href=\"").append(pageFile)
                        .append("\" media-type=\"application/xhtml+xml\"/>");
                spine.append("<itemref idref=\"p").append(idx).append("\"/>");
                toc.append("<li><a href=\"").append(pageFile).append("\">Trang ").append(idx + 1).append("</a></li>");
            }

            String nav = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\"><head><title>Mục lục</title></head><body><nav epub:type=\"toc\"><h1>Mục lục</h1><ol>"
                    + toc + "</ol></nav></body></html>";
            files.put("nav.xhtml", nav.getBytes(StandardCharsets.UTF_8));
            manifest.append("<item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/>");

            StringBuilder creators = new StringBuilder();
            for (Map<String, Object> c : credits) {
                creators.append("<dc:creator>").append(escapeXml(c.get("name"))).append("</dc:creator>");
            }
            String opf = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><package xmlns=\"http://www.idpf.org/2007/opf\" unique-identifier=\"book-id\" version=\"3.0\"><metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">"
                    + "<dc:identifier id=\"book-id\">gdl-" + book.postId() + "</dc:identifier><dc:title>" + escapeXml(book.title())
                    + "</dc:title><dc:language>vi</dc:language>" + creators + "<dc:source>" + escapeXml(book.sourceUrl())
                    + "</dc:source><dc:rights>" + escapeXml((book.licenseName() + " " + book.licenseUrl()).trim())
                    + "</dc:rights><meta property=\"dcterms:modified\">" + ISO_UTC.format(Instant.now())
                    + "</meta></metadata><manifest>" + manifest + "</manifest><spine>" + spine + "</spine></package>";
            files.put("package.opf", opf.getBytes(StandardCharsets.UTF_8));

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
                byte[] mimeBytes = "application/epub+zip".getBytes(StandardCharsets.UTF_8);
                CRC32 crc = new CRC32();
                crc.update(mimeBytes);
                ZipEntry mimeEntry = new ZipEntry("mimetype");
                mimeEntry.setMethod(ZipEntry.STORED);
                mimeEntry.setSize(mimeBytes.length);
                mimeEntry.setCompressedSize(mimeBytes.length);
                mimeEntry.setCrc(crc.getValue());
                zos.putNextEntry(mimeEntry);
                zos.write(mimeBytes);
                zos.closeEntry();

                byte[] containerBytes = ("<?xml version=\"1.0\"?><container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">"
                        + "<rootfiles><rootfile full-path=\"OEBPS/package.opf\" media-type=\"application/oebps-package+xml\"/></rootfiles></container>")
                        .getBytes(StandardCharsets.UTF_8);
                ZipEntry containerEntry = new ZipEntry("META-INF/container.xml");
                containerEntry.setMethod(ZipEntry.DEFLATED);
                zos.putNextEntry(containerEntry);
                zos.write(containerBytes);
                zos.closeEntry();

                for (var e : files.entrySet()) {
                    ZipEntry ze = new ZipEntry("OEBPS/" + e.getKey());
                    ze.setMethod(ZipEntry.DEFLATED);
                    zos.putNextEntry(ze);
                    zos.write(e.getValue());
                    zos.closeEntry();
                }
            }
            return validateAndRepairEpub(baos.toByteArray());
        } catch (DigitalLibraryException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new DigitalLibraryException(502, "Không dựng được tệp EPUB từ dữ liệu nguồn GDL.");
        }
    }

    private static int lastIndexOfEocd(byte[] data) {
        for (int i = data.length - 4; i >= Math.max(0, data.length - 65560); i--) {
            if (data[i] == 'P' && data[i + 1] == 'K' && data[i + 2] == 0x05 && data[i + 3] == 0x06) {
                return i;
            }
        }
        return -1;
    }

    private static String escapeXml(Object raw) {
        if (raw == null) return "";
        return String.valueOf(raw)
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    private static final class Objects {
        static boolean equals(Object a, Object b) {
            return java.util.Objects.equals(a, b);
        }
    }
}
