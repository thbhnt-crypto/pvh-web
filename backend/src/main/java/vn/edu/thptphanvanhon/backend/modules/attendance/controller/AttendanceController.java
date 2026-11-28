package vn.edu.thptphanvanhon.backend.modules.attendance.controller;
import lombok.RequiredArgsConstructor;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.Page;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService;
import vn.edu.thptphanvanhon.backend.modules.attendance.dto.AttendanceDtos.*;
import java.time.LocalDate;
import java.util.List;

@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class AttendanceController {
    private final AttendanceService service;
    private final AcademicAccess access;
    private UserPrincipal p(Authentication a) { return access.principal(a); }
    private <T> ApiResponse<List<T>> page(Page<T> data) { return ApiResponse.ok(data.getContent(),new PageMeta(data.getNumber()+1,data.getSize(),data.getTotalElements(),data.getTotalPages())); }
    @PostMapping("/attendance-sessions") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<SessionDto> create(@Valid @RequestBody SessionInput input,Authentication a) { return ApiResponse.created(service.createSession(input,p(a))); }
    @GetMapping("/attendance-sessions") public ApiResponse<List<SessionDto>> sessions(@RequestParam(required=false) Long classId,@RequestParam(required=false) LocalDate sessionDate,
        @RequestParam(required=false) String sessionType,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.sessions(classId,sessionDate,sessionType,page,size,p(a))); }
    @GetMapping("/attendance-sessions/{id}") public ApiResponse<SessionDto> session(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.session(id,p(a))); }
    @PutMapping("/attendance-sessions/{id}/batch-save") public ApiResponse<SessionDto> save(@PathVariable Long id,@Valid @RequestBody BatchInput input,Authentication a) { return ApiResponse.ok(service.saveBatch(id,input,p(a))); }
    @PutMapping("/attendance-sessions/{id}/lock") public ApiResponse<SessionDto> lock(@PathVariable Long id,@Valid @RequestBody VersionInput input,Authentication a) { return ApiResponse.ok(service.lock(id,input,p(a))); }
    @PutMapping("/attendance-records/{id}/edit") public ApiResponse<RecordDto> correct(@PathVariable Long id,@Valid @RequestBody CorrectionInput input,Authentication a) { return ApiResponse.ok(service.correct(id,input,p(a))); }
    @GetMapping("/attendance-records/{id}/changes") public ApiResponse<List<ChangeDto>> changes(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.history(id,p(a))); }
    @GetMapping("/attendance-records") public ApiResponse<List<RecordHistoryDto>> records(@RequestParam(required=false) Long classId,@RequestParam(required=false) Long studentId,
        @RequestParam(required=false) LocalDate fromDate,@RequestParam(required=false) LocalDate toDate,@RequestParam(required=false) String status,
        @RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.records(classId,studentId,fromDate,toDate,status,page,size,p(a))); }
    @GetMapping("/attendance-summary") public ApiResponse<List<SummaryDto>> summary(@RequestParam Long classId,@RequestParam LocalDate fromDate,@RequestParam LocalDate toDate,Authentication a) { return ApiResponse.ok(service.summary(classId,fromDate,toDate,p(a))); }
    @PostMapping("/leave-requests") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<LeaveDto> request(@Valid @RequestBody LeaveInput input,Authentication a) { return ApiResponse.created(service.requestLeave(input,p(a))); }
    @GetMapping("/leave-requests") public ApiResponse<List<LeaveDto>> leaves(@RequestParam(required=false) Long classId,@RequestParam(required=false) Long studentId,@RequestParam(required=false) String status,
        @RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.leaves(classId,studentId,status,page,size,p(a))); }
    @GetMapping("/leave-requests/{id}") public ApiResponse<LeaveDto> leave(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.leave(id,p(a))); }
    @PutMapping("/leave-requests/{id}/review") public ApiResponse<LeaveDto> review(@PathVariable Long id,@Valid @RequestBody ReviewInput input,Authentication a) { return ApiResponse.ok(service.review(id,input,p(a))); }
    @DeleteMapping("/leave-requests/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelLeave(@PathVariable Long id, Authentication a) { service.cancelLeave(id, p(a)); }
}
