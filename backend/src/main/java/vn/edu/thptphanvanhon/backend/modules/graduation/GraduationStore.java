package vn.edu.thptphanvanhon.backend.modules.graduation;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static vn.edu.thptphanvanhon.backend.modules.graduation.GraduationDtos.*;

@Repository
@RequiredArgsConstructor
class GraduationStore {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    private static final String EXAM_SELECT = """
            SELECT e.*,y.start_date,
                EXISTS (SELECT FROM year_rollover_closed_years z WHERE z.academic_year_id=y.id) AS closed,
                EXISTS (SELECT FROM graduation_candidates c WHERE c.exam_id=e.id)
                  AND NOT EXISTS (SELECT FROM graduation_candidates c WHERE c.exam_id=e.id AND c.status<>'DECIDED') AS finished
            FROM graduation_exams e JOIN academic_years y ON y.id=e.academic_year_id
            """;

    private static final String CANDIDATE_SELECT = """
            SELECT g.*,s.student_code,s.date_of_birth,s.identity_number,u.full_name,
                   c.id AS current_class_id,c.name AS class_name,d.graduated
            FROM graduation_candidates g JOIN students s ON s.id=g.student_id JOIN users u ON u.id=s.id
            JOIN enrollments e ON e.student_id=g.student_id AND e.academic_year_id=g.academic_year_id
                AND e.status IN ('STUDYING','GRADUATED')
            JOIN classes c ON c.id=e.class_id AND c.grade_level=12
            LEFT JOIN year_rollover_graduations d ON d.academic_year_id=g.academic_year_id AND d.student_id=g.student_id
              AND d.decision_reference=g.decision_reference WHERE g.exam_id=?
            """;

    record ExamRow(long id,long year,String name,LocalDate yearStart,LocalDate opens,
                   LocalDate closes,LocalDate examDate,String technologyTrack,boolean demo,boolean closed,boolean finished) {
        Exam dto() {
            var now = LocalDate.now(ExcelStyleKit.VN_ZONE);
            String status = finished ? "FINALIZED" : now.isBefore(opens) ? "PENDING" : !now.isAfter(closes)
                    ? "REGISTRATION" : now.isBefore(examDate) ? "READY" : "RESULTS";
            return new Exam(id,year,name,opens,closes,examDate,technologyTrack,demo,status,GraduationRules.label(status));
        }
    }

    record CandidateRow(long studentId,String studentCode,String fullName,LocalDate birth,String identity,long classId,
                        String className,String status,long version,List<String> electives,Documents documents,BigDecimal priority,
                        BigDecimal incentive,Result result,Decision decision) {}

    record Academic(int grade,BigDecimal average,boolean signed,String source,String learning,String conduct,
                    Integer absences,String promotion,boolean locked) {}

    JdbcTemplate sql() { return jdbc; }

    ExamRow exam(long id) {
        return jdbc.query(EXAM_SELECT + " WHERE e.id=?",GraduationStore::mapExam,id).stream().findFirst()
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND,"GRADUATION_EXAM_NOT_FOUND","Không tìm thấy kỳ thi tốt nghiệp."));
    }

    List<ExamRow> exams(Long year) {
        return jdbc.query(EXAM_SELECT + """
                WHERE CAST(? AS bigint) IS NULL OR e.academic_year_id=? ORDER BY e.exam_date DESC,e.id
                """,GraduationStore::mapExam,year,year);
    }

    List<ExamRow> studentExams(long pupil) {
        return jdbc.query(EXAM_SELECT + """
                WHERE EXISTS(
                    SELECT FROM graduation_candidates g
                    JOIN enrollments n ON n.student_id=g.student_id AND n.academic_year_id=g.academic_year_id
                        AND n.status IN ('STUDYING','GRADUATED')
                    JOIN classes c ON c.id=n.class_id AND c.grade_level=12
                    WHERE g.exam_id=e.id AND g.student_id=?
                )
                ORDER BY e.exam_date DESC,e.id
                """,GraduationStore::mapExam,pupil);
    }

    private static ExamRow mapExam(ResultSet r,int index) throws SQLException {
        return new ExamRow(r.getLong("id"),r.getLong("academic_year_id"),r.getString("name"),
                r.getObject("start_date",LocalDate.class),
                r.getObject("registration_opens",LocalDate.class),r.getObject("registration_closes",LocalDate.class),
                r.getObject("exam_date",LocalDate.class),r.getString("technology_track"),r.getBoolean("demo"),
                r.getBoolean("closed"),r.getBoolean("finished"));
    }

    CandidateRow one(long exam,long pupil,boolean lock) {
        return jdbc.query(CANDIDATE_SELECT + " AND g.student_id=?" + (lock ? " FOR UPDATE OF g,e" : ""),
                this::mapCandidate,exam,pupil).stream().findFirst().orElseThrow(() ->
                error(HttpStatus.NOT_FOUND,"GRADUATION_CANDIDATE_NOT_FOUND","Không tìm thấy hồ sơ đăng ký dự thi."));
    }

    List<CandidateRow> candidates(long exam,Long cls,String status) {
        return jdbc.query(CANDIDATE_SELECT + """
                AND (CAST(? AS bigint) IS NULL OR c.id=?)
                AND (CAST(? AS text) IS NULL OR g.status=?) ORDER BY c.name,u.full_name,g.student_id
                """,this::mapCandidate,exam,cls,cls,status,status);
    }

    private CandidateRow mapCandidate(ResultSet r,int index) throws SQLException {
        String decisionRef = r.getString("decision_reference");
        Boolean graduated = r.getObject("graduated",Boolean.class);
        String first = r.getString("elective_first");
        String raw = r.getString("exam_scores");
        String number = r.getString("exam_number");
        return new CandidateRow(r.getLong("student_id"),r.getString("student_code"),r.getString("full_name"),
                r.getObject("date_of_birth",LocalDate.class),r.getString("identity_number"),r.getLong("current_class_id"),
                r.getString("class_name"),r.getString("status"),r.getLong("version"),
                first==null ? List.of() : List.of(first,r.getString("elective_second")),
                new Documents(r.getBoolean("has_application"),r.getBoolean("has_photo"),r.getBoolean("identity_verified"),
                        r.getBoolean("awards_evidence")),r.getBigDecimal("priority_points"),r.getBigDecimal("incentive_points"),
                number==null ? null : new Result(number,
                raw==null ? List.of() : json.readValue(raw,new TypeReference<List<Score>>() {}),r.getBoolean("absent"),
                r.getBoolean("cancelled"),r.getBigDecimal("exam_average"),r.getBigDecimal("school_average"),
                r.getBigDecimal("graduation_score"),r.getObject("recommended_graduated",Boolean.class)),
                decisionRef==null || graduated==null ? null : new Decision(graduated,decisionRef,r.getObject("decision_date",LocalDate.class)));
    }

    Set<String> taught(ExamRow exam,CandidateRow c) {
        return Set.copyOf(jdbc.queryForList("""
                SELECT s.id FROM enrollments e JOIN classes c ON c.id=e.class_id
                LEFT JOIN student_subject_choices x ON x.student_id=e.student_id AND x.academic_year_id=e.academic_year_id
                CROSS JOIN subjects s
                WHERE e.academic_year_id=? AND e.student_id=? AND e.class_id=? AND c.grade_level=12
                  AND (s.id='SU' OR EXISTS (SELECT FROM subject_combination_items i
                          WHERE i.combination_id=coalesce(x.combination_id,c.combination_id) AND i.subject_id=s.id)
                       OR (coalesce(x.combination_id,c.combination_id) IS NULL AND EXISTS
                          (SELECT FROM teaching_assignments a WHERE a.class_id=c.id AND a.subject_id=s.id
                               AND a.academic_year_id=e.academic_year_id)))
                """,String.class,exam.year(),c.studentId(),c.classId()));
    }

    List<Academic> academics(ExamRow exam,long student) {
        var records = new ArrayList<>(jdbc.query("""
                WITH history AS (
                  SELECT DISTINCT ON (c.grade_level) c.grade_level,e.academic_year_id,e.student_id,c.id AS class_id
                  FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN academic_years y ON y.id=e.academic_year_id
                  WHERE e.student_id=? AND e.status IN ('STUDYING','GRADUATED') AND c.grade_level BETWEEN 10 AND 12
                    AND y.start_date<=? AND (c.grade_level<>12 OR e.academic_year_id=?)
                  ORDER BY c.grade_level,y.start_date DESC,y.id DESC
                )
                SELECT h.grade_level,
                   CASE WHEN coalesce(points.incomplete,0)=0 THEN points.average END AS average,
                   sg.signed_at IS NOT NULL AS signed,
                   CASE WHEN retest.after_snapshot IS NOT NULL THEN 'RETEST_REVISION' ELSE 'TRANSCRIPT' END AS source,
                   coalesce(retest.after_snapshot->'annual'->>'learning_result',r.learning_result) AS learning,
                   coalesce(retest.after_snapshot->'annual'->>'conduct_result',r.conduct_result) AS conduct,
                   r.excused_absences+r.unexcused_absences AS absences,
                   coalesce(retest.after_snapshot->'annual'->>'promotion_status',r.promotion_status) AS promotion,
                   r.locked_at IS NOT NULL AS locked
                FROM history h LEFT JOIN student_year_results r ON r.academic_year_id=h.academic_year_id
                    AND r.student_id=h.student_id AND r.class_id=h.class_id
                LEFT JOIN LATERAL (SELECT revision,signed_at FROM transcript_signoffs s WHERE s.academic_year_id=h.academic_year_id
                    AND s.student_id=h.student_id ORDER BY revision DESC LIMIT 1) sg ON true
                LEFT JOIN LATERAL (SELECT v.after_snapshot FROM retest_revisions v WHERE v.academic_year_id=h.academic_year_id
                    AND v.student_id=h.student_id AND v.revision=sg.revision LIMIT 1) retest ON true
                LEFT JOIN LATERAL (
                     SELECT round(avg(COALESCE((sm.subject->>'avg_score')::numeric,a.avg_score)),2) AS average,
                        count(*) FILTER (WHERE NOT a.is_complete) AS incomplete
                     FROM subject_year_results a LEFT JOIN LATERAL (
                         SELECT part AS subject FROM jsonb_array_elements(retest.after_snapshot->'subjects') part
                         WHERE part->>'subject_id'=a.subject_id LIMIT 1
                     ) sm ON true
                     WHERE a.student_id=h.student_id AND a.academic_year_id=h.academic_year_id AND a.subject_id<>'CHUYEN_DE'
                ) points ON true ORDER BY h.grade_level
                """,(r,n) -> new Academic(r.getInt("grade_level"),r.getBigDecimal("average"),r.getBoolean("signed"),
                r.getString("source"),r.getString("learning"),r.getString("conduct"),r.getObject("absences",Integer.class),
                r.getString("promotion"),r.getBoolean("locked")),student,exam.yearStart(),exam.year()));
        if (exam.demo()) {
            var archived = jdbc.query("""
                    SELECT * FROM graduation_archive_years WHERE exam_id=? AND student_id=? ORDER BY grade_level
                    """,(r,n) -> new Academic(r.getInt("grade_level"),r.getBigDecimal("average"),true,"DEMO_ARCHIVE",
                    r.getString("learning_result"),r.getString("conduct_result"),r.getInt("absence_sessions"),
                    r.getString("promotion_status"),true),exam.id(),student);
            for (var row : archived) {
                if (records.stream().noneMatch(r -> r.grade()==row.grade())) records.add(row);
            }
        }
        records.sort(java.util.Comparator.comparingInt(Academic::grade));
        return List.copyOf(records);
    }

    String scoresJson(List<Score> scores) { return json.writeValueAsString(scores); }

    static AppException error(HttpStatus status,String code,String message) { return new AppException(status,code,message); }
}
