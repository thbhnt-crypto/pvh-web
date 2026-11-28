package vn.edu.thptphanvanhon.backend.modules.library;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.library.DigitalLibraryContentProxy.UpstreamKind;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/library")
@RequiredArgsConstructor
public class DigitalLibraryController {

    private final DigitalLibraryService service;
    private final DigitalLibraryContentProxy proxy;
    private final AcademicAccess academic;
    private final PublicRateLimiter rateLimiter;

    // --- 1. Python-compatible Digital Library Read, Direct Content Streaming & Chat Endpoints ---

    @GetMapping({"/library/catalog", "/catalog"})
    public ResponseEntity<Map<String, Object>> catalog() {
        return rawJson(200, service.catalog());
    }

    @GetMapping({"/library/search", "/search"})
    public ResponseEntity<Map<String, Object>> search(
            @RequestParam(name = "query", required = false, defaultValue = "") String query,
            @RequestParam(name = "_skip", required = false, defaultValue = "0") String skip) {
        return rawJson(200, service.search(query, skip));
    }

    @GetMapping({
            "/library/books/{postId}",
            "/library/books/{postId}/content",
            "/books/{postId}",
            "/books/{postId}/content"
    })
    public ResponseEntity<Map<String, Object>> bookDetail(@PathVariable String postId) {
        return rawJson(200, service.bookDetail(postId));
    }

    @GetMapping({"/library/books/{postId}/cover", "/books/{postId}/cover"})
    public ResponseEntity<byte[]> bookCover(
            @PathVariable String postId,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request) {
        String coverUrl = service.resolveBookCoverUrl(postId);
        return proxy.streamMediaUrl(coverUrl, UpstreamKind.GDL_MEDIA, request.getMethod(), range, Duration.ofSeconds(20));
    }

    @GetMapping("/library/books/{postId}/media/{page}/{block}")
    public ResponseEntity<byte[]> bookMedia(
            @PathVariable String postId,
            @PathVariable int page,
            @PathVariable int block,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request) {
        String mediaUrl = service.resolveBookMediaUrl(postId, page, block);
        return proxy.streamMediaUrl(mediaUrl, UpstreamKind.GDL_MEDIA, request.getMethod(), range, Duration.ofSeconds(25));
    }

    @GetMapping({"/library/books/{postId}/epub", "/books/{postId}/epub"})
    public ResponseEntity<byte[]> bookEpub(
            @PathVariable String postId,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request) {
        var epubSpec = service.resolveBookForEpub(postId);
        return proxy.streamGdlEpub(epubSpec, request.getMethod(), range);
    }

    @GetMapping("/textbooks/catalog")
    public ResponseEntity<Map<String, Object>> textbooksCatalog(
            @RequestParam(name = "grade", required = false, defaultValue = "10") String grade,
            @RequestParam(name = "collection", required = false, defaultValue = "thong-nhat") String collection) {
        return rawJson(200, service.textbooksCatalog(grade, collection));
    }

    @GetMapping("/textbooks/books/{id}")
    public ResponseEntity<Map<String, Object>> textbookDetail(@PathVariable String id) {
        return rawJson(200, service.textbookDetail(id));
    }

    @GetMapping("/textbooks/books/{id}/content")
    public ResponseEntity<Map<String, Object>> textbookContent(@PathVariable String id) {
        return rawJson(200, service.textbookContent(id));
    }

    @GetMapping("/textbooks/books/{id}/cover")
    public ResponseEntity<byte[]> textbookCover(
            @PathVariable String id,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request) {
        String coverUrl = service.resolveTextbookCoverUrl(id);
        return proxy.streamMediaUrl(coverUrl, UpstreamKind.TEXTBOOK_IMAGE, request.getMethod(), range, Duration.ofSeconds(20));
    }

    @GetMapping("/textbooks/books/{id}/pages/{pageIndex}")
    public ResponseEntity<byte[]> textbookPageImage(
            @PathVariable String id,
            @PathVariable int pageIndex,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request) {
        String pageUrl = service.resolveTextbookPageUrl(id, pageIndex);
        return proxy.streamMediaUrl(pageUrl, UpstreamKind.TEXTBOOK_IMAGE, request.getMethod(), range, Duration.ofSeconds(20));
    }

    @GetMapping("/resources/catalog")
    public ResponseEntity<Map<String, Object>> resourcesCatalog() {
        return rawJson(200, service.resourcesCatalog());
    }

    @GetMapping("/resources/{slug}/cover")
    public ResponseEntity<byte[]> resourceCover(
            @PathVariable String slug,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request) {
        String coverUrl = service.resolveResourceCoverUrl(slug);
        return proxy.streamOpenStaxCover(coverUrl, request.getMethod(), range);
    }

    @GetMapping("/resources/{slug}/pdf")
    public void resourcePdf(
            @PathVariable String slug,
            @RequestParam(name = "download", required = false) String download,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request,
            HttpServletResponse response) {
        String pdfUrl = service.resolveResourcePdfUrl(slug);
        proxy.streamOpenStaxPdf(slug, pdfUrl, request.getMethod(), range, "1".equals(download), response);
    }

    @GetMapping("/news")
    public ResponseEntity<Map<String, Object>> news() {
        return rawJson(200, service.libraryNews());
    }

    @GetMapping("/news/{newsId}/image")
    public ResponseEntity<byte[]> newsImage(
            @PathVariable String newsId,
            @RequestHeader(name = "Range", required = false) String range,
            HttpServletRequest request) {
        String photoUrl = service.resolveNewsPhotoUrl(newsId);
        return proxy.streamMediaUrl(photoUrl, UpstreamKind.NEWS_IMAGE, request.getMethod(), range, Duration.ofSeconds(20));
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> status() {
        return rawJson(200, service.status());
    }

    @GetMapping("/history")
    public ResponseEntity<Map<String, Object>> history() {
        return rawJson(200, Map.of("messages", List.of(), "data", List.of()));
    }

    @PostMapping("/chat")
    public ResponseEntity<Map<String, Object>> chat(HttpServletRequest request) {
        rateLimiter.check("library-chat", ClientIpResolver.resolve(request), 15, 600);
        if (request.getContentLengthLong() > 4096L) {
            throw new DigitalLibraryException(413, "Dữ liệu quá dài.");
        }
        return rawJson(200, service.chat());
    }

    @GetMapping("/library/session")
    public ResponseEntity<Map<String, Object>> legacySession(Authentication auth) {
        UserPrincipal viewer = (auth != null && auth.getPrincipal() instanceof UserPrincipal p) ? p : null;
        return rawJson(200, service.sessionView(viewer));
    }

    @GetMapping("/library/loans")
    public ResponseEntity<Map<String, Object>> legacyLoans(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof UserPrincipal viewer)) {
            throw new DigitalLibraryException(401, "Bạn cần đăng nhập để lưu lượt mượn và vị trí đọc.");
        }
        return rawJson(200, Map.of("loans", service.listMyDigitalLoans(viewer)));
    }

    @PostMapping({"/library/login", "/library/register", "/library/logout", "/library/reset-password", "/library/recovery-code"})
    public ResponseEntity<Map<String, Object>> deprecatedLibraryAuth() {
        return rawJson(410, Map.of("error", "Tài khoản riêng của thư viện cũ đã bỏ; vui lòng đăng nhập bằng tài khoản trường tại /login."));
    }

    // --- 2. School-authenticated Digital Loans, Progress & Settings (ApiResponse wrapped) ---

    @GetMapping("/digital-loans")
    public ApiResponse<List<Map<String, Object>>> listMyDigitalLoans(Authentication auth) {
        return ApiResponse.ok(service.listMyDigitalLoans(academic.principal(auth)));
    }

    @PostMapping("/digital-loans")
    public ResponseEntity<ApiResponse<Map<String, Object>>> borrowDigitalBook(
            Authentication auth,
            @RequestBody Map<String, Object> body) {
        Integer postId = body.get("postId") instanceof Number n ? n.intValue() : null;
        Long bookId = body.get("bookId") instanceof Number n ? n.longValue() : null;
        Map<String, Object> loan = service.borrowDigitalBook(academic.principal(auth), postId, bookId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(loan));
    }

    @PostMapping("/digital-loans/{loanId}/return")
    public ApiResponse<Map<String, Object>> returnDigitalLoan(
            Authentication auth,
            @PathVariable long loanId) {
        return ApiResponse.ok(service.returnDigitalLoan(academic.principal(auth), loanId));
    }

    @GetMapping("/reading-progress/{targetKey}")
    public ApiResponse<Map<String, Object>> getReadingProgress(
            Authentication auth,
            @PathVariable String targetKey) {
        return ApiResponse.ok(service.getReadingProgress(academic.principal(auth), targetKey));
    }

    @PutMapping("/reading-progress/{targetKey}")
    public ApiResponse<Map<String, Object>> saveReadingProgress(
            Authentication auth,
            @PathVariable String targetKey,
            @RequestBody Map<String, Object> body) {
        Integer pageIndex = body.get("pageIndex") instanceof Number n ? n.intValue()
                : (body.get("page") instanceof Number n2 ? n2.intValue() : null);
        Integer totalPages = body.get("totalPages") instanceof Number n ? n.intValue() : null;
        String location = body.get("location") == null ? null : String.valueOf(body.get("location"));
        Double percent = body.get("percent") instanceof Number n ? n.doubleValue() : null;
        return ApiResponse.ok(service.saveReadingProgress(
                academic.principal(auth), targetKey, pageIndex, totalPages, location, percent));
    }

    @GetMapping("/settings")
    public ApiResponse<Map<String, Object>> getSettings() {
        return ApiResponse.ok(service.getSettings());
    }

    @PutMapping("/settings")
    public ApiResponse<Map<String, Object>> updateSettings(
            Authentication auth,
            @RequestBody Map<String, Object> body) {
        return ApiResponse.ok(service.updateSettings(academic.principal(auth), body));
    }

    @ExceptionHandler(DigitalLibraryException.class)
    public ResponseEntity<Map<String, Object>> handleDigitalLibraryException(
            DigitalLibraryException ex, HttpServletResponse response) {
        if (response != null) {
            if (response.isCommitted()) {
                return null;
            }
            response.resetBuffer();
        }
        return rawJson(ex.status(), Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(java.io.IOException.class)
    public ResponseEntity<Map<String, Object>> handleIoException(
            java.io.IOException ex, HttpServletResponse response) {
        if (vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler.isClientDisconnect(ex)
                || (response != null && response.isCommitted())) {
            return null;
        }
        if (response != null) {
            response.resetBuffer();
        }
        return rawJson(502, Map.of("error", "Nguồn tài liệu bên thứ ba đang gián đoạn. Vui lòng thử lại sau."));
    }

    private static ResponseEntity<Map<String, Object>> rawJson(int status, Map<String, Object> body) {
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header("X-Content-Type-Options", "nosniff")
                .body(body);
    }
}
