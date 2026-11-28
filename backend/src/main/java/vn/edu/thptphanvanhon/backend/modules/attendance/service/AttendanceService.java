package vn.edu.thptphanvanhon.backend.modules.attendance.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.criteria.Predicate;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.entity.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.repository.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.dto.AttendanceDtos.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class AttendanceService {
    private final AttendanceSessionRepository sessions;
    private final AttendanceRecordRepository records;
    private final AttendanceChangeRepository changes;
    private final LeaveRequestRepository leaves;
    private final LeaveReviewRepository reviews;
    private final ClassEntityRepository classes;
    private final EnrollmentRepository enrollments;
    private final StudentRepository students;
    private final StoredFileRepository files;
    private final AcademicAccess access;
    private final AuditService audit;
    private final OutboxService outbox;

    public static void version(long expected,long actual) {
        if(expected!=actual) throw new AppException(HttpStatus.CONFLICT,"STALE_VERSION","Dữ liệu đã được người khác cập nhật. Vui lòng tải lại trước khi lưu.");
    }
    private static Pageable pageable(int page,int size) {
        if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ");
        return PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id"));
    }
    private void event(UserPrincipal p,String action,Long id) {
        audit.record(p.getId().toString(),"USER",action,"ATTENDANCE",id.toString(),null,null,null,"SUCCESS");
        outbox.publishEvent(action,"ATTENDANCE",id.toString(),"{}");
    }
    public Set<Long> readableClasses(UserPrincipal p) {
        if(access.global(p,"principal","giam_thi","giao_vu")) return new HashSet<>(classes.findAll().stream().map(c -> c.getId()).toList());
        Set<Long> ids=new HashSet<>();
        for(var c:classes.findByHomeroomTeacherId(p.getId())) {
            if(p.getGrants()!=null && p.getGrants().stream().anyMatch(g -> "gv_chunhiem".equals(g.getRoleId()) &&
                ("GLOBAL".equals(g.getScopeType())&&"*".equals(g.getScopeId()) || "CLASS".equals(g.getScopeType())&&c.getId().toString().equals(g.getScopeId())))) ids.add(c.getId());
        }
        return ids;
    }
    private void readClass(UserPrincipal p,Long classId) { if(!readableClasses(p).contains(classId)) AcademicAccess.denied(); }
    private RecordDto dto(AttendanceRecord r) { return new RecordDto(r.getId(),r.getStudent().getId(),r.getStudent().getStudentCode(),r.getStudent().getUser().getFullName(),r.getStatus(),r.getReason(),r.getVersion()); }
    private SessionDto dto(AttendanceSession s) { return new SessionDto(s.getId(),s.getSchoolClass().getId(),s.getSchoolClass().getName(),s.getSessionDate(),s.getSessionType(),s.isLocked(),s.getVersion(),s.getRecords().stream().sorted(Comparator.comparing(r -> r.getStudent().getStudentCode())).map(this::dto).toList()); }
    public SessionDto session(Long id,UserPrincipal p) { var s=required(sessions.findById(id)); readClass(p,s.getSchoolClass().getId()); return dto(s); }
    public Page<SessionDto> sessions(Long classId,LocalDate date,String type,int page,int size,UserPrincipal p) {
        var visible=readableClasses(p);
        if(classId!=null) readClass(p,classId);
        Specification<AttendanceSession> spec=(root,query,cb) -> {
            var predicates=new ArrayList<Predicate>(); predicates.add(visible.isEmpty()?cb.disjunction():root.get("schoolClass").get("id").in(visible));
            if(classId!=null) predicates.add(cb.equal(root.get("schoolClass").get("id"),classId));
            if(date!=null) predicates.add(cb.equal(root.get("sessionDate"),date)); if(type!=null) predicates.add(cb.equal(root.get("sessionType"),type));
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return sessions.findAll(spec,pageable(page,size)).map(this::dto);
    }
    @Transactional public SessionDto createSession(SessionInput input,UserPrincipal p) {
        access.attendanceClass(p,input.classId()); var c=required(classes.findForUpdate(input.classId())); var year=c.getAcademicYear();
        if(input.sessionDate().isBefore(year.getStartDate()) || input.sessionDate().isAfter(year.getEndDate())) throw invalid("Ngày điểm danh phải thuộc năm học của lớp");
        if(sessions.existsBySchoolClassIdAndSessionDateAndSessionType(c.getId(),input.sessionDate(),input.sessionType())) throw new AppException(HttpStatus.CONFLICT,"DUPLICATE_SESSION","Buổi điểm danh đã tồn tại");
        var session=AttendanceSession.builder().schoolClass(c).sessionDate(input.sessionDate()).sessionType(input.sessionType()).build();
        for(var e:enrollments.findByClassEntityId(c.getId())) {
            if(!"STUDYING".equals(e.getStatus()) || e.getEnrollDate().isAfter(input.sessionDate())) continue;
            var r=AttendanceRecord.builder().session(session).student(e.getStudent()).build();
            for(var leave:leaves.findApprovedForSession(e.getStudent().getId(),c.getId(),input.sessionDate())) {
                if(matchesSession(leave,session)) { r.setStatus("LATE".equals(leave.getRequestType())?"LATE":"EXCUSED_ABSENCE"); r.setReason("Đơn đã duyệt #"+leave.getId()); }
            }
            session.getRecords().add(r);
        }
        sessions.saveAndFlush(session); event(p,"ATTENDANCE_SESSION_CREATED",session.getId()); return dto(session);
    }
    @Transactional public SessionDto saveBatch(Long id,BatchInput input,UserPrincipal p) {
        var session=required(sessions.findById(id)); access.attendanceClass(p,session.getSchoolClass().getId()); version(input.version(),session.getVersion());
        if(session.isLocked()) throw new AppException(HttpStatus.CONFLICT,"ATTENDANCE_LOCKED","Sổ đã khóa. Sử dụng chức năng điều chỉnh có lý do.");
        Map<Long,AttendanceRecord> roster=new HashMap<>(); session.getRecords().forEach(r -> roster.put(r.getStudent().getId(),r)); Set<Long> seen=new HashSet<>();
        for(var change:input.records()) {
            if(!seen.add(change.studentId()) || !roster.containsKey(change.studentId())) throw invalid("Danh sách chứa học sinh trùng hoặc ngoài lớp");
            var record=roster.get(change.studentId()); if(change.version()!=null) version(change.version(),record.getVersion());
        }
        // Validate the full batch before mutating any record.
        for(var change:input.records()) { var r=roster.get(change.studentId()); r.setStatus(change.status()); r.setReason(change.reason()); }
        session.setUpdatedAt(Instant.now()); sessions.saveAndFlush(session); event(p,"ATTENDANCE_SAVED",id); return dto(session);
    }
    @Transactional public SessionDto lock(Long id,VersionInput input,UserPrincipal p) {
        var session=required(sessions.findById(id)); access.attendanceClass(p,session.getSchoolClass().getId()); version(input.version(),session.getVersion());
        if(session.getRecords().stream().anyMatch(r -> r.getStatus()==null)) throw invalid("Cần ghi nhận toàn bộ học sinh trước khi khóa sổ");
        if(!session.isLocked()) { session.setLocked(true); session.setUpdatedAt(Instant.now()); sessions.saveAndFlush(session); event(p,"ATTENDANCE_LOCKED",id); }
        return dto(session);
    }
    private void change(AttendanceRecord record,String status,String reason,UserPrincipal p) {
        changes.save(AttendanceChange.builder().recordId(record.getId()).actorId(p.getId()).oldStatus(record.getStatus()).newStatus(status).reason(reason).build());
        record.setStatus(status); record.setReason(reason); record.getSession().setUpdatedAt(Instant.now());
    }
    @Transactional public RecordDto correct(Long id,CorrectionInput input,UserPrincipal p) {
        var record=required(records.findById(id)); access.attendanceClass(p,record.getSession().getSchoolClass().getId()); version(input.version(),record.getVersion());
        if(input.editReason()==null || input.editReason().isBlank()) throw invalid("Điều chỉnh phải có lý do");
        var before=Map.<String,Object>of("status",Objects.toString(record.getStatus(),"UNRECORDED"),"reason",Objects.toString(record.getReason(),""));
        change(record,input.status(),input.editReason().trim(),p); records.saveAndFlush(record); sessions.flush();
        audit.recordChange(p.getId().toString(),"USER","ATTENDANCE_CORRECTED","ATTENDANCE",id.toString(),before,Map.of("status",record.getStatus(),"reason",record.getReason()));
        outbox.publishEvent("ATTENDANCE_CORRECTED","ATTENDANCE",id.toString(),"{}"); return dto(record);
    }
    public List<ChangeDto> history(Long id,UserPrincipal p) {
        var record=required(records.findById(id)); readClass(p,record.getSession().getSchoolClass().getId());
        return changes.findByRecordIdOrderByChangedAtDesc(id).stream().map(c -> new ChangeDto(c.getId(),c.getActorId(),c.getOldStatus(),c.getNewStatus(),c.getReason(),c.getChangedAt())).toList();
    }
    private Specification<AttendanceRecord> recordScope(Long classId,Long studentId,LocalDate from,LocalDate to,String status,UserPrincipal p) {
        var visible=readableClasses(p); var personal=access.personalStudents(p);
        if(classId!=null && !visible.contains(classId) && personal.isEmpty()) AcademicAccess.denied();
        if(studentId!=null && visible.isEmpty() && !personal.contains(studentId)) AcademicAccess.denied();
        return (root,query,cb) -> {
            var s=root.get("session"); var predicates=new ArrayList<Predicate>();
            predicates.add(cb.or(visible.isEmpty()?cb.disjunction():s.get("schoolClass").get("id").in(visible),personal.isEmpty()?cb.disjunction():root.get("student").get("id").in(personal)));
            if(classId!=null) predicates.add(cb.equal(s.get("schoolClass").get("id"),classId)); if(studentId!=null) predicates.add(cb.equal(root.get("student").get("id"),studentId));
            if(from!=null) predicates.add(cb.greaterThanOrEqualTo(s.get("sessionDate"),from)); if(to!=null) predicates.add(cb.lessThanOrEqualTo(s.get("sessionDate"),to));
            if(status!=null) predicates.add(cb.equal(root.get("status"),status)); return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
    public Page<RecordHistoryDto> records(Long classId,Long studentId,LocalDate from,LocalDate to,String status,int page,int size,UserPrincipal p) {
        return records.findAll(recordScope(classId,studentId,from,to,status,p),pageable(page,size)).map(r -> new RecordHistoryDto(r.getId(),r.getSession().getId(),r.getSession().getSchoolClass().getId(),
            r.getSession().getSessionDate(),r.getSession().getSessionType(),r.getStudent().getId(),r.getStudent().getStudentCode(),r.getStudent().getUser().getFullName(),r.getStatus(),r.getReason(),r.getVersion()));
    }
    public List<SummaryDto> summary(Long classId,LocalDate from,LocalDate to,UserPrincipal p) {
        readClass(p,classId);
        if(from==null||to==null||from.isAfter(to)||ChronoUnit.DAYS.between(from,to)>366) throw invalid("Chọn khoảng ngày hợp lệ, tối đa 366 ngày");
        Map<Long,List<AttendanceRecord>> grouped=new LinkedHashMap<>();
        records.findAll(recordScope(classId,null,from,to,null,p),Sort.by("student.studentCode")).forEach(r -> grouped.computeIfAbsent(r.getStudent().getId(),k -> new ArrayList<>()).add(r));
        return grouped.entrySet().stream().map(entry -> {
            var list=entry.getValue(); var s=list.getFirst().getStudent(); Map<String,Long> count=new HashMap<>(); list.forEach(r -> count.merge(r.getStatus()==null?"UNRECORDED":r.getStatus(),1L,Long::sum));
            return new SummaryDto(s.getId(),s.getStudentCode(),s.getUser().getFullName(),count.getOrDefault("PRESENT",0L),count.getOrDefault("EXCUSED_ABSENCE",0L),count.getOrDefault("UNEXCUSED_ABSENCE",0L),count.getOrDefault("LATE",0L),count.getOrDefault("UNRECORDED",0L));
        }).toList();
    }
    private boolean canReadLeave(LeaveRequest leave,UserPrincipal p) { return access.personalStudents(p).contains(leave.getStudentId()) || readableClasses(p).contains(leave.getClassId()); }
    private LeaveDto dto(LeaveRequest l) {
        var student=required(students.findById(l.getStudentId()));
        return new LeaveDto(l.getId(),l.getApplicantId(),l.getStudentId(),student.getUser().getFullName(),l.getClassId(),l.getRequestType(),l.getFromDate(),l.getToDate(),l.getSessionType(),
            l.getReason(),l.getStatus(),l.getReviewNotes(),l.getReviewerId(),l.getReviewedAt(),Set.copyOf(l.getAttachmentIds()),l.getVersion(),reviews.findByLeaveRequestIdOrderByReviewedAtDesc(l.getId()).stream().map(r -> new ReviewDto(r.getReviewerId(),r.getStatus(),r.getNotes(),r.getReviewedAt())).toList());
    }
    @Transactional public LeaveDto requestLeave(LeaveInput input,UserPrincipal p) {
        if(!access.personalStudents(p).contains(input.studentId())) AcademicAccess.denied();
        if(input.fromDate().isAfter(input.toDate()) || ChronoUnit.DAYS.between(input.fromDate(),input.toDate())>31) throw invalid("Đơn nghỉ phải có khoảng ngày hợp lệ, tối đa 31 ngày");
        var enrollment=enrollments.findByStudentId(input.studentId()).stream().filter(e -> "STUDYING".equals(e.getStatus())
            && !input.fromDate().isBefore(e.getAcademicYear().getStartDate()) && !input.toDate().isAfter(e.getAcademicYear().getEndDate()))
            .findFirst().orElseThrow(() -> invalid("Học sinh chưa được xếp lớp trong năm học tương ứng"));
        var attachments=input.attachmentIds()==null?Set.<UUID>of():input.attachmentIds();
        for(var id:attachments) { var file=required(files.findById(id)); if(!p.getId().toString().equals(file.getUploadedBy()) || file.isPublic()) AcademicAccess.denied(); }
        var l=leaves.saveAndFlush(LeaveRequest.builder().studentId(input.studentId()).classId(enrollment.getClassEntity().getId()).applicantId(p.getId()).requestType(input.requestType())
            .fromDate(input.fromDate()).toDate(input.toDate()).sessionType(input.sessionType()).reason(input.reason().trim()).attachmentIds(new HashSet<>(attachments)).build());
        event(p,"LEAVE_REQUESTED",l.getId()); return dto(l);
    }
    public Page<LeaveDto> leaves(Long classId,Long studentId,String status,int page,int size,UserPrincipal p) {
        var personal=access.personalStudents(p); var visible=readableClasses(p);
        if(studentId!=null && visible.isEmpty() && !personal.contains(studentId)) AcademicAccess.denied();
        Specification<LeaveRequest> spec=(root,query,cb) -> {
            var predicates=new ArrayList<Predicate>(); predicates.add(cb.or(personal.isEmpty()?cb.disjunction():root.get("studentId").in(personal),visible.isEmpty()?cb.disjunction():root.get("classId").in(visible)));
            if(classId!=null) predicates.add(cb.equal(root.get("classId"),classId)); if(studentId!=null) predicates.add(cb.equal(root.get("studentId"),studentId)); if(status!=null) predicates.add(cb.equal(root.get("status"),status));
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return leaves.findAll(spec,pageable(page,size)).map(this::dto);
    }
    public LeaveDto leave(Long id,UserPrincipal p) { var l=required(leaves.findById(id)); if(!canReadLeave(l,p)) AcademicAccess.denied(); return dto(l); }
    static boolean matchesSession(LeaveRequest leave,AttendanceSession s) { return "ALL_DAY".equals(leave.getSessionType()) || leave.getSessionType().equals(s.getSessionType()); }
    @Transactional public LeaveDto review(Long id,ReviewInput input,UserPrincipal p) {
        var l=required(leaves.findById(id)); access.attendanceClass(p,l.getClassId());
        required(classes.findForUpdate(l.getClassId()));
        version(input.version(),l.getVersion());
        if(p.getId().equals(l.getApplicantId())) throw invalid("Người gửi không được tự duyệt đơn");
        if(!"PENDING".equals(l.getStatus())) {
            if(l.getStatus().equals(input.status())) return dto(l);
            throw new AppException(HttpStatus.CONFLICT,"LEAVE_ALREADY_REVIEWED","Đơn đã được xử lý");
        }
        var before=Map.<String,Object>of("status",l.getStatus(),"studentId",l.getStudentId(),"classId",l.getClassId());
        l.setStatus(input.status()); l.setReviewerId(p.getId()); l.setReviewedAt(Instant.now()); l.setReviewNotes(input.reviewNotes().trim());
        reviews.save(LeaveReview.builder().leaveRequestId(id).reviewerId(p.getId()).status(input.status()).notes(input.reviewNotes().trim()).build());
        if("APPROVED".equals(input.status())) {
            for(var r:records.findForLeave(l.getStudentId(),l.getClassId(),l.getFromDate(),l.getToDate())) {
                if(matchesSession(l,r.getSession())) change(r,"LATE".equals(l.getRequestType())?"LATE":"EXCUSED_ABSENCE","Đơn đã duyệt #"+id,p);
            }
        }
        leaves.saveAndFlush(l); records.flush(); sessions.flush();
        audit.recordChange(p.getId().toString(),"USER","LEAVE_"+input.status(),"ATTENDANCE",id.toString(),before,Map.of("status",l.getStatus(),"studentId",l.getStudentId(),"classId",l.getClassId(),"reviewNotes",l.getReviewNotes()));
        outbox.publishEvent("LEAVE_"+input.status(),"ATTENDANCE",id.toString(),"{}"); return dto(l);
    }
    @Transactional public void cancelLeave(Long id, UserPrincipal p) {
        var l = required(leaves.findById(id));
        if (!Objects.equals(l.getApplicantId(), p.getId()) && !access.personalStudents(p).contains(l.getStudentId())) {
            AcademicAccess.denied();
        }
        if (!"PENDING".equals(l.getStatus())) {
            throw new AppException(HttpStatus.CONFLICT, "LEAVE_ALREADY_REVIEWED",
                    "Không thể hủy đơn xin phép đã được giáo viên/giám thị xử lý.");
        }
        l.getAttachmentIds().clear();
        leaves.delete(l);
        leaves.flush();
        event(p, "LEAVE_CANCELLED", id);
    }
    public void attachmentAccess(UUID id,UserPrincipal p) {
        boolean allowed=leaves.findByAttachment(id).stream().anyMatch(l -> canReadLeave(l,p));
        if(!allowed) AcademicAccess.denied();
    }
}
