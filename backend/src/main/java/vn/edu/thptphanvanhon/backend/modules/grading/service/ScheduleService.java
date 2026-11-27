package vn.edu.thptphanvanhon.backend.modules.grading.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.criteria.Predicate;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.SchoolSchedule;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.SchoolScheduleRepository;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.*;
import java.time.*;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class ScheduleService {
    private final SchoolScheduleRepository schedules;
    private final ClassEntityRepository classes;
    private final SubjectRepository subjects;
    private final TermRepository terms;
    private final EnrollmentRepository enrollments;
    private final UserRepository users;
    private final StoredFileRepository files;
    private final AcademicAccess access;
    private final AuditService audit;
    private final OutboxService outbox;
    public static String kind(String route) { return switch(route) { case "teaching" -> "TEACHING"; case "lesson-plans" -> "LESSON_PLAN"; case "proctoring" -> "PROCTORING"; case "executive" -> "EXECUTIVE"; default -> throw invalid("Loại lịch không hợp lệ"); }; }
    private Set<Long> personalClasses(UserPrincipal p) {
        Set<Long> ids=new HashSet<>(); access.personalStudents(p).forEach(id -> enrollments.findByStudentId(id).forEach(e -> ids.add(e.getClassEntity().getId()))); return ids;
    }
    private boolean readable(SchoolSchedule s,UserPrincipal p) {
        if(access.schoolReader(p)) return true;
        if("EXECUTIVE".equals(s.getKind())) return access.role(p,"teacher","gv_bomon","gv_chunhiem","giam_thi","van_phong","doan_truong","thu_thu");
        if(Objects.equals(s.getTeacherId(),p.getId()) && access.role(p,"teacher","gv_bomon","gv_chunhiem")) return true;
        if(s.getClassId()!=null && access.readableClasses(p,null).contains(s.getClassId())) return !"PROCTORING".equals(s.getKind());
        return "TEACHING".equals(s.getKind()) && personalClasses(p).contains(s.getClassId());
    }
    private void write(String kind,ScheduleInput r,UserPrincipal p) {
        if(access.schoolReader(p)) return;
        if(!Set.of("TEACHING","LESSON_PLAN").contains(kind) || !Objects.equals(r.teacherId(),p.getId()) || r.classId()==null || r.subjectId()==null) AcademicAccess.denied();
        var c=required(classes.findById(r.classId())); LocalDate date=r.startAt().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate();
        var term=terms.findByAcademicYearIdOrderByTermNumberAsc(c.getAcademicYear().getId()).stream().filter(t -> !date.isBefore(t.getStartDate()) && !date.isAfter(t.getEndDate())).findFirst().orElse(null);
        access.teachSubject(p,r.classId(),r.subjectId(),term==null?null:term.getId());
    }
    private ScheduleDto dto(SchoolSchedule s) {
        var c=s.getClassId()==null?null:required(classes.findById(s.getClassId())); var subject=s.getSubjectId()==null?null:required(subjects.findById(s.getSubjectId())); var teacher=s.getTeacherId()==null?null:required(users.findById(s.getTeacherId()));
        return new ScheduleDto(s.getId(),s.getKind(),s.getTitle(),s.getClassId(),c==null?null:c.getName(),s.getSubjectId(),subject==null?null:subject.getName(),s.getTeacherId(),teacher==null?null:teacher.getFullName(),s.getStartAt(),s.getEndAt(),s.getPeriodNumber(),s.getLocation(),s.getNotes(),s.getFileId(),s.getVersion());
    }
    public Page<ScheduleDto> list(String route,Long classId,Instant from,Instant to,int page,int size,UserPrincipal p) {
        if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ"); String kind=kind(route);
        Set<Long> readable=access.readableClasses(p,null), personal=personalClasses(p); boolean manager=access.schoolReader(p);
        boolean executiveStaff="EXECUTIVE".equals(kind) && access.role(p,"teacher","gv_bomon","gv_chunhiem","giam_thi","van_phong","doan_truong","thu_thu");
        Specification<SchoolSchedule> spec=(root,q,cb) -> {
            var predicates=new ArrayList<Predicate>(); predicates.add(cb.equal(root.get("kind"),kind));
            if(!manager && !executiveStaff) {
                var permitted=new ArrayList<Predicate>();
                if(access.role(p,"teacher","gv_bomon","gv_chunhiem")) permitted.add(cb.equal(root.get("teacherId"),p.getId()));
                if(!"PROCTORING".equals(kind) && !readable.isEmpty()) permitted.add(root.get("classId").in(readable));
                if("TEACHING".equals(kind) && !personal.isEmpty()) permitted.add(root.get("classId").in(personal));
                predicates.add(cb.or(permitted.toArray(Predicate[]::new)));
            }
            if(classId!=null) predicates.add(cb.equal(root.get("classId"),classId));
            if(from!=null) predicates.add(cb.greaterThanOrEqualTo(root.get("endAt"),from)); if(to!=null) predicates.add(cb.lessThanOrEqualTo(root.get("startAt"),to));
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return schedules.findAll(spec,PageRequest.of(page-1,size,Sort.by("startAt"))).map(this::dto);
    }
    @Transactional public ScheduleDto save(String route,Long id,ScheduleInput r,UserPrincipal p) {
        String kind=kind(route); write(kind,r,p);
        if(!r.startAt().isBefore(r.endAt())) throw invalid("Giờ kết thúc phải sau giờ bắt đầu");
        var s=id==null?SchoolSchedule.builder().kind(kind).build():required(schedules.findById(id));
        if(!s.getKind().equals(kind)) throw invalid("Lịch không thuộc phân hệ này");
        if(id!=null) {
            version(r.version(),s.getVersion());
            if(!access.schoolReader(p) && !Objects.equals(s.getTeacherId(),p.getId())) AcademicAccess.denied();
        }
        if(r.teacherId()!=null) {
            var teacher=required(users.findForUpdate(r.teacherId()));
            if(!"ACTIVE".equals(teacher.getStatus()) || teacher.getGrants().stream().noneMatch(g -> Set.of("teacher","gv_bomon","gv_chunhiem","principal").contains(g.getRole().getId()))) throw invalid("Người phụ trách phải là giáo viên/cán bộ đang hoạt động");
        }
        if(!"EXECUTIVE".equals(kind) && (r.teacherId()==null||r.classId()==null||r.subjectId()==null)) throw invalid("Lịch chuyên môn cần lớp, môn và giáo viên");
        if(r.classId()!=null) {
            var c=required(classes.findForUpdate(r.classId())); var date=r.startAt().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate();
            if(date.isBefore(c.getAcademicYear().getStartDate()) || r.endAt().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate().isAfter(c.getAcademicYear().getEndDate())) throw invalid("Lịch phải nằm trong năm học của lớp");
        }
        if(r.subjectId()!=null) required(subjects.findById(r.subjectId()));
        if(Set.of("TEACHING","PROCTORING").contains(kind) && schedules.conflicts(id,r.teacherId(),r.classId(),r.startAt(),r.endAt())) throw invalid("Trùng lịch giáo viên hoặc lớp học");
        if(r.fileId()!=null) {
            var file=required(files.findById(r.fileId()));
            if(!p.getId().toString().equals(file.getUploadedBy()) && !Objects.equals(s.getFileId(),r.fileId())) AcademicAccess.denied();
        }
        s.setTitle(r.title().trim()); s.setClassId(r.classId()); s.setSubjectId(r.subjectId()); s.setTeacherId(r.teacherId()); s.setStartAt(r.startAt()); s.setEndAt(r.endAt());
        s.setPeriodNumber(r.periodNumber()); s.setLocation(r.location()); s.setNotes(r.notes()); s.setFileId(r.fileId()); schedules.saveAndFlush(s);
        audit.record(p.getId().toString(),"USER","SCHEDULE_SAVED","SCHEDULE",s.getId().toString(),null,null,null,"SUCCESS"); outbox.publishEvent("SCHEDULE_SAVED","SCHEDULE",s.getId().toString(),"{}");
        if("PROCTORING".equals(kind)) outbox.publishEvent("PROCTORING_ASSIGNED","SCHEDULE",s.getId().toString(),"{\"version\":"+s.getVersion()+"}");
        return dto(s);
    }
    public boolean canDownload(UUID fileId,UserPrincipal p) { return schedules.findByFileId(fileId).stream().anyMatch(s -> readable(s,p)); }
}
