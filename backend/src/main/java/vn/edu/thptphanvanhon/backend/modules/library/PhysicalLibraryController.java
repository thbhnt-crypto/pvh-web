package vn.edu.thptphanvanhon.backend.modules.library;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/library")
@RequiredArgsConstructor
public class PhysicalLibraryController {

    private final PhysicalLibraryService service;
    private final AcademicAccess academic;

    // --- 3.1 Physical Book Titles & Copies ---

    @GetMapping("/physical/titles")
    public ApiResponse<List<Map<String, Object>>> listTitles(
            Authentication auth,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Integer grade,
            @RequestParam(required = false) String subjectId,
            @RequestParam(required = false) Boolean availableOnly,
            @RequestParam(required = false) Boolean includeDeleted,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        UserPrincipal viewer = (auth != null && auth.getPrincipal() instanceof UserPrincipal p) ? p : null;
        return service.listTitles(viewer, q, category, grade, subjectId, availableOnly, includeDeleted, page, size);
    }

    @GetMapping("/physical/titles/{titleId}")
    public ApiResponse<Map<String, Object>> getTitleDetail(
            Authentication auth,
            @PathVariable @Positive long titleId) {
        UserPrincipal viewer = (auth != null && auth.getPrincipal() instanceof UserPrincipal p) ? p : null;
        return ApiResponse.ok(service.getTitleDetail(viewer, titleId));
    }

    @PostMapping("/physical/titles")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createTitle(
            Authentication auth,
            @RequestBody Map<String, Object> body) {
        Map<String, Object> created = service.createTitle(academic.principal(auth), body);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @PutMapping("/physical/titles/{titleId}")
    public ApiResponse<Map<String, Object>> updateTitle(
            Authentication auth,
            @PathVariable @Positive long titleId,
            @RequestBody Map<String, Object> body) {
        return ApiResponse.ok(service.updateTitle(academic.principal(auth), titleId, body));
    }

    @DeleteMapping("/physical/titles/{titleId}")
    public ResponseEntity<Void> deleteTitle(
            Authentication auth,
            @PathVariable @Positive long titleId) {
        service.softDeleteTitle(academic.principal(auth), titleId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/physical/titles/{titleId}/copies")
    public ResponseEntity<ApiResponse<Map<String, Object>>> addCopies(
            Authentication auth,
            @PathVariable @Positive long titleId,
            @RequestBody Map<String, Object> body) {
        Map<String, Object> updated = service.addCopies(academic.principal(auth), titleId, body);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(updated));
    }

    @PutMapping("/physical/copies/{copyId}")
    public ApiResponse<Map<String, Object>> updateCopy(
            Authentication auth,
            @PathVariable @Positive long copyId,
            @RequestBody Map<String, Object> body) {
        return ApiResponse.ok(service.updateCopy(academic.principal(auth), copyId, body));
    }

    // --- 3.2 Library Cards & "My Card & Books" Overview ---

    @GetMapping("/me/overview")
    public ApiResponse<Map<String, Object>> getMyOverview(Authentication auth) {
        return ApiResponse.ok(service.getMyOverview(academic.principal(auth)));
    }

    @GetMapping("/cards")
    public ApiResponse<List<Map<String, Object>>> listCards(
            Authentication auth,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String cardType,
            @RequestParam(required = false) Long classId,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.listCards(academic.principal(auth), q, status, cardType, classId, page, size);
    }

    @GetMapping("/cards/{cardId}")
    public ApiResponse<Map<String, Object>> getCardDetail(
            Authentication auth,
            @PathVariable @Positive long cardId) {
        return ApiResponse.ok(service.getCardDetail(academic.principal(auth), cardId));
    }

    @PostMapping("/cards")
    public ResponseEntity<ApiResponse<Map<String, Object>>> issueCard(
            Authentication auth,
            @RequestBody Map<String, Object> body) {
        Map<String, Object> card = service.issueCard(academic.principal(auth), body);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(card));
    }

    @PostMapping("/cards/{cardId}/renew")
    public ApiResponse<Map<String, Object>> renewCard(
            Authentication auth,
            @PathVariable @Positive long cardId) {
        return ApiResponse.ok(service.renewCard(academic.principal(auth), cardId));
    }

    @PostMapping("/cards/{cardId}/lock")
    public ApiResponse<Map<String, Object>> lockCard(
            Authentication auth,
            @PathVariable @Positive long cardId,
            @RequestBody(required = false) Map<String, Object> body) {
        String reason = body == null || body.get("reason") == null ? null : String.valueOf(body.get("reason"));
        return ApiResponse.ok(service.lockCard(academic.principal(auth), cardId, reason));
    }

    @PostMapping("/cards/{cardId}/unlock")
    public ApiResponse<Map<String, Object>> unlockCard(
            Authentication auth,
            @PathVariable @Positive long cardId) {
        return ApiResponse.ok(service.unlockCard(academic.principal(auth), cardId));
    }

    @PostMapping("/cards/{cardId}/reissue")
    public ResponseEntity<ApiResponse<Map<String, Object>>> reissueCard(
            Authentication auth,
            @PathVariable @Positive long cardId,
            @RequestBody(required = false) Map<String, Object> body) {
        String reason = body == null || body.get("reason") == null ? null : String.valueOf(body.get("reason"));
        Map<String, Object> newCard = service.reissueCard(academic.principal(auth), cardId, reason);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(newCard));
    }

    // --- 3.3 Loan Requests, Circulation Desk & Maintenance ---

    @PostMapping("/loan-requests")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createLoanRequest(
            Authentication auth,
            @RequestBody Map<String, Object> body) {
        long titleId = body.get("titleId") instanceof Number n ? n.longValue() : 0L;
        String notes = body.get("notes") == null ? null : String.valueOf(body.get("notes"));
        Map<String, Object> created = service.createLoanRequest(academic.principal(auth), titleId, notes);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(created));
    }

    @PostMapping("/loan-requests/{requestId}/cancel")
    public ApiResponse<Map<String, Object>> cancelLoanRequest(
            Authentication auth,
            @PathVariable @Positive long requestId) {
        return ApiResponse.ok(service.cancelLoanRequest(academic.principal(auth), requestId));
    }

    @GetMapping("/loan-requests")
    public ApiResponse<List<Map<String, Object>>> listLoanRequests(
            Authentication auth,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.listLoanRequests(academic.principal(auth), status, q, page, size);
    }

    @PutMapping("/loan-requests/{requestId}/review")
    public ApiResponse<Map<String, Object>> reviewLoanRequest(
            Authentication auth,
            @PathVariable @Positive long requestId,
            @RequestBody Map<String, Object> body) {
        String action = body.get("action") == null ? "" : String.valueOf(body.get("action"));
        String notes = body.get("notes") == null ? null : String.valueOf(body.get("notes"));
        return ApiResponse.ok(service.reviewLoanRequest(academic.principal(auth), requestId, action, notes));
    }

    @PostMapping("/circulation/checkout")
    public ResponseEntity<ApiResponse<Map<String, Object>>> checkout(
            Authentication auth,
            @RequestBody Map<String, Object> body) {
        String cardNo = body.get("cardNo") == null ? null : String.valueOf(body.get("cardNo"));
        String barcode = body.get("barcode") == null ? null : String.valueOf(body.get("barcode"));
        Long requestId = body.get("requestId") instanceof Number n ? n.longValue() : null;
        Instant borrowedAt = parseOptionalTimestamp(body.get("borrowedAt"));
        Map<String, Object> loan = service.checkoutAtDesk(academic.principal(auth), cardNo, barcode, requestId, borrowedAt);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(loan));
    }

    @PostMapping("/circulation/return")
    public ApiResponse<Map<String, Object>> returnBook(
            Authentication auth,
            @RequestBody Map<String, Object> body) {
        String barcode = body.get("barcode") == null ? null : String.valueOf(body.get("barcode"));
        Long loanId = body.get("loanId") instanceof Number n ? n.longValue() : null;
        String returnCondition = body.get("returnCondition") == null ? null : String.valueOf(body.get("returnCondition"));
        Instant returnedAt = parseOptionalTimestamp(body.get("returnedAt"));
        String notes = body.get("notes") == null ? null : String.valueOf(body.get("notes"));
        return ApiResponse.ok(service.returnAtDesk(academic.principal(auth), barcode, loanId, returnCondition, returnedAt, notes));
    }

    @PostMapping("/loans/{loanId}/renew")
    public ApiResponse<Map<String, Object>> renewLoan(
            Authentication auth,
            @PathVariable @Positive long loanId) {
        return ApiResponse.ok(service.renewLoan(academic.principal(auth), loanId));
    }

    @PostMapping("/loans/{loanId}/report-lost")
    public ApiResponse<Map<String, Object>> reportLost(
            Authentication auth,
            @PathVariable @Positive long loanId,
            @RequestBody(required = false) Map<String, Object> body) {
        String notes = body == null || body.get("notes") == null ? null : String.valueOf(body.get("notes"));
        return ApiResponse.ok(service.reportLost(academic.principal(auth), loanId, notes));
    }

    @GetMapping("/loans")
    public ApiResponse<List<Map<String, Object>>> listLoans(
            Authentication auth,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean overdueOnly,
            @RequestParam(required = false) String cardNo,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) Long studentId,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") @PositiveOrZero int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.listLoans(academic.principal(auth), status, overdueOnly, cardNo, userId, studentId, q, page, size);
    }

    @GetMapping("/admin/dashboard")
    public ApiResponse<Map<String, Object>> adminDashboard(Authentication auth) {
        return ApiResponse.ok(service.getAdminDashboard(academic.principal(auth)));
    }

    @PostMapping("/maintenance/run-daily")
    public ApiResponse<Map<String, Object>> runDailyMaintenance(Authentication auth) {
        UserPrincipal viewer = academic.principal(auth);
        // Kiểm quyền thủ thư / BGH trước khi chạy
        service.getAdminDashboard(viewer);
        return ApiResponse.ok(service.runDailyMaintenance());
    }

    private static Instant parseOptionalTimestamp(Object val) {
        if (val == null) return null;
        String s = String.valueOf(val).trim();
        if (s.isEmpty()) return null;
        if (s.length() == 10) {
            return LocalDate.parse(s).atStartOfDay(PhysicalLibraryService.VN_ZONE).plusHours(8).toInstant();
        }
        return Instant.parse(s);
    }
}
