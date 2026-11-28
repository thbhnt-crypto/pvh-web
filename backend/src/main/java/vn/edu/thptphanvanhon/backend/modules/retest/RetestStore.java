package vn.edu.thptphanvanhon.backend.modules.retest;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.Comment;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.Result;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import static vn.edu.thptphanvanhon.backend.modules.retest.RetestDtos.*;

@Repository
@RequiredArgsConstructor
class RetestStore {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    private static final String CASE_SELECT = """
            SELECT k.*,s.student_code,u.full_name,c.name,c.grade_level,
                (SELECT max(revision) FROM retest_revisions v WHERE v.academic_year_id=k.academic_year_id
                  AND v.student_id=k.student_id) AS latest_revision
            FROM retest_cases k JOIN students s ON s.id=k.student_id JOIN users u ON u.id=s.id
            JOIN classes c ON c.id=k.class_id WHERE k.academic_year_id=?
            """;

    record Year(long id, LocalDate ends, boolean closed) {}
    record Annual(String learning, String conduct, String promotion, Integer excused, Integer unexcused, boolean locked, long classId) {}
    record AnnualSubject(String subjectId, Result result) {}

    JdbcTemplate sql() { return jdbc; }

    Year year(long id) {
        return jdbc.query("""
                SELECT y.id,y.end_date, EXISTS(SELECT FROM year_rollover_closed_years k WHERE k.academic_year_id=y.id)
                FROM academic_years y WHERE y.id=?
                """, (r,n) -> new Year(r.getLong(1),r.getObject(2,LocalDate.class),r.getBoolean(3)),id)
                .stream().findFirst().orElseThrow(() -> error(HttpStatus.NOT_FOUND,"YEAR_NOT_FOUND","Không tìm thấy năm học."));
    }

    Case one(long year, long pupil, boolean lock) {
        return jdbc.query(CASE_SELECT + " AND k.student_id=?" + (lock ? " FOR UPDATE OF k" : ""),
                RetestStore::mapCase,year,pupil).stream().findFirst().orElseThrow(() ->
                error(HttpStatus.NOT_FOUND,"RETEST_CASE_NOT_FOUND","Không tìm thấy hồ sơ kiểm tra lại."));
    }

    List<Case> cases(long year, Long cls, String status) {
        return jdbc.query(CASE_SELECT + """
                AND (CAST(? AS bigint) IS NULL OR k.class_id=?)
                AND (CAST(? AS text) IS NULL OR k.status=?)
                ORDER BY c.name,u.full_name,k.student_id
                """,RetestStore::mapCase,year,cls,cls,status,status);
    }

    private static Case mapCase(ResultSet r, int index) throws SQLException {
        String status = r.getString("status");
        return new Case(r.getLong("student_id"),r.getString("student_code"),r.getString("full_name"),r.getLong("class_id"),
                r.getString("name"),r.getInt("grade_level"),r.getLong("version"),status,
                "FINALIZED".equals(status) ? "Đã xét lại" : "Chờ xét lại",
                r.getString("original_learning"),r.getString("original_conduct"),r.getString("original_promotion"),
                r.getInt("absence_sessions"),new Training(r.getBoolean("requires_training"),r.getString("training_result"),
                r.getString("training_notes"),r.getBoolean("guardian_confirmed"),r.getObject("training_at",OffsetDateTime.class)),
                List.of(),r.getObject("latest_revision",Integer.class));
    }

    List<Subject> subjects(long year, long pupil) {
        return jdbc.query("""
                SELECT r.*,s.name,s.evaluation_mode FROM retest_subjects r JOIN subjects s ON s.id=r.subject_id
                WHERE r.academic_year_id=? AND r.student_id=? ORDER BY s.name,s.id
                """,(r,n) -> new Subject(r.getString("subject_id"),r.getString("name"),r.getString("evaluation_mode"),
                r.getBigDecimal("original_score"),r.getString("original_comment"),r.getObject("starts_at",OffsetDateTime.class),
                r.getString("location"),r.getBigDecimal("score"),r.getString("comment_result"),r.getString("notes")),year,pupil);
    }

    Case details(long year, Case row) {
        return new Case(row.studentId(),row.studentCode(),row.fullName(),row.classId(),row.className(),row.gradeLevel(),
                row.version(),row.status(),row.statusLabel(),row.originalLearningResult(),row.originalConductResult(),
                row.originalPromotionStatus(),row.absenceSessions(),row.training(),subjects(year,row.studentId()),row.latestRevision());
    }

    Subject subject(long year,long pupil,String id) {
        return subjects(year,pupil).stream().filter(s -> s.subjectId().equals(id)).findFirst().orElseThrow(() ->
                error(HttpStatus.NOT_FOUND,"RETEST_SUBJECT_NOT_FOUND","Môn này không thuộc diện kiểm tra lại của học sinh."));
    }

    List<Schedule> schedule(long year,Long cls) {
        return jdbc.query("""
                SELECT k.student_id,s.student_code,u.full_name,c.id,c.name,r.subject_id,b.name,r.starts_at,r.location
                FROM retest_subjects r JOIN retest_cases k USING(academic_year_id,student_id)
                JOIN students s ON s.id=k.student_id JOIN users u ON u.id=s.id JOIN classes c ON c.id=k.class_id
                JOIN subjects b ON b.id=r.subject_id
                WHERE r.academic_year_id=? AND r.starts_at IS NOT NULL
                  AND (CAST(? AS bigint) IS NULL OR k.class_id=?)
                ORDER BY r.starts_at,r.subject_id,c.name,u.full_name,k.student_id
                """, (r,n) -> new Schedule(r.getLong(1),r.getString(2),r.getString(3),r.getLong(4),r.getString(5),
                r.getString(6),r.getString(7),r.getObject(8,OffsetDateTime.class),r.getString(9)),year,cls,cls);
    }

    Annual annual(long year, long pupil, boolean lock) {
        return jdbc.query("""
                SELECT learning_result,conduct_result,promotion_status,excused_absences,unexcused_absences,locked_at,class_id
                FROM student_year_results WHERE academic_year_id=? AND student_id=?
                """ + (lock ? " FOR UPDATE" : ""),(r,n) -> new Annual(r.getString(1),r.getString(2),r.getString(3),
                r.getObject(4,Integer.class),r.getObject(5,Integer.class),r.getObject(6,OffsetDateTime.class)!=null,r.getLong(7)),
                year,pupil).stream().findFirst().orElse(null);
    }

    List<AnnualSubject> annualSubjects(long year, long pupil, boolean lock) {
        return jdbc.query("""
                SELECT subject_id,avg_score,comment_value,is_complete FROM subject_year_results
                WHERE academic_year_id=? AND student_id=? AND subject_id<>'CHUYEN_DE' ORDER BY subject_id
                """ + (lock ? " FOR UPDATE" : ""),(r,n) -> {
            String comment = r.getString(3);
            return new AnnualSubject(r.getString(1),new Result(r.getBigDecimal(2),comment == null ? null : Comment.valueOf(comment),
                    r.getBoolean(4) && (r.getBigDecimal(2) != null || comment != null)));
        },year,pupil);
    }

    String snapshot(long year, long pupil) {
        return jdbc.queryForObject("""
                SELECT jsonb_build_object(
                  'annual',(SELECT to_jsonb(summary) FROM student_year_results summary
                     WHERE summary.academic_year_id=q.wanted_year AND summary.student_id=q.wanted_student),
                  'subjects',(SELECT jsonb_agg(to_jsonb(subject_result) ORDER BY subject_result.subject_id)
                     FROM subject_year_results subject_result
                     WHERE subject_result.academic_year_id=q.wanted_year AND subject_result.student_id=q.wanted_student)
                )::text FROM (SELECT CAST(? AS bigint) wanted_year,CAST(? AS bigint) wanted_student) q
                """,String.class,year,pupil);
    }

    List<Revision> revisions(long year,long pupil) {
        return jdbc.query("""
                SELECT * FROM retest_revisions WHERE academic_year_id=? AND student_id=? ORDER BY revision DESC
                """,(r,n) -> new Revision(r.getInt("revision"),r.getLong("case_version"),
                json.readTree(r.getString("before_snapshot")),json.readTree(r.getString("after_snapshot")),r.getString("outcome"),
                r.getString("reason"),r.getObject("reviewed_at",OffsetDateTime.class),r.getObject("reviewed_by",Long.class)),year,pupil);
    }

    static AppException error(HttpStatus status,String code,String message) { return new AppException(status,code,message); }
}
