package vn.edu.thptphanvanhon.backend.modules.clubs;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
@RequiredArgsConstructor
@Transactional(readOnly=true)
class ClubService {
    private final JdbcTemplate jdbc;
    private final AcademicAccess access;
    private static final List<String> STATES=List.of("OPEN","CLOSED");
    private static final List<String> ATTENDANCE=List.of("PRESENT","ABSENT","EXCUSED");
    private static final String CLUBS="""
            SELECT c.*,u.full_name AS leader_name,people.members,people.joined,
                (SELECT count(*) FROM school_club_meetings m WHERE m.club_id=c.id) AS meetings
            FROM school_clubs c JOIN users u ON u.id=c.leader_id
            CROSS JOIN LATERAL (
                SELECT count(*)::int AS members,coalesce(bool_or(m.student_id=?),false) AS joined
                FROM school_club_memberships m WHERE m.club_id=c.id AND m.left_at IS NULL
            ) people
            """;

    record Club(long id,long yearId,String name,String description,long leaderId,String leaderName,String scheduleText,
                String status,String statusLabel,int capacity,int memberCount,boolean joined,long version) {}
    record ClubInput(Long yearId,String name,String description,Long leaderId,String scheduleText,
                     int capacity,String status,Long version) {}
    record Join(Boolean joined) {}
    record Meeting(long id,String title,OffsetDateTime startsAt,OffsetDateTime endsAt,String location,long version) {}
    record MeetingInput(String title,OffsetDateTime startsAt,OffsetDateTime endsAt,String location) {}
    record AttendanceItem(long studentId,String studentName,String status,String statusLabel) {}
    record AttendanceChange(Long studentId,String status) {}
    record AttendanceInput(Long version,List<AttendanceChange> items) {}
    record Attendance(Meeting meeting,List<AttendanceItem> items) {}
    record PupilClubs(long studentId,String studentName,List<String> clubNames) {}
    record Detail(Club club,List<Meeting> meetings) {}
    record Summary(int clubs,long open,long activeMemberships,long meetings) {}
    record Page(List<Club> items,Summary summary) {}
    record Paged(Page body,PageMeta meta) {}
    private record Row(Club club,long meetings) {}
    private record Year(long id,LocalDate start,LocalDate end) {}

    Paged list(Long year,String status,String q,int page,int size,UserPrincipal actor) {
        requireReader(actor);
        if(page<1 || size<1 || size>100 || status!=null && !STATES.contains(status)) throw bad();
        String term=optional(q,120);
        long yearId=year(year).id();
        var all=jdbc.query(CLUBS+"""
                WHERE c.academic_year_id=? AND (CAST(? AS varchar) IS NULL OR c.status=?)
                  AND (CAST(? AS varchar) IS NULL OR strpos(lower(c.name),lower(?))>0)
                ORDER BY lower(c.name),c.id
                """,ClubService::map,actor.getId(),yearId,status,status,term,term);
        var summary=new Summary(all.size(),all.stream().filter(c->"OPEN".equals(c.club().status())).count(),
                all.stream().mapToLong(c->c.club().memberCount()).sum(),all.stream().mapToLong(Row::meetings).sum());
        var items=all.stream().skip((long)(page-1)*size).limit(size).map(Row::club).toList();
        return new Paged(new Page(items,summary),new PageMeta(page,size,all.size(),Math.ceilDiv(all.size(),size)));
    }

    Detail detail(long id,UserPrincipal actor) {
        requireReader(actor);
        Club c=club(id,actor,false);
        var meetings=jdbc.query("""
                SELECT * FROM school_club_meetings WHERE club_id=? ORDER BY starts_at,id
                """,ClubService::mapMeeting,id);
        return new Detail(c,meetings);
    }

    @Transactional
    Club create(ClubInput f,UserPrincipal actor) {
        if(!manager(actor)) AcademicAccess.denied();
        if(f.yearId()==null || f.leaderId()==null) throw bad();
        year(f.yearId());
        requireStaff(f.leaderId());
        validateClub(f);
        try{
            long id=jdbc.queryForObject("""
                    INSERT INTO school_clubs(academic_year_id,name,description,leader_id,schedule_text,capacity,status)
                    VALUES (?,?,?,?,?,?,?) RETURNING id
                    """,Long.class,f.yearId(),required(f.name(),120),optional(f.description(),1500),f.leaderId(),
                    required(f.scheduleText(),240),f.capacity(),f.status());
            return club(id,actor,false);
        }catch(DuplicateKeyException duplicate){throw conflict("CLUB_EXISTS","Năm học đã có câu lạc bộ cùng tên.");}
    }

    @Transactional
    Club update(long id,ClubInput input,UserPrincipal actor) {
        Club c=club(id,actor,true);
        requireManage(c,actor);
        version(c.version(),input.version());
        validateClub(input);
        if(input.yearId()==null || input.yearId()!=c.yearId() || input.leaderId()==null) throw bad();
        if(!manager(actor) && input.leaderId()!=c.leaderId()) AcademicAccess.denied();
        if(input.capacity()<c.memberCount()) throw conflict("CLUB_CAPACITY","Sức chứa thấp hơn số thành viên.");
        requireStaff(input.leaderId());
        try{
            jdbc.update("""
                    UPDATE school_clubs SET name=?,description=?,leader_id=?,schedule_text=?,capacity=?,status=?,version=version+1
                    WHERE id=?
                    """,required(input.name(),120),optional(input.description(),1500),input.leaderId(),
                    required(input.scheduleText(),240),input.capacity(),input.status(),id);
        }catch(DuplicateKeyException duplicate){throw conflict("CLUB_EXISTS","Năm học đã có câu lạc bộ cùng tên.");}
        return club(id,actor,false);
    }

    @Transactional
    Club membership(long id,Boolean joined,UserPrincipal actor) {
        if(!access.role(actor,"student")) AcademicAccess.denied();
        if(joined==null) throw bad();
        Club c=club(id,actor,true);
        if(c.joined()==joined) return c;
        if(joined){
            if(!"OPEN".equals(c.status())) throw conflict("CLUB_CLOSED","Câu lạc bộ đã đóng đăng ký.");
            if(!Boolean.TRUE.equals(jdbc.queryForObject("""
                    SELECT EXISTS(SELECT FROM enrollments WHERE student_id=? AND academic_year_id=? AND status='STUDYING')
                    """,Boolean.class,actor.getId(),c.yearId()))) AcademicAccess.denied();
            if(c.memberCount()>=c.capacity()) throw conflict("CLUB_FULL","Câu lạc bộ đã đủ số lượng.");
            jdbc.update("INSERT INTO school_club_memberships(club_id,student_id) VALUES (?,?)",id,actor.getId());
        }else{
            jdbc.update("""
                    UPDATE school_club_memberships SET left_at=now() WHERE club_id=? AND student_id=? AND left_at IS NULL
                    """,id,actor.getId());
        }
        return club(id,actor,false);
    }

    @Transactional
    Meeting meeting(long id,MeetingInput input,UserPrincipal actor) {
        Club c=club(id,actor,true);
        requireManage(c,actor);
        var schoolYear=year(c.yearId());
        if(input.startsAt()==null || input.endsAt()==null || !input.endsAt().isAfter(input.startsAt())
                || localDay(input.startsAt()).isBefore(schoolYear.start()) || localDay(input.endsAt()).isAfter(schoolYear.end())) throw bad();
        if(Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT FROM school_club_meetings WHERE club_id=? AND starts_at<? AND ends_at>?)
                """,Boolean.class,id,input.endsAt(),input.startsAt()))) throw conflict("CLUB_MEETING_OVERLAP","Trùng lịch sinh hoạt câu lạc bộ.");
        return jdbc.query("""
                INSERT INTO school_club_meetings(club_id,title,starts_at,ends_at,location) VALUES (?,?,?,?,?) RETURNING *
                """,ClubService::mapMeeting,id,required(input.title(),160),input.startsAt(),input.endsAt(),required(input.location(),120))
                .getFirst();
    }

    Attendance attendance(long id,long meetingId,UserPrincipal actor) {
        Club c=club(id,actor,false);
        requireManage(c,actor);
        return new Attendance(meeting(id,meetingId,false),roster(meetingId));
    }

    @Transactional
    Attendance takeAttendance(long id,long meetingId,AttendanceInput input,UserPrincipal actor) {
        Club c=club(id,actor,true);
        requireManage(c,actor);
        Meeting meeting=meeting(id,meetingId,true);
        version(meeting.version(),input.version());
        if(meeting.startsAt().isAfter(OffsetDateTime.now())) throw conflict("MEETING_NOT_STARTED","Buổi sinh hoạt chưa bắt đầu.");
        if(input.items()==null || input.items().isEmpty() || input.items().size()>500) throw bad();
        var eligible=roster(meetingId).stream().map(AttendanceItem::studentId)
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
        var seen=new HashSet<Long>();
        for(var entry:input.items()){
            if(entry==null || entry.studentId()==null || !seen.add(entry.studentId()) || !eligible.contains(entry.studentId())
                    || entry.status()==null || !ATTENDANCE.contains(entry.status())) throw bad();
        }
        jdbc.batchUpdate("""
                INSERT INTO school_club_attendance(meeting_id,student_id,status,recorded_by) VALUES (?,?,?,?)
                ON CONFLICT(meeting_id,student_id) DO UPDATE SET status=excluded.status,
                    recorded_by=excluded.recorded_by,recorded_at=now()
                """,input.items().stream().map(x->new Object[]{meetingId,x.studentId(),x.status(),actor.getId()}).toList());
        jdbc.update("UPDATE school_club_meetings SET version=version+1 WHERE id=?",meetingId);
        return new Attendance(meeting(id,meetingId,false),roster(meetingId));
    }

    List<PupilClubs> classClubs(long classId,UserPrincipal actor) {
        if(!access.homeroom(actor,classId)) AcademicAccess.denied();
        return jdbc.query("""
                SELECT e.student_id,u.full_name,
                       array_agg(c.name::text ORDER BY c.name) FILTER (WHERE c.id IS NOT NULL) AS clubs
                FROM enrollments e JOIN users u ON u.id=e.student_id
                LEFT JOIN school_club_memberships m ON m.student_id=e.student_id AND m.left_at IS NULL
                LEFT JOIN school_clubs c ON c.id=m.club_id AND c.academic_year_id=e.academic_year_id
                WHERE e.class_id=? AND e.status='STUDYING'
                GROUP BY e.student_id,u.full_name ORDER BY u.full_name,e.student_id
                """,(r,n)->new PupilClubs(r.getLong(1),r.getString(2),r.getArray(3)==null?List.of()
                :List.of((String[])r.getArray(3).getArray())),classId);
    }

    private List<AttendanceItem> roster(long meetingId) {
        return jdbc.query("""
                SELECT DISTINCT m.student_id,u.full_name,a.status
                FROM school_club_meetings b JOIN school_club_memberships m ON m.club_id=b.club_id
                JOIN users u ON u.id=m.student_id
                LEFT JOIN school_club_attendance a ON a.meeting_id=b.id AND a.student_id=m.student_id
                WHERE b.id=? AND m.joined_at<=b.starts_at AND (m.left_at IS NULL OR m.left_at>b.starts_at)
                ORDER BY u.full_name,m.student_id
                """,(r,n)->{
                    String status=Objects.requireNonNullElse(r.getString(3),"NOT_RECORDED");
                    return new AttendanceItem(r.getLong(1),r.getString(2),status,switch(status){
                        case "PRESENT"->"Có mặt";case "ABSENT"->"Vắng";case "EXCUSED"->"Vắng có phép";
                        default->"Chưa điểm danh";});
                },meetingId);
    }

    private Club club(long id,UserPrincipal actor,boolean lock) {
        // Lock the club in a separate statement so the member counter uses a fresh snapshot after waiting.
        if(lock)jdbc.query("SELECT id FROM school_clubs WHERE id=? FOR UPDATE",(r,n)->r.getLong(1),id);
        return jdbc.query(CLUBS+" WHERE c.id=?",ClubService::map,actor.getId(),id).stream().findFirst().map(Row::club)
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"CLUB_NOT_FOUND","Không tìm thấy câu lạc bộ."));
    }
    private Meeting meeting(long club,long id,boolean lock) {
        return jdbc.query("SELECT * FROM school_club_meetings WHERE id=? AND club_id=?"+(lock?" FOR UPDATE":""),
                ClubService::mapMeeting,id,club).stream().findFirst().orElseThrow(()->
                error(HttpStatus.NOT_FOUND,"CLUB_MEETING_NOT_FOUND","Không tìm thấy buổi sinh hoạt."));
    }
    private static Row map(ResultSet r,int n)throws SQLException{
        String status=r.getString("status");
        return new Row(new Club(r.getLong("id"),r.getLong("academic_year_id"),r.getString("name"),r.getString("description"),
                r.getLong("leader_id"),r.getString("leader_name"),r.getString("schedule_text"),status,
                "OPEN".equals(status)?"Đang hoạt động":"Đã đóng",r.getInt("capacity"),r.getInt("members"),r.getBoolean("joined"),
                r.getLong("version")),r.getLong("meetings"));
    }
    private static Meeting mapMeeting(ResultSet r,int n)throws SQLException {
        return new Meeting(r.getLong("id"),r.getString("title"),r.getObject("starts_at",OffsetDateTime.class),
                r.getObject("ends_at",OffsetDateTime.class),r.getString("location"),r.getLong("version"));
    }
    private Year year(Long year) {
        return jdbc.query("""
                SELECT id,start_date,end_date FROM academic_years WHERE (CAST(? AS bigint) IS NULL AND is_current) OR id=?
                """,(r,n)->new Year(r.getLong(1),r.getObject(2,LocalDate.class),r.getObject(3,LocalDate.class)),year,year)
                .stream().findFirst().orElseThrow(()->error(HttpStatus.NOT_FOUND,"YEAR_NOT_FOUND","Không tìm thấy năm học."));
    }
    private void requireStaff(long id) {
        if(!Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT FROM staff_profiles p JOIN users u ON u.id=p.user_id WHERE u.id=? AND u.status='ACTIVE')
                """,Boolean.class,id))) throw bad();
    }
    private void requireReader(UserPrincipal a) {
        if(!manager(a) && !access.role(a,"student","teacher","gv_bomon","gv_chunhiem","to_truong","to_pho")
                && !Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT FROM school_clubs WHERE leader_id=?)",
                Boolean.class,a.getId()))) AcademicAccess.denied();
    }
    private boolean manager(UserPrincipal a) { return access.global(a,"principal","doan_truong"); }
    private void requireManage(Club c,UserPrincipal a) {
        if(!manager(a) && a.getId()!=c.leaderId()) AcademicAccess.denied();
    }
    private static void validateClub(ClubInput input){
        if(input.capacity()<1 || input.capacity()>500 || input.status()==null || !STATES.contains(input.status())) throw bad();
    }
    private static void version(long current,Long given) {
        if(given==null || given!=current)throw conflict("STALE_VERSION","Dữ liệu đã thay đổi. Vui lòng tải lại.");
    }
    private static LocalDate localDay(OffsetDateTime t) { return t.atZoneSameInstant(ExcelStyleKit.VN_ZONE).toLocalDate(); }
    private static String required(String value,int max) {
        if(value==null || value.isBlank() || value.strip().length()>max)throw bad();
        return value.strip();
    }
    private static String optional(String value,int max){return value==null || value.isBlank()?null:required(value,max);}
    private static AppException bad(){return error(HttpStatus.BAD_REQUEST,"INVALID_CLUB_INPUT","Thông tin câu lạc bộ hoặc điểm danh không hợp lệ.");}
    private static AppException conflict(String code,String msg){return error(HttpStatus.CONFLICT,code,msg);}
    private static AppException error(HttpStatus status,String code,String msg){return new AppException(status,code,msg);}
}
