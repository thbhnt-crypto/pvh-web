package vn.edu.thptphanvanhon.backend.modules.academic.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/academic/subject-combinations")
@RequiredArgsConstructor
public class SubjectCombinationController {

    private final JdbcTemplate jdbc;
    private final AcademicAccess access;

    public record SubjectCombinationDto(
            long id,
            long academicYearId,
            String code,
            String name,
            List<String> electiveSubjects,
            List<String> studyTopicSubjects
    ) {}

    public record CreateCombinationRequest(
            @NotNull Long academicYearId,
            @NotBlank String code,
            @NotBlank String name,
            @NotEmpty List<String> electiveSubjectIds,
            List<String> studyTopicSubjectIds
    ) {}

    public record UpdateStudyTopicsRequest(
            @NotEmpty List<String> studyTopicSubjectIds
    ) {}

    @GetMapping
    public ApiResponse<List<SubjectCombinationDto>> listCombinations(
            Authentication auth,
            @RequestParam(required = false) Long academicYearId) {
        access.principal(auth);
        StringBuilder sql = new StringBuilder("""
                SELECT sc.id, sc.academic_year_id, sc.code, sc.name
                FROM subject_combinations sc
                JOIN academic_years ay ON ay.id = sc.academic_year_id
                """);
        List<Object> params = new ArrayList<>();
        if (academicYearId != null) {
            sql.append(" WHERE sc.academic_year_id = ? ");
            params.add(academicYearId);
        }
        sql.append(" ORDER BY ay.start_date DESC, sc.code ASC ");

        List<Map<String, Object>> rows = jdbc.queryForList(sql.toString(), params.toArray());
        List<SubjectCombinationDto> out = new ArrayList<>(rows.size());
        for (Map<String, Object> r : rows) {
            long id = ((Number) r.get("id")).longValue();
            out.add(loadDto(id, ((Number) r.get("academic_year_id")).longValue(),
                    String.valueOf(r.get("code")), String.valueOf(r.get("name"))));
        }
        return ApiResponse.ok(out);
    }

    @PostMapping
    @Transactional
    public ResponseEntity<ApiResponse<SubjectCombinationDto>> createCombination(
            Authentication auth,
            @Valid @RequestBody CreateCombinationRequest req) {
        requireAdminOrAcademicManager(access.principal(auth));
        Long id = jdbc.queryForObject("""
                INSERT INTO subject_combinations (academic_year_id, code, name)
                VALUES (?, ?, ?)
                RETURNING id
                """, Long.class, req.academicYearId(), req.code().strip(), req.name().strip());

        for (String sub : new LinkedHashSet<>(req.electiveSubjectIds())) {
            jdbc.update("INSERT INTO subject_combination_items (combination_id, subject_id) VALUES (?, ?)",
                    id, sub.strip().toUpperCase(Locale.ROOT));
        }
        List<String> topics = (req.studyTopicSubjectIds() != null && !req.studyTopicSubjectIds().isEmpty())
                ? req.studyTopicSubjectIds()
                : req.electiveSubjectIds().stream().limit(3).toList();
        saveStudyTopics(id, topics);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created(loadDto(id, req.academicYearId(), req.code().strip(), req.name().strip())));
    }

    @PutMapping("/{id}/study-topics")
    @Transactional
    public ApiResponse<SubjectCombinationDto> updateStudyTopics(
            Authentication auth,
            @PathVariable long id,
            @Valid @RequestBody UpdateStudyTopicsRequest req) {
        requireAdminOrAcademicManager(access.principal(auth));
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM subject_combinations WHERE id = ?", id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "COMBINATION_NOT_FOUND", "Không tìm thấy tổ hợp môn học.");
        }
        saveStudyTopics(id, req.studyTopicSubjectIds());
        Map<String, Object> r = rows.getFirst();
        return ApiResponse.ok(loadDto(id, ((Number) r.get("academic_year_id")).longValue(),
                String.valueOf(r.get("code")), String.valueOf(r.get("name"))));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteCombination(Authentication auth, @PathVariable long id) {
        requireAdminOrAcademicManager(access.principal(auth));
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT id FROM subject_combinations WHERE id = ?", id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "COMBINATION_NOT_FOUND", "Không tìm thấy tổ hợp môn học.");
        }
        Long refs = jdbc.queryForObject("""
                SELECT (SELECT COUNT(*) FROM classes WHERE combination_id = ?)
                     + (SELECT COUNT(*) FROM student_subject_choices WHERE combination_id = ?)
                """, Long.class, id, id);
        if (refs != null && refs > 0) {
            throw new AppException(HttpStatus.CONFLICT, "COMBINATION_IN_USE",
                    "Không thể xóa tổ hợp môn đang được gán cho lớp hoặc học sinh.");
        }
        jdbc.update("DELETE FROM subject_combination_study_topics WHERE combination_id = ?", id);
        jdbc.update("DELETE FROM subject_combination_items WHERE combination_id = ?", id);
        jdbc.update("DELETE FROM subject_combinations WHERE id = ?", id);
    }

    private void saveStudyTopics(long combinationId, List<String> rawTopics) {
        List<String> dedup = rawTopics.stream()
                .map(s -> s.strip().toUpperCase(Locale.ROOT))
                .distinct()
                .toList();
        if (dedup.size() != 3) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STUDY_TOPICS_COUNT",
                    "Theo CT 2018 và Điều 6 Thông tư 22, mỗi tổ hợp lựa chọn đúng 3 môn học có cụm chuyên đề học tập.");
        }
        for (String subj : dedup) {
            List<String> modes = jdbc.queryForList("SELECT evaluation_mode FROM subjects WHERE id = ?", String.class, subj);
            if (modes.isEmpty() || !"SCORE".equals(modes.getFirst()) || "CHUYEN_DE".equals(subj)) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STUDY_TOPIC_SUBJECT",
                        "Môn chuyên đề học tập phải là môn đánh giá bằng điểm số hợp lệ: " + subj);
            }
        }
        jdbc.update("DELETE FROM subject_combination_study_topics WHERE combination_id = ?", combinationId);
        for (int i = 0; i < 3; i++) {
            jdbc.update("""
                    INSERT INTO subject_combination_study_topics (combination_id, subject_id, ordinal)
                    VALUES (?, ?, ?)
                    """, combinationId, dedup.get(i), (short) (i + 1));
        }
    }

    private SubjectCombinationDto loadDto(long id, long yearId, String code, String name) {
        List<String> electives = jdbc.queryForList(
                "SELECT subject_id FROM subject_combination_items WHERE combination_id = ? ORDER BY subject_id ASC",
                String.class, id);
        List<String> topics = jdbc.queryForList(
                "SELECT subject_id FROM subject_combination_study_topics WHERE combination_id = ? ORDER BY ordinal ASC, subject_id ASC",
                String.class, id);
        if (topics.isEmpty()) {
            topics = electives.stream().limit(3).toList();
        }
        return new SubjectCombinationDto(id, yearId, code, name, electives, topics);
    }

    private static void requireAdminOrAcademicManager(UserPrincipal viewer) {
        Set<String> allowed = Set.of("giao_vu", "hieu_truong", "pho_hieu_truong", "principal");
        boolean ok = viewer != null && (
                (viewer.getGrants() != null && viewer.getGrants().stream().anyMatch(g -> allowed.contains(g.getRoleId())))
                || (viewer.getAuthorities() != null && viewer.getAuthorities().stream()
                        .anyMatch(a -> allowed.contains(a.getAuthority().replaceFirst("^ROLE_", "").toLowerCase(Locale.ROOT))))
        );
        if (!ok) {
            throw new AppException(HttpStatus.FORBIDDEN, "FORBIDDEN",
                    "Chỉ Giáo vụ hoặc Ban Giám hiệu mới có quyền cấu hình tổ hợp và cụm chuyên đề học tập.");
        }
    }
}
