package vn.edu.thptphanvanhon.backend.modules.ai;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.EnrollmentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.ScheduleService;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PersonalToolsService {
    private static final ZoneId SCHOOL_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final AcademicAccess access;
    private final GradeService grades;
    private final AttendanceService attendance;
    private final ScheduleService schedules;
    private final EnrollmentRepository enrollments;

    public enum Tool { GRADES, ATTENDANCE, SCHEDULE }

    public record Request(@NotNull Tool tool, @NotNull @Positive Long studentId,
                          @Positive Long termId, @Positive Long academicYearId,
                          LocalDate fromDate, LocalDate toDate,
                          @Min(1) Integer page, @Min(1) @Max(100) Integer size) {}

    public record Result(Tool tool, Long studentId, Object result) {}

    public Result execute(Request request, UserPrincipal actor) {
        int page = request.page() == null ? 1 : request.page();
        int size = request.size() == null ? 20 : request.size();
        if (page < 1 || size < 1 || size > 100) throw invalid("Phân trang không hợp lệ");
        if (request.tool() == Tool.GRADES && request.termId() == null)
            throw invalid("Chọn học kỳ để xem điểm");
        if (request.tool() == Tool.SCHEDULE && request.academicYearId() == null)
            throw invalid("Chọn năm học để xem lịch");
        if (request.tool() != Tool.GRADES && (request.fromDate() == null || request.toDate() == null
                || request.fromDate().isAfter(request.toDate())
                || ChronoUnit.DAYS.between(request.fromDate(), request.toDate()) > 366))
            throw invalid("Chọn khoảng ngày hợp lệ, tối đa 366 ngày");

        Long yearId = request.tool() == Tool.SCHEDULE ? request.academicYearId() : null;
        access.readStudent(actor, request.studentId(), yearId);
        // Personal records stay in Java and never enter the AI gateway or knowledge context.
        Object result = switch (request.tool()) {
            case GRADES -> grades.studentGrades(request.studentId(), request.termId(), actor);
            case ATTENDANCE -> attendance.records(null, request.studentId(), request.fromDate(),
                    request.toDate(), null, page, size, actor);
            case SCHEDULE -> {
                var enrollment = required(enrollments.findByStudentIdAndAcademicYearId(request.studentId(), yearId));
                yield schedules.list("teaching", enrollment.getClassEntity().getId(),
                        request.fromDate().atStartOfDay(SCHOOL_ZONE).toInstant(),
                        request.toDate().plusDays(1).atStartOfDay(SCHOOL_ZONE).toInstant().minusNanos(1),
                        page, size, actor);
            }
        };
        access.readStudent(actor, request.studentId(), yearId);
        return new Result(request.tool(), request.studentId(), result);
    }
}
