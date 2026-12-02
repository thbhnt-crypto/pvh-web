package vn.edu.thptphanvanhon.backend.modules.portal;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/portal")
class PortalController {

    private final SchoolPortalService school;
    private final PortalNewsCatalog news;
    private final PortalQuestions questions;

    PortalController(SchoolPortalService school, PortalNewsCatalog news, PortalQuestions questions) {
        this.school = school;
        this.news = news;
        this.questions = questions;
    }

    @GetMapping("/home")
    ResponseEntity<?> home() {
        return publicJson(school.home());
    }

    @GetMapping("/category")
    ResponseEntity<?> category(@RequestParam(name = "url", required = false) String url,
                               @RequestParam(name = "key", required = false) String key,
                               @RequestParam(name = "sx", required = false) String sort) {
        return publicJson(school.category(url, key, sort));
    }

    @GetMapping("/article")
    ResponseEntity<?> article(@RequestParam(name = "url", required = false) String url) {
        return publicJson(school.article(url));
    }

    @GetMapping("/search")
    ResponseEntity<?> search(@RequestParam(name = "q", required = false) String query) {
        return publicJson(school.search(query));
    }

    @GetMapping("/service")
    ResponseEntity<?> service(@RequestParam Map<String, String> parameters) {
        return publicJson(school.service(parameters.get("path"), parameters));
    }

    @GetMapping("/document")
    ResponseEntity<?> document(@RequestParam(name = "article", required = false) String article,
                               @RequestParam(name = "index", required = false) String index,
                               HttpServletRequest request) {
        var document = school.document(article, index);
        return binary(document.mime(), "private, max-age=180").body(head(request) ? null : document.content());
    }

    @GetMapping("/source-photo")
    ResponseEntity<?> sourcePhoto(@RequestParam(name = "article", required = false) String article,
                                  HttpServletRequest request) {
        var photo = school.sourcePhoto(article);
        if (photo == null) {
            return ResponseEntity.status(404).header(HttpHeaders.CACHE_CONTROL, "public, max-age=60").build();
        }
        String cacheControl = photo.source() != null && photo.source().startsWith("/api/v1/public/assets/")
                ? "no-store" : "public, max-age=180";
        return binary(photo.mime(), cacheControl)
                .header("x-image-source", headerAddress(photo.source())).header("x-article-source", headerAddress(photo.article()))
                .body(head(request) ? null : photo.content());
    }

    @GetMapping("/library-news")
    ResponseEntity<?> libraryNews() {
        return json(200, news.libraryNews());
    }

    @RequestMapping("/questions/challenge")
    ResponseEntity<?> challenge(HttpServletRequest request) {
        if (!"GET".equals(request.getMethod())) {
            throw new PortalFailure(405, "Thao tác không hợp lệ");
        }
        return json(200, questions.challenge(ClientIpResolver.resolve(request)));
    }

    @RequestMapping("/questions")
    ResponseEntity<?> questions(HttpServletRequest request) {
        if (!"POST".equals(request.getMethod())) {
            throw new PortalFailure(405, "Thao tác không hợp lệ");
        }
        return json(201, Map.of("id", questions.submit(request)));
    }

    @RequestMapping({"/home", "/category", "/article", "/search", "/service", "/document", "/source-photo", "/library-news"})
    ResponseEntity<String> wrongMethod() {
        return ResponseEntity.status(405).contentType(MediaType.TEXT_PLAIN).body("Method not allowed");
    }

    @ExceptionHandler(PortalFailure.class)
    ResponseEntity<?> portalFailure(PortalFailure failure) {
        return json(failure.status(), Map.of("error", failure.getMessage()));
    }

    @ExceptionHandler(java.io.IOException.class)
    ResponseEntity<?> ioFailure(java.io.IOException failure, jakarta.servlet.http.HttpServletResponse response) {
        if (vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler.isClientDisconnect(failure)
                || (response != null && response.isCommitted())) {
            return null;
        }
        if (response != null) {
            response.resetBuffer();
        }
        return json(502, Map.of("error", "Nguồn dữ liệu tạm thời chưa phản hồi"));
    }

    @ExceptionHandler(RuntimeException.class)
    ResponseEntity<?> unexpected(RuntimeException failure, jakarta.servlet.http.HttpServletResponse response) {
        if (vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler.isClientDisconnect(failure)
                || (response != null && response.isCommitted())) {
            return null;
        }
        if (response != null) {
            response.resetBuffer();
        }
        return json(502, Map.of("error", "Nguồn dữ liệu tạm thời chưa phản hồi"));
    }

    private ResponseEntity<?> publicJson(Map<String, Object> payload) {
        return json(200, PortalJson.publicView(payload, news::hiddenUrls));
    }

    private static boolean head(HttpServletRequest request) {
        return "HEAD".equals(request.getMethod());
    }

    private static ResponseEntity.BodyBuilder binary(String mime, String cacheControl) {
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(mime))
                .header(HttpHeaders.CACHE_CONTROL, cacheControl).header("X-Content-Type-Options", "nosniff");
    }

    private static ResponseEntity<?> json(int status, Object body) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.CACHE_CONTROL, "no-store").header("X-Content-Type-Options", "nosniff").body(body);
    }

    private static String headerAddress(String url) {
        return url.replace("%", "%25").replace("[", "%5B").replace("]", "%5D");
    }
}
