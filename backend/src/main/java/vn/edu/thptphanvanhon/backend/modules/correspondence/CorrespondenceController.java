package vn.edu.thptphanvanhon.backend.modules.correspondence;

import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.correspondence.CorrespondenceDtos.*;

import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CorrespondenceController {
    private final CorrespondenceService service;
    private final AcademicAccess access;

    @GetMapping("/correspondence")
    public ApiResponse<CorrespondenceListData> listDocuments(
            @RequestParam(required = false) String direction,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean overdueOnly,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        var res = service.listDocuments(direction, status, overdueOnly, q, page, size, access.principal(auth));
        return ApiResponse.ok(res.data(), res.meta());
    }

    @GetMapping("/correspondence/{id}")
    public ApiResponse<CorrespondenceDocDto> getDocument(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.getDocument(id, access.principal(auth)));
    }

    @PostMapping("/correspondence")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CorrespondenceDocDto> createDocument(
            @RequestBody CreateCorrespondenceRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createDocument(req, access.principal(auth)));
    }

    @PutMapping("/correspondence/{id}/assign")
    public ApiResponse<CorrespondenceDocDto> assignDocument(
            @PathVariable Long id,
            @RequestBody AssignCorrespondenceRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.assignDocument(id, req, access.principal(auth)));
    }

    @PutMapping("/correspondence/{id}/complete")
    public ApiResponse<CorrespondenceDocDto> completeDocument(
            @PathVariable Long id,
            @RequestBody(required = false) CompleteCorrespondenceRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.completeDocument(id, req, access.principal(auth)));
    }

    @GetMapping("/work-calendar")
    public ApiResponse<WorkCalendarListData> listCalendar(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate weekStart,
            @RequestParam(required = false) String scope,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        var res = service.listCalendar(weekStart, scope, page, size, access.principal(auth));
        return ApiResponse.ok(res.data(), res.meta());
    }

    @PostMapping("/work-calendar")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<WorkCalendarEventDto> createCalendarEvent(
            @RequestBody UpsertWorkCalendarRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createCalendarEvent(req, access.principal(auth)));
    }

    @PutMapping("/work-calendar/{id}")
    public ApiResponse<WorkCalendarEventDto> updateCalendarEvent(
            @PathVariable Long id,
            @RequestBody UpsertWorkCalendarRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.updateCalendarEvent(id, req, access.principal(auth)));
    }

    @DeleteMapping("/work-calendar/{id}")
    public ApiResponse<Map<String, Boolean>> deleteCalendarEvent(
            @PathVariable Long id,
            @RequestParam(required = false) Long version,
            Authentication auth) {
        service.deleteCalendarEvent(id, version, access.principal(auth));
        return ApiResponse.ok(Map.of("deleted", true));
    }
}
