package vn.edu.thptphanvanhon.backend.modules.parentmeeting;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.parentmeeting.ParentMeetingDtos.*;

@RestController
@RequestMapping("/api/v1/parent-meetings")
@RequiredArgsConstructor
public class ParentMeetingController {
    private final ParentMeetingService service;
    private final AcademicAccess access;

    @GetMapping
    public ApiResponse<ParentMeetingListData> listMeetings(
            @RequestParam(required = false) Long yearId,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) String phase,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth) {
        var res = service.listMeetings(yearId, classId, phase, status, page, size, access.principal(auth));
        return ApiResponse.ok(res.data(), res.meta());
    }

    @GetMapping("/{id}")
    public ApiResponse<ParentMeetingDto> getMeeting(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.getMeetingDetail(id, access.principal(auth)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ParentMeetingDto> createMeeting(
            @RequestBody CreateParentMeetingRequest req,
            Authentication auth) {
        return ApiResponse.created(service.createMeeting(req, access.principal(auth)));
    }

    @PostMapping("/{id}/send-invitations")
    public ApiResponse<SendInvitationsResultDto> sendInvitations(@PathVariable Long id, Authentication auth) {
        return ApiResponse.ok(service.sendInvitations(id, access.principal(auth)));
    }

    @PutMapping("/{id}/rsvp")
    public ApiResponse<MeetingParticipantDto> submitRsvp(
            @PathVariable Long id,
            @RequestBody SubmitRsvpRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.submitRsvp(id, req, access.principal(auth)));
    }

    @PutMapping("/{id}/attendance")
    public ApiResponse<ParentMeetingDto> saveAttendance(
            @PathVariable Long id,
            @RequestBody UpdateAttendanceRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.saveAttendance(id, req, access.principal(auth)));
    }

    @PutMapping("/{id}/minutes")
    public ApiResponse<ParentMeetingDto> saveMinutes(
            @PathVariable Long id,
            @RequestBody SaveMinutesRequest req,
            Authentication auth) {
        return ApiResponse.ok(service.saveMinutes(id, req, access.principal(auth)));
    }
}
