package vn.edu.thptphanvanhon.backend.modules.rollover;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.core.error.AppException;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import static vn.edu.thptphanvanhon.backend.modules.rollover.RolloverDtos.*;

@Repository
@RequiredArgsConstructor
class RolloverStore {
    private final JdbcTemplate jdbc;

    JdbcTemplate sql() { return jdbc; }

    record Year(long id, String name, LocalDate starts, LocalDate ends, boolean current, boolean closed) {}
    record Pupil(long id, long enrollmentId, long classId, String className, int grade, String combination,
                 String classCombination, Long teacher, String session, String studentStatus, long studentVersion,
                 String promotion, OffsetDateTime resultLockedAt, OffsetDateTime transcriptSignedAt,
                 Integer revision, Boolean graduated, String graduationReference, OffsetDateTime graduationRecordedAt) {}
    record Assignment(long classId, Integer termNumber, String subject, long teacherId) {}

    Year year(long id) {
        return jdbc.query("""
                SELECT y.*,c.academic_year_id IS NOT NULL AS closed FROM academic_years y
                LEFT JOIN year_rollover_closed_years c ON c.academic_year_id=y.id WHERE y.id=?
                """, (r, n) -> new Year(r.getLong("id"), r.getString("name"), r.getObject("start_date", LocalDate.class),
                r.getObject("end_date", LocalDate.class), r.getBoolean("is_current"), r.getBoolean("closed")), id)
                .stream().findFirst().orElseThrow(() -> error(HttpStatus.NOT_FOUND,"YEAR_NOT_FOUND","Không tìm thấy năm học."));
    }

    List<Pupil> pupils(long year) {
        return jdbc.query("""
                SELECT s.id AS pupil,e.id AS enrollment,c.id AS class_id,c.name,c.grade_level,
                    coalesce(sc.code,cc.code) AS combination,cc.code AS class_combo,c.homeroom_teacher_id,c.session,
                    s.status,s.version,r.promotion_status,r.locked_at,t.signed_at,t.revision,
                    g.graduated,g.decision_reference,g.recorded_at
                FROM enrollments e JOIN students s ON s.id=e.student_id JOIN classes c ON c.id=e.class_id
                LEFT JOIN subject_combinations cc ON cc.id=c.combination_id
                LEFT JOIN student_subject_choices ch ON ch.student_id=s.id AND ch.academic_year_id=e.academic_year_id
                LEFT JOIN subject_combinations sc ON sc.id=ch.combination_id
                LEFT JOIN student_year_results r ON r.student_id=s.id AND r.academic_year_id=e.academic_year_id AND r.class_id=e.class_id
                LEFT JOIN LATERAL (SELECT revision,signed_at FROM transcript_signoffs
                    WHERE student_id=s.id AND academic_year_id=e.academic_year_id ORDER BY revision DESC LIMIT 1) t ON true
                LEFT JOIN year_rollover_graduations g ON g.student_id=s.id AND g.academic_year_id=e.academic_year_id
                WHERE e.academic_year_id=? AND e.status='STUDYING' ORDER BY c.grade_level,c.name,s.id
                """, (r, n) -> new Pupil(r.getLong("pupil"), r.getLong("enrollment"), r.getLong("class_id"),
                r.getString("name"), r.getInt("grade_level"), r.getString("combination"), r.getString("class_combo"),
                r.getObject("homeroom_teacher_id", Long.class), r.getString("session"), r.getString("status"),
                r.getLong("version"), r.getString("promotion_status"), r.getObject("locked_at", OffsetDateTime.class),
                r.getObject("signed_at", OffsetDateTime.class), r.getObject("revision", Integer.class),
                r.getObject("graduated", Boolean.class), r.getString("decision_reference"),
                r.getObject("recorded_at", OffsetDateTime.class)), year);
    }

    List<Assignment> assignments(long year) {
        return jdbc.query("""
                SELECT a.class_id,t.term_number,a.subject_id,a.teacher_id FROM teaching_assignments a
                LEFT JOIN terms t ON t.id=a.term_id WHERE a.academic_year_id=?
                ORDER BY a.class_id,t.term_number NULLS FIRST,a.subject_id
                """, (r, n) -> new Assignment(r.getLong(1), r.getObject(2, Integer.class), r.getString(3), r.getLong(4)), year);
    }

    long unlockedGradebooks(long year) {
        return jdbc.queryForObject("""
                WITH expected AS (
                    SELECT DISTINCT a.class_id,t.id AS term_id,a.subject_id
                    FROM teaching_assignments a JOIN terms t ON t.academic_year_id=a.academic_year_id
                        AND (a.term_id IS NULL OR a.term_id=t.id)
                    WHERE a.academic_year_id=? AND EXISTS(SELECT FROM enrollments e WHERE e.class_id=a.class_id AND e.status='STUDYING')
                ), incomplete AS (
                    SELECT e.class_id,e.term_id,e.subject_id FROM expected e LEFT JOIN gradebooks g
                    USING(class_id,term_id,subject_id) WHERE g.status IS NULL OR g.status='OPEN'
                    UNION
                    SELECT g.class_id,g.term_id,g.subject_id FROM gradebooks g JOIN terms t ON t.id=g.term_id
                    WHERE t.academic_year_id=? AND g.status='OPEN'
                )
                SELECT count(*) FROM incomplete
                """, Long.class, year, year);
    }

    List<Run> runs(Long year) {
        return jdbc.query("""
                SELECT * FROM year_rollover_runs WHERE (CAST(? AS bigint) IS NULL OR source_year_id=?)
                ORDER BY confirmed_at DESC,id DESC LIMIT 100
                """, (r, n) -> mapRun(r), year, year);
    }

    Run run(long id) {
        return jdbc.query("SELECT * FROM year_rollover_runs WHERE id=?", (r, n) -> mapRun(r), id)
                .stream().findFirst().orElseThrow(() ->
                        error(HttpStatus.NOT_FOUND,"ROLLOVER_NOT_FOUND","Không tìm thấy lần kết chuyển."));
    }

    Run confirmed(long sourceId, String token) {
        return jdbc.query("""
                SELECT * FROM year_rollover_runs WHERE source_year_id=? AND preview_token=? AND status='CONFIRMED'
                """, (r, n) -> mapRun(r), sourceId, token).stream().findFirst().orElse(null);
    }

    private static Run mapRun(java.sql.ResultSet r) throws java.sql.SQLException {
        String status = r.getString("status");
        return new Run(r.getLong("id"),r.getLong("source_year_id"),r.getObject("target_year_id", Long.class),
                r.getString("target_year_name"),status,"UNDONE".equals(status) ? "Đã hoàn tác" : "Đã kết chuyển",
                new Counts(r.getInt("promoted"),r.getInt("retained"),r.getInt("graduated")),r.getInt("assignment_count"),
                r.getObject("confirmed_at",OffsetDateTime.class),r.getObject("undo_deadline",OffsetDateTime.class),
                r.getObject("undone_at",OffsetDateTime.class),r.getString("undo_reason"));
    }

    void serialize() {
        jdbc.query("SELECT pg_advisory_xact_lock(96125010)", rs -> null);
        jdbc.execute("SET LOCAL lock_timeout='8s'");
    }

    void stabilizeSchoolState() {
        jdbc.execute("""
                LOCK TABLE academic_years,terms,classes,enrollments,students,teaching_assignments,subject_combinations,
                    subject_combination_items,subject_combination_study_topics,student_subject_choices,
                    assessments,scores,score_change_requests,gradebooks,subject_term_results,subject_year_results,
                    student_term_results,student_year_results,transcript_signoffs,attendance_sessions,attendance_records,
                    attendance_changes,leave_requests,student_rewards,student_disciplines,dept_plans,timetable_requirements,
                    teacher_unavailability,timetable_constraints,timetable_versions,timetable_entries,timetable_violations,
                    year_rollover_graduations,student_status_history,user_role_scopes
                IN SHARE ROW EXCLUSIVE MODE
                """);
    }

    void lockTargetParents(long year) {
        jdbc.query("SELECT id FROM academic_years WHERE id=? FOR UPDATE", rs -> null, year);
        for (String table : List.of("terms","classes","enrollments","teaching_assignments","subject_combinations")) {
            jdbc.query("SELECT id FROM " + table + " WHERE academic_year_id=? FOR UPDATE", rs -> null, year);
        }
    }

    Long currentTerm() {
        return jdbc.query("SELECT id FROM terms WHERE is_current", (r,n) -> r.getLong(1)).stream().findFirst().orElse(null);
    }

    boolean legacyTargetUnchanged(long target,String expectedName) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT FROM academic_years WHERE id=? AND name=? AND is_current
                    AND updated_at=created_at)
                """,Boolean.class,target,expectedName));
    }

    String fingerprint(long year, boolean gradebooks) {
        String base = jdbc.queryForObject("""
                SELECT jsonb_build_object(
                    'year',q.y,
                    'terms',(SELECT jsonb_agg(t ORDER BY t.id) FROM terms t WHERE t.academic_year_id=q.y),
                    'classes',(SELECT jsonb_agg(c ORDER BY c.id) FROM classes c WHERE c.academic_year_id=q.y),
                    'enrollments',(SELECT jsonb_agg(e ORDER BY e.id) FROM enrollments e WHERE e.academic_year_id=q.y),
                    'assignments',(SELECT jsonb_agg(a ORDER BY a.id) FROM teaching_assignments a WHERE a.academic_year_id=q.y),
                    'combinations',(SELECT jsonb_agg(c ORDER BY c.id) FROM subject_combinations c WHERE c.academic_year_id=q.y),
                    'items',(SELECT jsonb_agg(i ORDER BY i.combination_id,i.subject_id)
                        FROM subject_combination_items i JOIN subject_combinations c ON c.id=i.combination_id WHERE c.academic_year_id=q.y),
                    'topics',(SELECT jsonb_agg(i ORDER BY i.combination_id,i.ordinal,i.subject_id)
                        FROM subject_combination_study_topics i JOIN subject_combinations c ON c.id=i.combination_id WHERE c.academic_year_id=q.y),
                    'choices',(SELECT jsonb_agg(s ORDER BY s.student_id) FROM student_subject_choices s WHERE s.academic_year_id=q.y),
                    'books',(SELECT jsonb_agg(g ORDER BY g.class_id,g.term_id,g.subject_id)
                        FROM gradebooks g JOIN terms t ON t.id=g.term_id WHERE t.academic_year_id=q.y AND q.books)
                )::text FROM (SELECT CAST(? AS bigint) AS y,CAST(? AS boolean) AS books) q
                """, String.class, year, gradebooks);
        return vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter.digest(base);
    }

    static AppException error(HttpStatus status, String code, String message) {
        return new AppException(status, code, message);
    }
}
