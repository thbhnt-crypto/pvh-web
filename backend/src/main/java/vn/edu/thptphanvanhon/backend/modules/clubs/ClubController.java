package vn.edu.thptphanvanhon.backend.modules.clubs;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/clubs")
@RequiredArgsConstructor
class ClubController {
    private final ClubService service;
    private final AcademicAccess access;

    @GetMapping
    Map<String,Object> list(@RequestParam(required=false) Long yearId,@RequestParam(required=false) String status,
            @RequestParam(required=false) String q,@RequestParam(defaultValue="1") int page,
            @RequestParam(defaultValue="20") int size,Authentication auth) {
        var result=service.list(yearId,status,q,page,size,access.principal(auth));
        var meta=result.meta();
        return Map.of("success",true,"data",result.body(),"meta",Map.of("page",page,"size",size,
                "totalItems",meta.getTotalElements(),"totalPages",meta.getTotalPages()));
    }
    @PostMapping
    ApiResponse<ClubService.Club> create(@RequestBody ClubService.ClubInput input,Authentication auth) {
        return ApiResponse.ok(service.create(input,access.principal(auth)));
    }
    @PutMapping("/{id}")
    ApiResponse<ClubService.Club> update(@PathVariable long id,@RequestBody ClubService.ClubInput input,Authentication auth) {
        return ApiResponse.ok(service.update(id,input,access.principal(auth)));
    }
    @GetMapping("/{id}")
    ApiResponse<ClubService.Detail> detail(@PathVariable long id,Authentication auth) {
        return ApiResponse.ok(service.detail(id,access.principal(auth)));
    }
    @PutMapping("/{id}/membership")
    ApiResponse<ClubService.Club> membership(@PathVariable long id,@RequestBody ClubService.Join input,Authentication auth) {
        return ApiResponse.ok(service.membership(id,input.joined(),access.principal(auth)));
    }
    @PostMapping("/{id}/meetings")
    ApiResponse<ClubService.Meeting> meeting(@PathVariable long id,@RequestBody ClubService.MeetingInput input,Authentication auth) {
        return ApiResponse.ok(service.meeting(id,input,access.principal(auth)));
    }
    @GetMapping("/{id}/meetings/{meetingId}/attendance")
    ApiResponse<ClubService.Attendance> attendance(@PathVariable long id,@PathVariable long meetingId,Authentication auth) {
        return ApiResponse.ok(service.attendance(id,meetingId,access.principal(auth)));
    }
    @PutMapping("/{id}/meetings/{meetingId}/attendance")
    ApiResponse<ClubService.Attendance> attendance(@PathVariable long id,@PathVariable long meetingId,
            @RequestBody ClubService.AttendanceInput input,Authentication auth) {
        return ApiResponse.ok(service.takeAttendance(id,meetingId,input,access.principal(auth)));
    }
    @GetMapping("/classes/{classId}/memberships")
    ApiResponse<List<ClubService.PupilClubs>> classClubs(@PathVariable long classId,Authentication auth) {
        return ApiResponse.ok(service.classClubs(classId,access.principal(auth)));
    }
}
