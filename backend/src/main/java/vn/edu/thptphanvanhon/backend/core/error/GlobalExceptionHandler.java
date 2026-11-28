package vn.edu.thptphanvanhon.backend.core.error;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.io.EOFException;
import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Centralized exception handler producing RFC 7807 Problem Details for HTTP APIs.
 * Complies strictly with M02 shared error contract.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(AsyncRequestNotUsableException.class)
    public void handleClientAbort() {
        // Trình duyệt hủy tải ảnh/tệp giữa chừng (broken pipe): kết thúc êm, không ghi ProblemDetail đè lên stream.
    }

    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    public ResponseEntity<ProblemDetail> handleNotAcceptable(HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_ACCEPTABLE, "Định dạng phản hồi không được hỗ trợ");
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/not-acceptable"));
        problem.setTitle("NOT_ACCEPTABLE");
        problem.setProperty("code", "NOT_ACCEPTABLE");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.NOT_ACCEPTABLE, problem, response);
    }

    @ExceptionHandler(AppException.class)
    public ResponseEntity<ProblemDetail> handleAppException(AppException ex) {
        return handleAppException(ex, null);
    }

    public ResponseEntity<ProblemDetail> handleAppException(AppException ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(ex.getStatus(), ex.getMessage());
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/" + ex.getErrorCode().toLowerCase(Locale.ROOT)));
        problem.setTitle(ex.getErrorCode());
        problem.setProperty("timestamp", Instant.now());
        problem.setProperty("code", ex.getErrorCode());
        return problemResponse(ex.getStatus(), problem, response);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ProblemDetail> handleValidationException(MethodArgumentNotValidException ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Dữ liệu yêu cầu không hợp lệ");
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/validation-error"));
        problem.setTitle("VALIDATION_ERROR");
        problem.setProperty("code", "VALIDATION_ERROR");
        problem.setProperty("timestamp", Instant.now());

        Map<String, List<String>> errors = new HashMap<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            errors.computeIfAbsent(fieldError.getField(), k -> new ArrayList<>())
                    .add(fieldError.getDefaultMessage());
        }
        problem.setProperty("errors", errors);
        return problemResponse(HttpStatus.BAD_REQUEST, problem, response);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ProblemDetail> handleAccessDenied(AccessDeniedException ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN,
                "Bạn không có quyền thực hiện thao tác này");
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/forbidden"));
        problem.setTitle("FORBIDDEN");
        problem.setProperty("code", "FORBIDDEN");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.FORBIDDEN, problem, response);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ProblemDetail> handleAuthenticationException(AuthenticationException ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED,
                "Yêu cầu xác thực tài khoản");
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/unauthorized"));
        problem.setTitle("UNAUTHORIZED");
        problem.setProperty("code", "UNAUTHORIZED");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.UNAUTHORIZED, problem, response);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ProblemDetail> handleIllegalArgument(IllegalArgumentException ex) {
        return handleIllegalArgument(ex, null);
    }

    public ResponseEntity<ProblemDetail> handleIllegalArgument(IllegalArgumentException ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/bad-request"));
        problem.setTitle("BAD_REQUEST");
        problem.setProperty("code", "BAD_REQUEST");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.BAD_REQUEST, problem, response);
    }

    @ExceptionHandler({org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
            org.springframework.web.bind.MissingServletRequestParameterException.class,
            org.springframework.http.converter.HttpMessageNotReadableException.class,
            org.springframework.web.method.annotation.HandlerMethodValidationException.class})
    public ResponseEntity<ProblemDetail> handleMalformedRequest(Exception ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Tham số hoặc nội dung yêu cầu không hợp lệ");
        problem.setTitle("BAD_REQUEST");
        problem.setProperty("code", "BAD_REQUEST");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.BAD_REQUEST, problem, response);
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<ProblemDetail> handleOversizedUpload(Exception ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONTENT_TOO_LARGE, "Tệp vượt quá dung lượng cho phép");
        problem.setTitle("PAYLOAD_TOO_LARGE");
        problem.setProperty("code", "PAYLOAD_TOO_LARGE");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.CONTENT_TOO_LARGE, problem, response);
    }

    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    public ResponseEntity<ProblemDetail> handleNotFound(HttpServletResponse response) {
        return handleAppException(new AppException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Không tìm thấy đường dẫn yêu cầu"), response);
    }

    @ExceptionHandler({DataIntegrityViolationException.class,
            ObjectOptimisticLockingFailureException.class,
            PessimisticLockingFailureException.class})
    public ResponseEntity<ProblemDetail> handleConflict(Exception ex, HttpServletResponse response) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
                "Dữ liệu trùng lặp hoặc đã được thay đổi. Vui lòng tải lại và kiểm tra.");
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/data-conflict"));
        problem.setTitle("DATA_CONFLICT");
        problem.setProperty("code", "DATA_CONFLICT");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.CONFLICT, problem, response);
    }

    public ResponseEntity<ProblemDetail> handleGenericException(Exception ex) {
        return handleGenericException(ex, null, null);
    }

    public ResponseEntity<ProblemDetail> handleGenericException(Exception ex, HttpServletResponse response) {
        return handleGenericException(ex, null, response);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> handleGenericException(
            Exception ex, HttpServletRequest request, HttpServletResponse response) {
        if (isClientDisconnect(ex) || (response != null && response.isCommitted())) {
            return null;
        }
        String method = request != null ? request.getMethod() : "?";
        String path = request != null ? request.getRequestURI() : "?";
        log.error("Unhandled exception [{}] on {} {} -> 500 INTERNAL_SERVER_ERROR",
                ex.getClass().getName(), method, path, ex);
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
                "An unexpected server error occurred");
        problem.setType(URI.create("https://thpt-phanvanhon.edu.vn/errors/internal-error"));
        problem.setTitle("INTERNAL_SERVER_ERROR");
        problem.setProperty("code", "INTERNAL_SERVER_ERROR");
        problem.setProperty("timestamp", Instant.now());
        return problemResponse(HttpStatus.INTERNAL_SERVER_ERROR, problem, response);
    }

    private static ResponseEntity<ProblemDetail> problemResponse(
            HttpStatus status, ProblemDetail problem, HttpServletResponse response) {
        if (response != null) {
            if (response.isCommitted()) {
                return null;
            }
            response.resetBuffer();
            response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        }
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problem);
    }

    public static boolean isClientDisconnect(Throwable ex) {
        for (Throwable cur = ex; cur != null; cur = cur.getCause()) {
            if (cur instanceof AsyncRequestNotUsableException || cur instanceof EOFException) {
                return true;
            }
            String cls = cur.getClass().getName();
            if (cls.contains("ClientAbortException")) {
                return true;
            }
            String msg = cur.getMessage();
            if (msg != null) {
                String lower = msg.toLowerCase(Locale.ROOT);
                if (lower.contains("broken pipe")
                        || lower.contains("connection reset by peer")
                        || lower.contains("aborted by the software in your host machine")) {
                    return true;
                }
            }
        }
        return false;
    }
}
