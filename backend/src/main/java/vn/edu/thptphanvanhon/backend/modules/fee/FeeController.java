package vn.edu.thptphanvanhon.backend.modules.fee;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.fee.FeeDtos.*;
import vn.edu.thptphanvanhon.backend.modules.notification.dto.MultichannelNotificationDtos.DispatchResultDto;

import java.util.List;

@RestController
@RequestMapping("/api/v1/fees")
@RequiredArgsConstructor
public class FeeController {
    private final FeeService service;
    private final AcademicAccess access;

    @GetMapping("/categories")
    public ApiResponse<List<FeeCategoryDto>> listCategories(
            @RequestParam(required = false) Long academicYearId,
            Authentication auth) {
        return ApiResponse.ok(service.listCategories(academicYearId, access.principal(auth)));
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<FeeCategoryDto> createCategory(
            @RequestBody CreateFeeCategoryRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createCategory(req, access.principal(auth)));
    }

    @PutMapping("/categories/{id}")
    public ApiResponse<FeeCategoryDto> updateCategory(
            @PathVariable Long id,
            @RequestBody UpdateFeeCategoryRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.updateCategory(id, req, access.principal(auth)));
    }

    @GetMapping("/exemptions")
    public ApiResponse<List<FeeExemptionDto>> listExemptions(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long classId,
            Authentication auth) {
        return ApiResponse.ok(service.listExemptions(academicYearId, classId, access.principal(auth)));
    }

    @PutMapping("/exemptions")
    public ApiResponse<FeeExemptionDto> upsertExemption(
            @RequestBody UpsertFeeExemptionRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.upsertExemption(req, access.principal(auth)));
    }

    @PostMapping("/invoices/generate")
    public ApiResponse<GenerateInvoicesResultDto> generateInvoices(
            @RequestBody(required = false) GenerateInvoicesRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.generateInvoices(req, access.principal(auth)));
    }

    @GetMapping("/invoices")
    public ApiResponse<List<FeeInvoiceDto>> listInvoices(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "30") int size,
            Authentication auth) {
        var result = service.listInvoices(academicYearId, classId, status, search, page, size, access.principal(auth));
        return ApiResponse.ok(result.items(), result.meta());
    }

    @GetMapping("/invoices/{invoiceId}")
    public ApiResponse<FeeInvoiceDto> getInvoiceDetail(@PathVariable Long invoiceId, Authentication auth) {
        return ApiResponse.ok(service.getInvoiceDetail(invoiceId, access.principal(auth)));
    }

    @PostMapping("/invoices/{invoiceId}/record-payment")
    public ApiResponse<FeeInvoiceDto> recordPayment(
            @PathVariable Long invoiceId,
            @RequestBody RecordPaymentRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.recordPayment(invoiceId, req, access.principal(auth)));
    }

    @GetMapping(value = "/invoices/{invoiceId}/receipt", produces = MediaType.TEXT_HTML_VALUE + ";charset=UTF-8")
    public ResponseEntity<String> getReceipt(@PathVariable Long invoiceId, Authentication auth) {
        String html = service.renderReceiptHtml(invoiceId, access.principal(auth));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/html; charset=UTF-8"))
                .body(html);
    }

    @GetMapping("/classes/{classId}/debt")
    public ApiResponse<ClassDebtSummaryDto> getClassDebt(
            @PathVariable Long classId,
            @RequestParam(required = false) Long academicYearId,
            Authentication auth) {
        return ApiResponse.ok(service.getClassDebt(classId, academicYearId, access.principal(auth)));
    }

    @GetMapping("/stats")
    public ApiResponse<FeeStatsDto> getStats(
            @RequestParam(required = false) Long academicYearId,
            Authentication auth) {
        return ApiResponse.ok(service.getStats(academicYearId, access.principal(auth)));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportExcel(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long classId,
            Authentication auth) {
        return service.exportExcel(academicYearId, classId, access.principal(auth));
    }

    @GetMapping("/me")
    public ApiResponse<MyFeesResponse> getMyFees(
            @RequestParam(required = false) Long academicYearId,
            @RequestParam(required = false) Long studentId,
            Authentication auth) {
        return ApiResponse.ok(service.getMyFees(academicYearId, studentId, access.principal(auth)));
    }

    @PostMapping("/invoices/{invoiceId}/remind")
    public ApiResponse<DispatchResultDto> remindInvoice(@PathVariable Long invoiceId, Authentication auth) {
        return ApiResponse.ok(service.remindInvoice(invoiceId, access.principal(auth)));
    }
}
