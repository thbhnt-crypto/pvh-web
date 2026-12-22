package vn.edu.thptphanvanhon.backend.modules.reporting.controller;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.data.domain.Page;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.reporting.service.*;
import vn.edu.thptphanvanhon.backend.modules.reporting.service.ReportService.*;
import java.time.LocalDate;
import java.util.*;
@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class ReportController {
 private final ReportService reports; private final SiteStatisticsService stats; private final AcademicAccess access; private final PublicRateLimiter limiter; private final TeacherWorkloadService workload;
 private <T> ApiResponse<List<T>> page(Page<T> result) { return ApiResponse.ok(result.getContent(),new PageMeta(result.getNumber()+1,result.getSize(),result.getTotalElements(),result.getTotalPages())); }
 @GetMapping({"/dashboard","/principal/overview"}) public ApiResponse<Dashboard> dashboard(@RequestParam(required=false) Long academicYearId,Authentication a) { return ApiResponse.ok(reports.dashboard(academicYearId,access.principal(a))); }
 @GetMapping("/principal/summary") public ApiResponse<SchoolSummary> summary(@RequestParam Long termId,Authentication a) { return ApiResponse.ok(reports.schoolSummary(termId,access.principal(a))); }
 @GetMapping("/admin/stats") public ApiResponse<Map<String,Long>> technical(Authentication a) { return ApiResponse.ok(reports.technical(access.principal(a))); }
 @GetMapping("/reports/attendance") public ApiResponse<AttendanceReport> attendance(@RequestParam Long academicYearId,@RequestParam(required=false) Long classId,@RequestParam(required=false) LocalDate from,@RequestParam(required=false) LocalDate to,Authentication a) { return ApiResponse.ok(reports.attendance(academicYearId,classId,from,to,access.principal(a))); }
 @GetMapping({"/reports/academic","/principal/reports"}) public ApiResponse<AcademicReport> academic(@RequestParam Long termId,@RequestParam(required=false) Long classId,@RequestParam(required=false) String subjectId,@RequestParam(required=false) String assessmentType,Authentication a) { return ApiResponse.ok(reports.academic(termId,classId,subjectId,assessmentType,access.principal(a))); }
 @GetMapping("/principal/students") public ApiResponse<List<StudentQuality>> students(@RequestParam Long termId,@RequestParam(required=false) Long classId,@RequestParam(required=false) Integer grade,@RequestParam(required=false) String band,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(reports.quality(termId,classId,grade,band,page,size,access.principal(a))); }
 @GetMapping("/principal/teachers") public ApiResponse<List<TeacherLoad>> teachers(@RequestParam(required=false) LocalDate week,@RequestParam(required=false) Long academicYearId,Authentication a) { return ApiResponse.ok(reports.teachers(week,academicYearId,access.principal(a))); }
 @PutMapping("/principal/teachers/{id}/workload-target") public ApiResponse<Void> target(@PathVariable Long id,@RequestParam Long academicYearId,@Valid @RequestBody TeacherWorkloadService.TargetInput input,Authentication a) { workload.save(id,academicYearId,input,access.principal(a)); return ApiResponse.ok(null); }
 @DeleteMapping("/principal/teachers/{id}/workload-target") public ApiResponse<Void> clearTarget(@PathVariable Long id,@RequestParam Long academicYearId,@RequestParam long version,Authentication a) { workload.clear(id,academicYearId,version,access.principal(a)); return ApiResponse.ok(null); }
 @GetMapping("/admin/audit-logs") public ApiResponse<List<AuditDto>> audit(@RequestParam(required=false) String action,@RequestParam(required=false) String resourceType,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(reports.audit(action,resourceType,page,size,access.principal(a))); }
 @GetMapping("/public/site-stats") public ApiResponse<SiteStatisticsService.Statistics> statistics() { return ApiResponse.ok(stats.stats()); }
 @PostMapping("/public/site-stats/hit") public ApiResponse<SiteStatisticsService.Statistics> hit(@RequestParam(required=false) String visitorId,@RequestHeader(value="X-Visitor-Id",required=false) String visitorHeader,HttpServletRequest request) { String ip=ClientIpResolver.resolve(request); limiter.check("site-hit",ip,600,3600); String ua=Objects.toString(request.getHeader("User-Agent"),""); ua=ua.substring(0,Math.min(255,ua.length())); String vid=(visitorHeader!=null&&!visitorHeader.isBlank())?visitorHeader:visitorId; stats.hit(ip,ua,vid); return ApiResponse.ok(stats.stats()); }
 @PostMapping("/public/site-stats/leave") public ApiResponse<Void> leave(@RequestParam(required=false) String visitorId,@RequestHeader(value="X-Visitor-Id",required=false) String visitorHeader,HttpServletRequest request) { String ip=ClientIpResolver.resolve(request); limiter.check("site-leave",ip,600,3600); String ua=Objects.toString(request.getHeader("User-Agent"),""); ua=ua.substring(0,Math.min(255,ua.length())); String vid=(visitorHeader!=null&&!visitorHeader.isBlank())?visitorHeader:visitorId; stats.leave(ip,ua,vid); return ApiResponse.ok(null); }
}
