package vn.edu.thptphanvanhon.backend.modules.counseling;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

@Service
@Transactional(readOnly=true)
@RequiredArgsConstructor
class CounselingService {
    private final JdbcTemplate jdbc;
    private final AcademicAccess access;
    private final AuditService audit;
    private static final String COUNSELOR="tu_van_tam_ly";
    private static final List<String> STATUSES=List.of("BOOKED","COMPLETED","CANCELLED");
    private static final String APPOINTMENTS="""
            SELECT a.*,stu.full_name AS student_name,c.name AS class_name,g.full_name AS counselor_name
            FROM counseling_appointments a JOIN users stu ON stu.id=a.student_id
            JOIN classes c ON c.id=a.class_id JOIN users g ON g.id=a.counselor_id
            """;

    record Counselor(long id,String fullName) {}
    record Book(Long yearId,Long studentId,Long counselorId,OffsetDateTime startsAt,OffsetDateTime endsAt,String location) {}
    record RecordInput(Long version,String notes,String followUp) {}
    record Version(Long version) {}
    record Appointment(long id,long yearId,long studentId,String studentName,long classId,String className,
                       long counselorId,String counselorName,OffsetDateTime startsAt,OffsetDateTime endsAt,String location,
                       String status,String statusLabel,long version) {}
    record SessionRecord(long appointmentId,String notes,String followUp,OffsetDateTime recordedAt,Long recordedBy) {}
    record Summary(int total,long booked,long completed,long cancelled) {}
    record Page(List<Appointment> items,Summary summary) {}
    record Paged(Page body,PageMeta meta) {}
    private record Year(long id,LocalDate start,LocalDate end) {}

    Paged list(Long yearId,String status,int page,int size,UserPrincipal actor) {
        requireRole(actor);
        if(page<1 || size<1 || size>100 || status!=null && !STATUSES.contains(status)) throw invalid();
        var year=year(yearId);
        boolean school=principal(actor);
        Long student=access.role(actor,"student")?actor.getId():null;
        Long counselor=access.global(actor,COUNSELOR)?actor.getId():null;
        var homeClasses=school?java.util.Set.<Long>of():accessibleHomerooms(year.id(),actor);
        var all=jdbc.query(APPOINTMENTS+"""
                WHERE a.academic_year_id=? AND (CAST(? AS text) IS NULL OR a.status=?)
                  AND (? OR a.student_id=? OR a.counselor_id=? OR c.homeroom_teacher_id=?)
                ORDER BY a.starts_at DESC,a.id DESC
                """,CounselingService::map,year.id(),status,status,school,student,counselor,actor.getId())
                .stream().filter(r->school || Long.valueOf(r.studentId()).equals(student)
                        || Long.valueOf(r.counselorId()).equals(counselor) || homeClasses.contains(r.classId())).toList();
        var summary=new Summary(all.size(),count(all,"BOOKED"),count(all,"COMPLETED"),count(all,"CANCELLED"));
        return new Paged(new Page(all.stream().skip((long)(page-1)*size).limit(size).toList(),summary),
                new PageMeta(page,size,all.size(),Math.ceilDiv(all.size(),size)));
    }

    List<Counselor> counselors(UserPrincipal actor) {
        requireRole(actor);
        return jdbc.query("""
                SELECT u.id,u.full_name FROM users u JOIN staff_profiles s ON s.user_id=u.id
                WHERE u.status='ACTIVE' AND EXISTS(SELECT FROM user_role_scopes g
                    WHERE g.user_id=u.id AND g.role_id='tu_van_tam_ly' AND g.scope_type='GLOBAL' AND g.scope_id='*')
                ORDER BY u.full_name,u.id
                """,(r,n)->new Counselor(r.getLong(1),r.getString(2)));
    }

    Appointment detail(long id,UserPrincipal actor) {
        requireRole(actor);
        var a=one(id,false);
        if(!canSeeSchedule(a,actor)) AcademicAccess.denied();
        return a;
    }

    @Transactional
    Appointment book(Book input,UserPrincipal actor) {
        if (!principal(actor) && !access.role(actor,"student","gv_chunhiem")) AcademicAccess.denied();
        if(input.yearId()==null || input.studentId()==null || input.counselorId()==null
                || input.startsAt()==null || input.endsAt()==null || !input.endsAt().isAfter(input.startsAt())) throw invalid();
        if(access.role(actor,"student") && !access.role(actor,"gv_chunhiem") && !principal(actor)
                && !actor.getId().equals(input.studentId())) AcademicAccess.denied();
        var schoolYear=year(input.yearId());
        long minutes=Duration.between(input.startsAt(),input.endsAt()).toMinutes();
        LocalDate day=input.startsAt().atZoneSameInstant(ExcelStyleKit.VN_ZONE).toLocalDate();
        LocalDate end=input.endsAt().atZoneSameInstant(ExcelStyleKit.VN_ZONE).toLocalDate();
        if (minutes<5 || minutes>120 || input.startsAt().isBefore(OffsetDateTime.now())
                || day.isBefore(schoolYear.start()) || end.isAfter(schoolYear.end())) throw invalid();
        long cls=jdbc.query("""
                SELECT class_id FROM enrollments WHERE academic_year_id=? AND student_id=? AND status='STUDYING' FOR SHARE
                """,(r,n)->r.getLong(1),schoolYear.id(),input.studentId()).stream().findFirst()
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"PUPIL_NOT_FOUND","Không tìm thấy ghi danh đang học."));
        boolean own=access.role(actor,"student") && actor.getId().equals(input.studentId());
        if (!principal(actor) && !own && !access.homeroom(actor,cls)) AcademicAccess.denied();
        if (counselors(actor).stream().noneMatch(c->c.id()==input.counselorId())) throw invalid();
        // Serialize appointment creation across counselor and student schedules.
        jdbc.query("SELECT pg_advisory_xact_lock(1203021)",(r,n)->r.getObject(1));
        if(Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM counseling_appointments
                   WHERE (counselor_id=? OR student_id=?) AND status<>'CANCELLED'
                     AND starts_at<? AND ends_at>?)
                """,Boolean.class,input.counselorId(),input.studentId(),input.endsAt(),input.startsAt()))) {
            throw error(HttpStatus.CONFLICT,"COUNSELING_OVERLAP","Học sinh hoặc người tư vấn đã có lịch trong khung giờ này.");
        }
        long id=jdbc.queryForObject("""
                INSERT INTO counseling_appointments(academic_year_id,student_id,class_id,counselor_id,
                  created_by,starts_at,ends_at,location)
                VALUES (?,?,?,?,?,?,?,?) RETURNING id
                """,Long.class,schoolYear.id(),input.studentId(),cls,input.counselorId(),actor.getId(),
                input.startsAt(),input.endsAt(),required(input.location(),120));
        return one(id,false);
    }

    @Transactional
    Appointment saveRecord(long id,RecordInput input,UserPrincipal actor) {
        requireRecordRole(actor);
        var a=one(id,true);
        requireRecordScope(a,actor);
        verifyBooked(a,input.version());
        if(a.startsAt().isAfter(OffsetDateTime.now())) {
            throw error(HttpStatus.CONFLICT,"COUNSELING_NOT_STARTED","Buổi tư vấn chưa bắt đầu.");
        }
        jdbc.update("""
                INSERT INTO counseling_records(appointment_id,notes,follow_up,recorded_by) VALUES (?,?,?,?)
                """,id,required(input.notes(),4000),optional(input.followUp(),2000),actor.getId());
        jdbc.update("UPDATE counseling_appointments SET status='COMPLETED',version=version+1 WHERE id=?",id);
        audit.record(actor.getId().toString(),"COUNSELOR","COUNSELING_RECORD_SAVED","COUNSELING_APPOINTMENT",
                Long.toString(id),null,null,null,"SUCCESS");
        return one(id,false);
    }

    @Transactional
    SessionRecord record(long id,UserPrincipal actor) {
        requireRecordRole(actor);
        requireRecordScope(one(id,false),actor);
        var row=jdbc.query("""
                SELECT appointment_id,notes,follow_up,recorded_at,recorded_by
                FROM counseling_records WHERE appointment_id=?
                """,(r,n)->new SessionRecord(r.getLong(1),r.getString(2),r.getString(3),
                r.getObject(4,OffsetDateTime.class),r.getObject(5,Long.class)),id)
                .stream().findFirst().orElseThrow(()->error(HttpStatus.NOT_FOUND,"COUNSELING_RECORD_NOT_FOUND","Buổi chưa có hồ sơ."));
        audit.record(actor.getId().toString(),"COUNSELOR","COUNSELING_RECORD_READ","COUNSELING_APPOINTMENT",
                Long.toString(id),null,null,null,"SUCCESS");
        return row;
    }

    @Transactional
    Appointment cancel(long id,Version input,UserPrincipal actor) {
        requireRole(actor);
        var a=one(id,true);
        Long created=jdbc.queryForObject("SELECT created_by FROM counseling_appointments WHERE id=?",Long.class,id);
        boolean own=actor.getId()==a.studentId() && access.role(actor,"student");
        boolean referral=actor.getId().equals(created) && access.homeroom(actor,a.classId());
        if(!principal(actor) && !assigned(a,actor) && !own && !referral) AcademicAccess.denied();
        verifyBooked(a,input.version());
        jdbc.update("UPDATE counseling_appointments SET status='CANCELLED',version=version+1 WHERE id=?",id);
        return one(id,false);
    }

    private Appointment one(long id,boolean lock) {
        return jdbc.query(APPOINTMENTS+" WHERE a.id=?"+(lock?" FOR UPDATE OF a":""),CounselingService::map,id)
                .stream().findFirst().orElseThrow(()->error(HttpStatus.NOT_FOUND,"APPOINTMENT_NOT_FOUND","Không tìm thấy lịch tư vấn."));
    }
    private static Appointment map(ResultSet r,int n)throws SQLException {
        String status=r.getString("status");
        return new Appointment(r.getLong("id"),r.getLong("academic_year_id"),r.getLong("student_id"),r.getString("student_name"),
                r.getLong("class_id"),r.getString("class_name"),r.getLong("counselor_id"),r.getString("counselor_name"),
                r.getObject("starts_at",OffsetDateTime.class),r.getObject("ends_at",OffsetDateTime.class),
                r.getString("location"),status,switch(status){case "COMPLETED"->"Đã tư vấn";case "CANCELLED"->"Đã hủy";default->"Đã đặt";},
                r.getLong("version"));
    }
    private Year year(Long yearId) {
        return jdbc.query("""
                SELECT id,start_date,end_date FROM academic_years WHERE (CAST(? AS bigint) IS NULL AND is_current) OR id=?
                """,(r,n)->new Year(r.getLong(1),r.getObject(2,LocalDate.class),r.getObject(3,LocalDate.class)),yearId,yearId)
                .stream().findFirst().orElseThrow(()->error(HttpStatus.NOT_FOUND,"YEAR_NOT_FOUND","Không tìm thấy năm học."));
    }
    private java.util.Set<Long> accessibleHomerooms(long year,UserPrincipal actor) {
        if(!access.role(actor,"gv_chunhiem")) return java.util.Set.of();
        return jdbc.queryForList("SELECT id FROM classes WHERE academic_year_id=? AND homeroom_teacher_id=?",Long.class,year,actor.getId())
                .stream().filter(id->access.homeroom(actor,id)).collect(java.util.stream.Collectors.toUnmodifiableSet());
    }
    private void requireRole(UserPrincipal a) {
        if(!principal(a) && !access.global(a,COUNSELOR) && !access.role(a,"student","gv_chunhiem")) AcademicAccess.denied();
    }
    private boolean canSeeSchedule(Appointment a,UserPrincipal actor) {
        return principal(actor) || assigned(a,actor) || access.role(actor,"student") && actor.getId()==a.studentId()
                || access.homeroom(actor,a.classId());
    }
    private void requireRecordRole(UserPrincipal a) {
        if(!principal(a) && !access.global(a,COUNSELOR)) AcademicAccess.denied();
    }
    private void requireRecordScope(Appointment a,UserPrincipal actor) {
        if(!principal(actor) && !assigned(a,actor)) AcademicAccess.denied();
    }
    private boolean principal(UserPrincipal a) { return access.global(a,"hieu_truong"); }
    private boolean assigned(Appointment a,UserPrincipal actor) { return access.global(actor,COUNSELOR) && actor.getId()==a.counselorId(); }
    private static void verifyBooked(Appointment a,Long version) {
        if(version==null || version!=a.version()) throw error(HttpStatus.CONFLICT,"STALE_VERSION","Lịch đã thay đổi.");
        if(!"BOOKED".equals(a.status())) throw error(HttpStatus.CONFLICT,"APPOINTMENT_CLOSED","Lịch đã kết thúc hoặc bị hủy.");
    }
    private static long count(List<Appointment> rows,String status) {return rows.stream().filter(x->status.equals(x.status())).count();}
    private static String required(String value,int max) {
        if(value==null || value.isBlank() || value.strip().length()>max) throw invalid();
        return value.strip();
    }
    private static String optional(String value,int max) {return value==null || value.isBlank()?null:required(value,max);}
    private static AppException invalid() { return error(HttpStatus.BAD_REQUEST,"INVALID_COUNSELING_INPUT","Thông tin hoặc thời gian tư vấn không hợp lệ."); }
    private static AppException error(HttpStatus status,String code,String detail) { return new AppException(status,code,detail); }
}
