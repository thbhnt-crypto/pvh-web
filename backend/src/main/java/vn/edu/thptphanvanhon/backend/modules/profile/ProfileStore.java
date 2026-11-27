package vn.edu.thptphanvanhon.backend.modules.profile;

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

@Repository
class ProfileStore {

    private static final String STUDENTS = """
            FROM students s
            JOIN users u ON u.id=s.id
            LEFT JOIN LATERAL (
                SELECT e.class_id, e.status, c.name, c.grade_level, c.homeroom_teacher_id
                FROM enrollments e
                JOIN classes c ON c.id=e.class_id
                JOIN academic_years ay ON ay.id=e.academic_year_id
                WHERE e.student_id=s.id
                ORDER BY ay.is_current DESC, ay.start_date DESC, e.id DESC
                LIMIT 1
            ) roster ON TRUE
            LEFT JOIN users homeroom ON homeroom.id=roster.homeroom_teacher_id
            """;
    private static final String STUDENT_LIST = """
            SELECT s.id, s.student_code, s.moet_student_id, u.full_name, s.gender, s.date_of_birth,
                   roster.class_id, roster.name AS class_name, s.status, s.photo_file_id
            """;
    private static final String STAFF = """
            FROM staff_profiles sp JOIN users u ON u.id=sp.user_id
            LEFT JOIN departments d ON d.id=sp.department_id
            LEFT JOIN subjects subject ON subject.id=sp.main_subject_id
            LEFT JOIN department_members dm ON dm.department_id=d.id AND dm.user_id=u.id
            """;
    private static final String STAFF_LIST = """
            SELECT sp.user_id, sp.staff_code, u.full_name, sp.position, sp.department_id, d.name AS department_name,
                   subject.name AS main_subject, sp.photo_file_id
            """;
    private static final String STUDENT_SORT = " ORDER BY lower(coalesce(s.first_name, u.full_name)), lower(u.full_name), s.id";
    private static final String STAFF_SORT = " ORDER BY lower(coalesce(sp.first_name, u.full_name)), lower(u.full_name), sp.user_id";
    private final NamedParameterJdbcTemplate jdbc;

    ProfileStore(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    record StudentFilter(Long classId, Integer grade, String query, String status, int page, int size) {
    }

    record StaffFilter(String departmentId, String position, String query, int page, int size) {
    }

    ApiResponse<List<Map<String, Object>>> students(ProfileAccess.Students scope, StudentFilter filter) {
        var where = new StringBuilder(" WHERE TRUE");
        Map<String, Object> args = new LinkedHashMap<>();
        if (!scope.schoolReader()) {
            where.append(" AND (s.id IN (:personal) OR (roster.status='STUDYING' AND roster.class_id IN (:classes)))");
            args.put("personal", idsOrSentinel(scope.personal()));
            args.put("classes", idsOrSentinel(scope.classes()));
        }
        exact(where, args, "roster.class_id", "classId", filter.classId());
        exact(where, args, "roster.grade_level", "grade", filter.grade());
        exact(where, args, "s.status", "status", filter.status());
        search(where, args, filter.query(), List.of("u.full_name", "s.student_code", "s.moet_student_id"));
        return page(STUDENT_LIST, STUDENTS + where, STUDENT_SORT, args, filter.page(), filter.size(), ProfileViews::studentList);
    }

    Optional<Map<String, Object>> guardian(long id) {
        return first("""
                SELECT u.full_name, u.email, u.phone FROM users u
                JOIN guardians g ON g.user_id=u.id WHERE u.id=:id
                """, Map.of("id", id));
    }

    List<Map<String, Object>> children(Set<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return rows(STUDENT_LIST + STUDENTS + " WHERE s.id IN (:ids)" + STUDENT_SORT, Map.of("ids", ids)).stream()
                .map(ProfileViews::studentList).toList();
    }

    Optional<Map<String, Object>> student(long id) {
        return first("""
                SELECT s.*, u.full_name, u.phone AS user_phone, roster.class_id,
                       roster.name AS class_name, roster.status AS enrollment_status, homeroom.full_name AS homeroom_teacher
                """ + STUDENTS + " WHERE s.id=:id", Map.of("id", id));
    }

    List<Map<String, Object>> family(long studentId) {
        return rows("""
                SELECT id, relation, full_name, birth_year, occupation, workplace,
                       phone, email, is_primary_contact, guardian_user_id
                FROM student_family_members WHERE student_id=:id ORDER BY is_primary_contact DESC, id
                """, Map.of("id", studentId));
    }

    List<Map<String, Object>> schoolingHistory(long studentId) {
        return rows("""
                SELECT h.effective_date, h.from_status, h.to_status, old.name AS from_class,
                       next.name AS to_class, h.decision_no, h.reason
                FROM student_status_history h
                LEFT JOIN classes old ON old.id=h.from_class_id
                LEFT JOIN classes next ON next.id=h.to_class_id
                WHERE h.student_id=:id ORDER BY h.effective_date DESC, h.id DESC
                """, Map.of("id", studentId));
    }

    boolean reserveVersion(long id, long version) {
        return jdbc.update("""
                UPDATE students SET version=version+1, updated_at=now() WHERE id=:id AND version=:version
                """, Map.of("id", id, "version", version)) == 1;
    }

    void updateContact(long id, ProfileRequests.Contact request) {
        Map<String, ?> args = ProfileViews.fields("id", id, "permanent", request.permanentAddress(),
                "current", request.currentAddress(), "phone", request.phone(), "email", request.personalEmail());
        jdbc.update("""
                UPDATE students SET permanent_address=:permanent, current_address=:current, phone=:phone, personal_email=:email
                WHERE id=:id
                """, args);
    }

    void deleteFamily(long studentId, Set<Long> retained) {
        if (retained.isEmpty()) {
            jdbc.update("DELETE FROM student_family_members WHERE student_id=:student", Map.of("student", studentId));
        } else {
            jdbc.update("DELETE FROM student_family_members WHERE student_id=:student AND id NOT IN (:ids)",
                    Map.of("student", studentId, "ids", retained));
        }
    }

    void saveFamily(long studentId, ProfileRequests.FamilyMember member) {
        Map<String, ?> args = ProfileViews.fields("student", studentId, "id", member.id(), "relation", member.relation(),
                "name", member.fullName().strip(), "birth", member.birthYear(), "occupation", member.occupation(),
                "workplace", member.workplace(), "phone", member.phone(), "email", member.email(), "primary", Boolean.TRUE.equals(member.isPrimaryContact()));
        if (member.id() == null) {
            jdbc.update("""
                    INSERT INTO student_family_members
                        (student_id,relation,full_name,birth_year,occupation,workplace,phone,email,is_primary_contact)
                    VALUES (:student,:relation,:name,:birth,:occupation,:workplace,:phone,:email,:primary)
                    """, args);
        } else {
            jdbc.update("""
                    UPDATE student_family_members SET relation=:relation, full_name=:name, birth_year=:birth,
                        occupation=:occupation, workplace=:workplace, phone=:phone, email=:email, is_primary_contact=:primary
                    WHERE student_id=:student AND id=:id
                    """, args);
        }
    }

    ApiResponse<List<Map<String, Object>>> staff(ProfileAccess.Staff scope, long viewer, StaffFilter filter) {
        var where = new StringBuilder(" WHERE TRUE");
        Map<String, Object> args = new LinkedHashMap<>();
        if (!scope.schoolReader()) {
            where.append(" AND (sp.user_id=:self OR sp.department_id IN (:departments))");
            args.put("self", scope.self() ? viewer : -1L);
            args.put("departments", scope.departments().isEmpty() ? List.of("") : scope.departments());
        }
        exact(where, args, "sp.department_id", "department", filter.departmentId());
        exact(where, args, "sp.position", "position", filter.position());
        search(where, args, filter.query(), List.of("u.full_name", "sp.staff_code", "subject.name"));
        return page(STAFF_LIST, STAFF + where, STAFF_SORT, args, filter.page(), filter.size(), ProfileViews::staffList);
    }

    Optional<Map<String, Object>> staff(long id) {
        return first("""
                SELECT sp.*, u.full_name, u.email, u.phone AS user_phone,
                       d.name AS department_name, dm.role_in_dept, subject.name AS main_subject
                """ + STAFF + " WHERE sp.user_id=:id", Map.of("id", id));
    }

    List<Map<String, Object>> workHistory(long id) {
        return rows("""
                SELECT from_date, to_date, unit, position FROM staff_work_history
                WHERE user_id=:id ORDER BY from_date DESC,id DESC
                """, Map.of("id", id));
    }

    List<Map<String, Object>> rewards(long id) {
        return rows("""
                SELECT year, title, level, decision_no FROM staff_rewards
                WHERE user_id=:id ORDER BY year DESC,id DESC
                """, Map.of("id", id));
    }

    List<Map<String, Object>> teaching(long id) {
        return rows("""
                SELECT c.name AS class_name, s.name AS subject, t.name AS term_name
                FROM teaching_assignments a JOIN classes c ON c.id=a.class_id
                JOIN subjects s ON s.id=a.subject_id JOIN academic_years ay ON ay.id=a.academic_year_id
                LEFT JOIN terms t ON t.id=a.term_id
                WHERE a.teacher_id=:id
                ORDER BY ay.start_date DESC, t.term_number, c.name, s.id
                """, Map.of("id", id));
    }

    private ApiResponse<List<Map<String, Object>>> page(String columns, String from, String order, Map<String, Object> args,
                                                        int page, int size, Function<Map<String, Object>, Map<String, Object>> view) {
        Long count = jdbc.queryForObject("SELECT count(*) " + from, args, Long.class);
        args.put("size", size);
        args.put("offset", (long) page * size);
        List<Map<String, Object>> entries = rows(columns + from + order + " LIMIT :size OFFSET :offset", args)
                .stream().map(view).toList();
        return ApiResponse.ok(entries, new PageMeta(page, size, count, (int) ((count + size - 1) / size)));
    }

    private Optional<Map<String, Object>> first(String sql, Map<String, ?> values) {
        return rows(sql, values).stream().findFirst();
    }

    private List<Map<String, Object>> rows(String sql, Map<String, ?> values) {
        return jdbc.queryForList(sql, values);
    }

    private static List<Long> idsOrSentinel(Set<Long> ids) {
        return ids.isEmpty() ? List.of(-1L) : List.copyOf(ids);
    }

    private static void exact(StringBuilder where, Map<String, Object> args, String column, String parameter, Object value) {
        if (value != null) {
            where.append(" AND ").append(column).append("=:").append(parameter);
            args.put(parameter, value);
        }
    }

    private static void search(StringBuilder where, Map<String, Object> args, String query, List<String> columns) {
        if (query != null && !query.isBlank()) {
            where.append(" AND (").append(String.join(" OR ", columns.stream()
                    .map(column -> "strpos(lower(" + column + "), :query) > 0").toList())).append(')');
            args.put("query", query.strip().toLowerCase(Locale.ROOT));
        }
    }
}
