package vn.edu.thptphanvanhon.backend.modules.notification.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.notification.dto.MultichannelNotificationDtos.*;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MultichannelNotificationService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class MultichannelNotificationController {
    private final MultichannelNotificationService service;
    private final AcademicAccess access;

    @GetMapping("/preferences")
    public ApiResponse<NotificationPreferenceDto> getPreferences(Authentication auth) {
        return ApiResponse.ok(service.getPreferences(access.principal(auth)));
    }

    @PutMapping("/preferences")
    public ApiResponse<NotificationPreferenceDto> updatePreferences(
            @RequestBody(required = false) UpdateNotificationPreferenceRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.updatePreferences(req, access.principal(auth)));
    }

    @GetMapping("/deliveries")
    public ApiResponse<List<DeliveryDto>> listDeliveries(
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) String channel,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long studentId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        var result = service.listDeliveries(eventType, channel, status, studentId, page, size, access.principal(auth));
        return ApiResponse.ok(result.items(), result.meta());
    }

    @PostMapping("/deliveries/{id}/read")
    public ApiResponse<DeliveryDto> markRead(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.markDeliveryRead(id, access.principal(auth)));
    }

    @PostMapping("/dispatch-events")
    public ApiResponse<DispatchResultDto> dispatchEvents(
            @RequestBody(required = false) DispatchEventsRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.dispatchSchoolEvents(req, access.principal(auth)));
    }

    @GetMapping("/stats")
    public ApiResponse<NotificationStatsDto> stats(
            @RequestParam(required = false) Long classId,
            Authentication auth) {
        return ApiResponse.ok(service.getStats(classId, access.principal(auth)));
    }
}
