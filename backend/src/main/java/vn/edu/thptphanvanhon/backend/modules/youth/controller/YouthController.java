package vn.edu.thptphanvanhon.backend.modules.youth.controller;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.data.domain.Page;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.audit.AuditLog;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.youth.service.YouthService;
import vn.edu.thptphanvanhon.backend.modules.youth.dto.YouthDtos.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.EmulationLog;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.RosterStudent;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.TransitionInput;
import java.time.LocalDate;
import java.util.*;
@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class YouthController {
 private final YouthService service; private final AcademicAccess access;
 private <T> ApiResponse<List<T>> page(Page<T> result) { return ApiResponse.ok(result.getContent(),new PageMeta(result.getNumber()+1,result.getSize(),result.getTotalElements(),result.getTotalPages())); }
 @GetMapping({"/youth/overview","/youth/reports"}) public ApiResponse<Overview> overview(@RequestParam(required=false) Long academicYearId,Authentication a) { return ApiResponse.ok(service.overview(academicYearId,access.principal(a))); }
 @GetMapping("/youth/branches") public ApiResponse<List<BranchDto>> branches(@RequestParam(required=false) Long academicYearId,Authentication a) { return ApiResponse.ok(service.branches(academicYearId,access.principal(a))); }
 @PostMapping("/youth/branches") public ApiResponse<BranchDto> createBranch(@Valid @RequestBody BranchInput r,Authentication a) { return ApiResponse.created(service.saveBranch(null,r,access.principal(a))); }
 @PutMapping("/youth/branches/{id}") public ApiResponse<BranchDto> updateBranch(@PathVariable Long id,@Valid @RequestBody BranchInput r,Authentication a) { return ApiResponse.ok(service.saveBranch(id,r,access.principal(a))); }
 @GetMapping("/youth/branches/{id}/candidates") public ApiResponse<List<RosterStudent>> candidates(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.candidates(id,access.principal(a))); }
 @GetMapping("/youth/members") public ApiResponse<List<MemberDto>> members(@RequestParam(required=false) Long academicYearId,@RequestParam(required=false) Long branchId,@RequestParam(required=false) String search,@RequestParam(required=false) String status,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.members(academicYearId,branchId,search,status,page,size,access.principal(a))); }
 @GetMapping("/youth/members/check-code/{code}") public ApiResponse<Map<String,Boolean>> card(@PathVariable String code,Authentication a) { return ApiResponse.ok(Map.of("available",service.cardAvailable(code,access.principal(a)))); }
 @PostMapping("/youth/members") public ApiResponse<MemberDto> createMember(@Valid @RequestBody MemberInput r,Authentication a) { return ApiResponse.created(service.saveMember(null,r,access.principal(a))); }
 @PutMapping("/youth/members/{id}") public ApiResponse<MemberDto> updateMember(@PathVariable Long id,@Valid @RequestBody MemberInput r,Authentication a) { return ApiResponse.ok(service.saveMember(id,r,access.principal(a))); }
 @DeleteMapping("/youth/members/{id}") public ApiResponse<MemberDto> archive(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(service.archiveMember(id,r.version(),access.principal(a))); }
 @GetMapping("/youth/activities") public ApiResponse<List<ActivityDto>> activities(@RequestParam(required=false) Long academicYearId,@RequestParam(defaultValue="1") int page,Authentication a) { return page(service.activities(academicYearId,page,access.principal(a))); }
 @PostMapping("/youth/activities") public ApiResponse<ActivityDto> createActivity(@Valid @RequestBody ActivityInput r,Authentication a) { return ApiResponse.created(service.saveActivity(null,r,access.principal(a))); }
 @PutMapping("/youth/activities/{id}") public ApiResponse<ActivityDto> updateActivity(@PathVariable Long id,@Valid @RequestBody ActivityInput r,Authentication a) { return ApiResponse.ok(service.saveActivity(id,r,access.principal(a))); }
 @PutMapping("/youth/activities/{id}/status") public ApiResponse<ActivityDto> reviewActivity(@PathVariable Long id,@Valid @RequestBody ActivityReview r,Authentication a) { return ApiResponse.ok(service.reviewActivity(id,r,access.principal(a))); }
 @GetMapping("/youth/attendance/{id}") public ApiResponse<ActivityRoster> attendance(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.roster(id,access.principal(a))); }
 @PutMapping("/youth/attendance/{id}") public ApiResponse<ActivityRoster> attendance(@PathVariable Long id,@Valid @RequestBody AttendanceBatch r,Authentication a) { return ApiResponse.ok(service.saveAttendance(id,r,access.principal(a))); }
 @GetMapping("/youth/emulation") public ApiResponse<List<Ranking>> ranking(@RequestParam Long academicYearId,@RequestParam(required=false) LocalDate week,Authentication a) { return ApiResponse.ok(service.ranking(academicYearId,week,access.principal(a))); }
 @PostMapping("/youth/emulation/log") public ApiResponse<EmulationLog> points(@Valid @RequestBody EmulationInput r,Authentication a) { return ApiResponse.created(service.addPoints(r,access.principal(a))); }
 @GetMapping("/youth/emulation/logs/{classId}") public ApiResponse<List<EmulationLog>> history(@PathVariable Long classId,@RequestParam(required=false) LocalDate week,Authentication a) { return ApiResponse.ok(service.pointHistory(classId,week,access.principal(a))); }
 @GetMapping("/youth/honors") public ApiResponse<List<HonorDto>> honors(@RequestParam(required=false) Long academicYearId,@RequestParam(defaultValue="1") int page,Authentication a) { return page(service.honors(academicYearId,page,access.principal(a))); }
 @PostMapping("/youth/honors") public ApiResponse<HonorDto> createHonor(@Valid @RequestBody HonorInput r,Authentication a) { return ApiResponse.created(service.saveHonor(null,r,access.principal(a))); }
 @PutMapping("/youth/honors/{id}") public ApiResponse<HonorDto> updateHonor(@PathVariable Long id,@Valid @RequestBody HonorInput r,Authentication a) { return ApiResponse.ok(service.saveHonor(id,r,access.principal(a))); }
 @PutMapping("/youth/honors/{id}/status") public ApiResponse<HonorDto> reviewHonor(@PathVariable Long id,@Valid @RequestBody HonorReview r,Authentication a) { return ApiResponse.ok(service.reviewHonor(id,r,access.principal(a))); }
 @GetMapping("/principal/achievements") public ApiResponse<List<AchievementDto>> achievements(Authentication a) { return ApiResponse.ok(service.achievements(access.principal(a))); }
 @PostMapping("/principal/achievements") public ApiResponse<AchievementDto> createAchievement(@Valid @RequestBody AchievementInput r,Authentication a) { return ApiResponse.created(service.saveAchievement(null,r,access.principal(a))); }
 @PutMapping("/principal/achievements/{id}") public ApiResponse<AchievementDto> updateAchievement(@PathVariable Long id,@Valid @RequestBody AchievementInput r,Authentication a) { return ApiResponse.ok(service.saveAchievement(id,r,access.principal(a))); }
 @DeleteMapping("/principal/achievements/{id}") public ApiResponse<Void> deleteAchievement(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { service.withdrawAchievement(id,r.version(),access.principal(a)); return ApiResponse.ok(null); }
 @GetMapping("/youth/audit-logs") public ApiResponse<List<AuditLog>> audits(@RequestParam(defaultValue="1") int page,Authentication a) { return page(service.audit(page,access.principal(a))); }
}
