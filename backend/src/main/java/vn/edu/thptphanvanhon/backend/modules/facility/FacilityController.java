package vn.edu.thptphanvanhon.backend.modules.facility;

import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.facility.FacilityDtos.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/facilities")
@RequiredArgsConstructor
public class FacilityController {
    private final FacilityService service;
    private final AcademicAccess access;

    @GetMapping("/rooms")
    public ApiResponse<List<RoomSummaryDto>> listRooms(Authentication auth) {
        return ApiResponse.ok(service.listRooms(access.principal(auth)));
    }

    @GetMapping("/assets")
    public ApiResponse<List<FacilityAssetDto>> listAssets(
            @RequestParam(required = false) Long roomId,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String conditionStatus,
            @RequestParam(required = false) Boolean bookable,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "30") int size,
            Authentication auth) {
        var result = service.listAssets(roomId, category, conditionStatus, bookable, search, page, size, access.principal(auth));
        return ApiResponse.ok(result.items(), result.meta());
    }

    @PostMapping("/assets")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<FacilityAssetDto> createAsset(@RequestBody CreateAssetRequest req, Authentication auth) {
        return ApiResponse.created(service.createAsset(req, access.principal(auth)));
    }

    @PutMapping("/assets/{id}")
    public ApiResponse<FacilityAssetDto> updateAsset(
            @PathVariable Long id,
            @RequestBody UpdateAssetRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.updateAsset(id, req, access.principal(auth)));
    }

    @GetMapping("/bookings")
    public ApiResponse<List<FacilityBookingDto>> listBookings(
            @RequestParam(required = false) Long roomId,
            @RequestParam(required = false) Long assetId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean mine,
            Authentication auth) {
        return ApiResponse.ok(service.listBookings(roomId, assetId, fromDate, toDate, status, mine, access.principal(auth)));
    }

    @PostMapping("/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<FacilityBookingDto> createBooking(@RequestBody CreateBookingRequest req, Authentication auth) {
        return ApiResponse.created(service.createBooking(req, access.principal(auth)));
    }

    @PostMapping("/bookings/{id}/cancel")
    public ApiResponse<FacilityBookingDto> cancelBooking(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.cancelBooking(id, access.principal(auth)));
    }

    @GetMapping("/maintenance")
    public ApiResponse<List<MaintenanceTicketDto>> listMaintenance(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Long roomId,
            Authentication auth) {
        return ApiResponse.ok(service.listMaintenance(status, priority, roomId, access.principal(auth)));
    }

    @PostMapping("/maintenance")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MaintenanceTicketDto> createMaintenance(
            @RequestBody CreateMaintenanceRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createMaintenance(req, access.principal(auth)));
    }

    @PutMapping("/maintenance/{id}/assign")
    public ApiResponse<MaintenanceTicketDto> assignMaintenance(
            @PathVariable Long id,
            @RequestBody AssignMaintenanceRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.assignMaintenance(id, req, access.principal(auth)));
    }

    @PutMapping("/maintenance/{id}/complete")
    public ApiResponse<MaintenanceTicketDto> completeMaintenance(
            @PathVariable Long id,
            @RequestBody(required = false) CompleteMaintenanceRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.completeMaintenance(id, req, access.principal(auth)));
    }

    @GetMapping("/inventories")
    public ApiResponse<List<InventorySummaryDto>> listInventories(
            @RequestParam(required = false) Long academicYearId,
            Authentication auth) {
        return ApiResponse.ok(service.listInventories(academicYearId, access.principal(auth)));
    }

    @PostMapping("/inventories")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<InventoryDetailDto> createInventory(
            @RequestBody(required = false) CreateInventoryRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createInventory(req, access.principal(auth)));
    }

    @GetMapping("/inventories/{id}")
    public ApiResponse<InventoryDetailDto> getInventoryDetail(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.getInventoryDetail(id, access.principal(auth)));
    }

    @PutMapping("/inventories/{id}/items")
    public ApiResponse<InventoryDetailDto> updateInventoryItems(
            @PathVariable Long id,
            @RequestBody UpdateInventoryItemsRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.updateInventoryItems(id, req, access.principal(auth)));
    }

    @PostMapping("/inventories/{id}/complete")
    public ApiResponse<InventoryDetailDto> completeInventory(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.completeInventory(id, access.principal(auth)));
    }

    @GetMapping("/stats")
    public ApiResponse<FacilityStatsDto> getStats(Authentication auth) {
        return ApiResponse.ok(service.getStats(access.principal(auth)));
    }
}
