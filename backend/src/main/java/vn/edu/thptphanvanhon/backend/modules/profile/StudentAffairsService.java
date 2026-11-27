package vn.edu.thptphanvanhon.backend.modules.profile;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.sql.Date;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class StudentAffairsService {

    private static final Set<String> REWARD_LEVELS = Set.of("LOP", "TRUONG", "PHUONG_XA", "THANH_PHO", "QUOC_GIA");
    private static final Set<String> REWARD_STATUSES = Set.of("PROPOSED", "APPROVED", "REJECTED");
    private static final Set<String> DISCIPLINE_FORMS = Set.of("KHIEN_TRACH", "CANH_CAO", "TAM_DINH_CHI");
    private static final Set<String> DISCIPLINE_STATUSES = Set.of("PROPOSED", "ACTIVE", "REJECTED", "REVOKED");

    private final JdbcTemplate jdbc;
    private final AcademicAccess academic;
    private final ProfileAccess profileAccess;
    private final ProfileStore profileStore;
    private final AuditService audit;

    public record RewardInput(
            Long academicYearId,
            @NotBlank @Size(max = 24) String level,
            @NotBlank @Size(max = 255) String title,
            @Size(max = 4000) String content,
            @Size(max = 64) String decisionNo,
            LocalDate decidedAt,
            @Size(max = 20) String status,
            @Size(max = 1000) String reviewNotes,
            @PositiveOrZero Long version
    ) {
    }

    public record DisciplineInput(
            Long academicYearId,
            @NotBlank @Size(max = 24) String form,
            @NotBlank @Size(max = 4000) String reason,
            @Size(max = 64) String decisionNo,
            LocalDate decidedAt,
            @Size(max = 20) String status,
            @PositiveOrZero Long version
    ) {
    }

    public record RevokeDisciplineInput(
            LocalDate revokedAt,
            @NotBlank @Size(max = 1000) String revokeReason,
            @PositiveOrZero Long version
    ) {
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listCombinedForProfileTab(UserPrincipal viewer, long studentId) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        List<Map<String, Object>> combined = new ArrayList<>();
        combined.addAll(loadRewards(studentId, null, ctx.officialOnly()));
        combined.addAll(loadDisciplines(studentId, null, ctx.officialOnly()));
        combined.sort(Comparator.comparing((Map<String, Object> m) -> String.valueOf(m.getOrDefault("effectiveDate", "")), Comparator.reverseOrder())
                .thenComparing(m -> ((Number) m.get("id")).longValue(), Comparator.reverseOrder()));
        return combined;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAffairs(UserPrincipal viewer, long studentId, Long academicYearId) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("studentId", studentId);
        res.put("rewards", loadRewards(studentId, academicYearId, ctx.officialOnly()));
        res.put("disciplines", loadDisciplines(studentId, academicYearId, ctx.officialOnly()));
        res.put("permissions", Map.of(
                "canPropose", ctx.canPropose(),
                "canDecide", ctx.canDecide(),
                "canRevoke", ctx.canDecide()
        ));
        return res;
    }

    @Transactional
    public Map<String, Object> createReward(UserPrincipal viewer, long studentId, RewardInput req) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        if (!ctx.canPropose() && !ctx.canDecide()) {
            throw forbidden("Chỉ GVCN lớp học sinh, Giáo vụ hoặc Ban Giám hiệu mới được tạo khen thưởng.");
        }
        String level = req.level().trim().toUpperCase(Locale.ROOT);
        if (!REWARD_LEVELS.contains(level)) {
            throw badRequest("INVALID_REWARD_LEVEL", "Cấp khen thưởng không hợp lệ: " + level);
        }
        Long yearId = resolveAcademicYear(studentId, req.academicYearId());
        String status = ctx.canDecide()
                ? (req.status() == null || req.status().isBlank() ? "APPROVED" : req.status().trim().toUpperCase(Locale.ROOT))
                : "PROPOSED";
        if (!REWARD_STATUSES.contains(status)) {
            throw badRequest("INVALID_REWARD_STATUS", "Trạng thái khen thưởng không hợp lệ: " + status);
        }
        LocalDate decidedAt = "APPROVED".equals(status)
                ? (req.decidedAt() != null ? req.decidedAt() : LocalDate.now()) : req.decidedAt();
        Long decidedBy = "APPROVED".equals(status) ? viewer.getId() : null;

        Long id = jdbc.queryForObject("""
                INSERT INTO student_rewards (student_id, academic_year_id, level, title, content, decision_no,
                    decided_at, status, proposed_by, decided_by, review_notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class, studentId, yearId, level, req.title().trim(),
                trimNull(req.content()), trimNull(req.decisionNo()),
                decidedAt == null ? null : Date.valueOf(decidedAt),
                status, viewer.getId(), decidedBy, trimNull(req.reviewNotes()));

        recordAudit(viewer, "STUDENT_REWARD_CREATE", id, "{\"studentId\":" + studentId + ",\"status\":\"" + status + "\"}");
        return findReward(studentId, id);
    }

    @Transactional
    public Map<String, Object> updateReward(UserPrincipal viewer, long studentId, long rewardId, RewardInput req) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        Map<String, Object> existing = findRewardRaw(studentId, rewardId);
        String curStatus = (String) existing.get("status");
        Long proposedBy = existing.get("proposed_by") == null ? null : ((Number) existing.get("proposed_by")).longValue();

        boolean isProposerEditingDraft = "PROPOSED".equals(curStatus) && Objects.equals(proposedBy, viewer.getId()) && ctx.canPropose();
        if (!ctx.canDecide() && !isProposerEditingDraft) {
            throw forbidden("Bạn không có quyền cập nhật hoặc duyệt khen thưởng này.");
        }

        String level = req.level().trim().toUpperCase(Locale.ROOT);
        if (!REWARD_LEVELS.contains(level)) {
            throw badRequest("INVALID_REWARD_LEVEL", "Cấp khen thưởng không hợp lệ: " + level);
        }
        String nextStatus = ctx.canDecide() && req.status() != null && !req.status().isBlank()
                ? req.status().trim().toUpperCase(Locale.ROOT) : curStatus;
        if (!REWARD_STATUSES.contains(nextStatus)) {
            throw badRequest("INVALID_REWARD_STATUS", "Trạng thái khen thưởng không hợp lệ: " + nextStatus);
        }
        LocalDate decidedAt = req.decidedAt() != null ? req.decidedAt()
                : ("APPROVED".equals(nextStatus) && existing.get("decided_at") == null ? LocalDate.now()
                : (existing.get("decided_at") == null ? null : ((Date) existing.get("decided_at")).toLocalDate()));
        Long decidedBy = ctx.canDecide() && !"PROPOSED".equals(nextStatus)
                ? viewer.getId()
                : (existing.get("decided_by") == null ? null : ((Number) existing.get("decided_by")).longValue());

        long expectedVersion = req.version() != null ? req.version() : ((Number) existing.get("version")).longValue();
        int updated = jdbc.update("""
                UPDATE student_rewards
                SET level = ?, title = ?, content = ?, decision_no = ?, decided_at = ?,
                    status = ?, decided_by = ?, review_notes = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ? AND student_id = ? AND version = ?
                """, level, req.title().trim(), trimNull(req.content()), trimNull(req.decisionNo()),
                decidedAt == null ? null : Date.valueOf(decidedAt), nextStatus, decidedBy, trimNull(req.reviewNotes()),
                rewardId, studentId, expectedVersion);
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "REWARD_VERSION_CONFLICT", "Bản ghi khen thưởng đã thay đổi. Vui lòng tải lại.");
        }
        recordAudit(viewer, "STUDENT_REWARD_UPDATE", rewardId, "{\"status\":\"" + nextStatus + "\"}");
        return findReward(studentId, rewardId);
    }

    @Transactional
    public void deleteReward(UserPrincipal viewer, long studentId, long rewardId) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        Map<String, Object> existing = findRewardRaw(studentId, rewardId);
        String curStatus = (String) existing.get("status");
        Long proposedBy = existing.get("proposed_by") == null ? null : ((Number) existing.get("proposed_by")).longValue();
        if (!ctx.canDecide() && !("PROPOSED".equals(curStatus) && Objects.equals(proposedBy, viewer.getId()))) {
            throw forbidden("Chỉ Giáo vụ/BGH hoặc người đề xuất (khi đang chờ duyệt) mới được xóa bản ghi này.");
        }
        jdbc.update("DELETE FROM student_rewards WHERE id = ? AND student_id = ?", rewardId, studentId);
        recordAudit(viewer, "STUDENT_REWARD_DELETE", rewardId, "{\"studentId\":" + studentId + "}");
    }

    @Transactional
    public Map<String, Object> createDiscipline(UserPrincipal viewer, long studentId, DisciplineInput req) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        if (!ctx.canProposeDiscipline() && !ctx.canDecide()) {
            throw forbidden("Chỉ GVCN, Giám thị, Giáo vụ hoặc Ban Giám hiệu mới được ghi nhận kỷ luật.");
        }
        String form = req.form().trim().toUpperCase(Locale.ROOT);
        if (!DISCIPLINE_FORMS.contains(form)) {
            throw badRequest("INVALID_DISCIPLINE_FORM", "Hình thức kỷ luật không hợp lệ: " + form);
        }
        Long yearId = resolveAcademicYear(studentId, req.academicYearId());
        String status = ctx.canDecide()
                ? (req.status() == null || req.status().isBlank() ? "ACTIVE" : req.status().trim().toUpperCase(Locale.ROOT))
                : "PROPOSED";
        if (!Set.of("PROPOSED", "ACTIVE").contains(status)) {
            throw badRequest("INVALID_DISCIPLINE_STATUS", "Trạng thái kỷ luật khi tạo không hợp lệ: " + status);
        }
        LocalDate decidedAt = "ACTIVE".equals(status)
                ? (req.decidedAt() != null ? req.decidedAt() : LocalDate.now()) : req.decidedAt();
        Long decidedBy = "ACTIVE".equals(status) ? viewer.getId() : null;

        Long id = jdbc.queryForObject("""
                INSERT INTO student_disciplines (student_id, academic_year_id, form, reason, decision_no,
                    decided_at, status, proposed_by, decided_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class, studentId, yearId, form, req.reason().trim(), trimNull(req.decisionNo()),
                decidedAt == null ? null : Date.valueOf(decidedAt), status, viewer.getId(), decidedBy);

        recordAudit(viewer, "STUDENT_DISCIPLINE_CREATE", id, "{\"studentId\":" + studentId + ",\"form\":\"" + form + "\",\"status\":\"" + status + "\"}");
        return findDiscipline(studentId, id);
    }

    @Transactional
    public Map<String, Object> updateDiscipline(UserPrincipal viewer, long studentId, long disciplineId, DisciplineInput req) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        Map<String, Object> existing = findDisciplineRaw(studentId, disciplineId);
        String curStatus = (String) existing.get("status");
        Long proposedBy = existing.get("proposed_by") == null ? null : ((Number) existing.get("proposed_by")).longValue();
        if ("REVOKED".equals(curStatus)) {
            throw new AppException(HttpStatus.CONFLICT, "DISCIPLINE_ALREADY_REVOKED", "Quyết định kỷ luật đã thu hồi không thể chỉnh sửa.");
        }
        boolean isProposerEditingDraft = "PROPOSED".equals(curStatus) && Objects.equals(proposedBy, viewer.getId()) && ctx.canProposeDiscipline();
        if (!ctx.canDecide() && !isProposerEditingDraft) {
            throw forbidden("Bạn không có quyền cập nhật hoặc duyệt kỷ luật này.");
        }

        String form = req.form().trim().toUpperCase(Locale.ROOT);
        if (!DISCIPLINE_FORMS.contains(form)) {
            throw badRequest("INVALID_DISCIPLINE_FORM", "Hình thức kỷ luật không hợp lệ: " + form);
        }
        String nextStatus = ctx.canDecide() && req.status() != null && !req.status().isBlank()
                ? req.status().trim().toUpperCase(Locale.ROOT) : curStatus;
        if (!DISCIPLINE_STATUSES.contains(nextStatus)) {
            throw badRequest("INVALID_DISCIPLINE_STATUS", "Trạng thái kỷ luật không hợp lệ: " + nextStatus);
        }
        LocalDate decidedAt = req.decidedAt() != null ? req.decidedAt()
                : ("ACTIVE".equals(nextStatus) && existing.get("decided_at") == null ? LocalDate.now()
                : (existing.get("decided_at") == null ? null : ((Date) existing.get("decided_at")).toLocalDate()));
        Long decidedBy = ctx.canDecide() && !"PROPOSED".equals(nextStatus)
                ? viewer.getId()
                : (existing.get("decided_by") == null ? null : ((Number) existing.get("decided_by")).longValue());
        long expectedVersion = req.version() != null ? req.version() : ((Number) existing.get("version")).longValue();

        int updated = jdbc.update("""
                UPDATE student_disciplines
                SET form = ?, reason = ?, decision_no = ?, decided_at = ?, status = ?, decided_by = ?,
                    updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ? AND student_id = ? AND version = ?
                """, form, req.reason().trim(), trimNull(req.decisionNo()),
                decidedAt == null ? null : Date.valueOf(decidedAt), nextStatus, decidedBy,
                disciplineId, studentId, expectedVersion);
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "DISCIPLINE_VERSION_CONFLICT", "Bản ghi kỷ luật đã thay đổi. Vui lòng tải lại.");
        }
        recordAudit(viewer, "STUDENT_DISCIPLINE_UPDATE", disciplineId, "{\"status\":\"" + nextStatus + "\"}");
        return findDiscipline(studentId, disciplineId);
    }

    @Transactional
    public Map<String, Object> revokeDiscipline(UserPrincipal viewer, long studentId, long disciplineId, RevokeDisciplineInput req) {
        AffairsContext ctx = authorizeRead(viewer, studentId);
        if (!ctx.canDecide()) {
            throw forbidden("Chỉ Giáo vụ hoặc Ban Giám hiệu mới có thẩm quyền thu hồi quyết định kỷ luật.");
        }
        Map<String, Object> existing = findDisciplineRaw(studentId, disciplineId);
        if (!"ACTIVE".equals(existing.get("status"))) {
            throw new AppException(HttpStatus.CONFLICT, "DISCIPLINE_NOT_ACTIVE", "Chỉ quyết định kỷ luật đang hiệu lực (ACTIVE) mới được thu hồi.");
        }
        LocalDate revokedAt = req.revokedAt() != null ? req.revokedAt() : LocalDate.now();
        long expectedVersion = req.version() != null ? req.version() : ((Number) existing.get("version")).longValue();

        int updated = jdbc.update("""
                UPDATE student_disciplines
                SET status = 'REVOKED', revoked_at = ?, revoked_by = ?, revoke_reason = ?,
                    updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ? AND student_id = ? AND version = ?
                """, Date.valueOf(revokedAt), viewer.getId(), req.revokeReason().trim(), disciplineId, studentId, expectedVersion);
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "DISCIPLINE_VERSION_CONFLICT", "Bản ghi kỷ luật đã thay đổi. Vui lòng tải lại.");
        }
        recordAudit(viewer, "STUDENT_DISCIPLINE_REVOKE", disciplineId, "{\"studentId\":" + studentId + "}");
        return findDiscipline(studentId, disciplineId);
    }

    private List<Map<String, Object>> loadRewards(long studentId, Long yearId, boolean officialOnly) {
        StringBuilder sql = new StringBuilder("""
                SELECT r.*, ay.name AS year_name, extract(year FROM ay.start_date)::int AS start_year,
                       pu.full_name AS proposed_by_name, du.full_name AS decided_by_name
                FROM student_rewards r
                JOIN academic_years ay ON ay.id = r.academic_year_id
                LEFT JOIN users pu ON pu.id = r.proposed_by
                LEFT JOIN users du ON du.id = r.decided_by
                WHERE r.student_id = ?
                """);
        List<Object> args = new ArrayList<>(List.of(studentId));
        if (yearId != null) {
            sql.append(" AND r.academic_year_id = ?");
            args.add(yearId);
        }
        if (officialOnly) {
            sql.append(" AND r.status = 'APPROVED'");
        }
        sql.append(" ORDER BY COALESCE(r.decided_at, r.created_at::date) DESC, r.id DESC");
        return jdbc.query(sql.toString(), (rs, i) -> {
            Date decided = rs.getDate("decided_at");
            String dateStr = decided != null ? decided.toLocalDate().toString()
                    : rs.getTimestamp("created_at").toInstant().toString().substring(0, 10);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("version", rs.getLong("version"));
            m.put("kind", "REWARD");
            m.put("type", "REWARD");
            m.put("studentId", rs.getLong("student_id"));
            m.put("academicYearId", rs.getLong("academic_year_id"));
            m.put("academicYearName", rs.getString("year_name"));
            m.put("year", rs.getInt("start_year"));
            m.put("level", rs.getString("level"));
            m.put("title", rs.getString("title"));
            m.put("content", rs.getString("content"));
            m.put("reason", rs.getString("content"));
            m.put("decisionNo", rs.getString("decision_no"));
            m.put("decidedAt", decided == null ? null : decided.toLocalDate().toString());
            m.put("date", dateStr);
            m.put("effectiveDate", dateStr);
            m.put("status", rs.getString("status"));
            m.put("proposedBy", rs.getObject("proposed_by") == null ? null : rs.getLong("proposed_by"));
            m.put("proposedByName", rs.getString("proposed_by_name"));
            m.put("decidedBy", rs.getObject("decided_by") == null ? null : rs.getLong("decided_by"));
            m.put("decidedByName", rs.getString("decided_by_name"));
            m.put("reviewNotes", rs.getString("review_notes"));
            return m;
        }, args.toArray());
    }

    private List<Map<String, Object>> loadDisciplines(long studentId, Long yearId, boolean officialOnly) {
        StringBuilder sql = new StringBuilder("""
                SELECT d.*, ay.name AS year_name, extract(year FROM ay.start_date)::int AS start_year,
                       pu.full_name AS proposed_by_name, du.full_name AS decided_by_name, ru.full_name AS revoked_by_name
                FROM student_disciplines d
                JOIN academic_years ay ON ay.id = d.academic_year_id
                LEFT JOIN users pu ON pu.id = d.proposed_by
                LEFT JOIN users du ON du.id = d.decided_by
                LEFT JOIN users ru ON ru.id = d.revoked_by
                WHERE d.student_id = ?
                """);
        List<Object> args = new ArrayList<>(List.of(studentId));
        if (yearId != null) {
            sql.append(" AND d.academic_year_id = ?");
            args.add(yearId);
        }
        if (officialOnly) {
            sql.append(" AND d.status IN ('ACTIVE', 'REVOKED')");
        }
        sql.append(" ORDER BY COALESCE(d.decided_at, d.created_at::date) DESC, d.id DESC");
        return jdbc.query(sql.toString(), (rs, i) -> {
            Date decided = rs.getDate("decided_at");
            Date revoked = rs.getDate("revoked_at");
            String dateStr = decided != null ? decided.toLocalDate().toString()
                    : rs.getTimestamp("created_at").toInstant().toString().substring(0, 10);
            String form = rs.getString("form");
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("version", rs.getLong("version"));
            m.put("kind", "DISCIPLINE");
            m.put("type", "DISCIPLINE");
            m.put("studentId", rs.getLong("student_id"));
            m.put("academicYearId", rs.getLong("academic_year_id"));
            m.put("academicYearName", rs.getString("year_name"));
            m.put("year", rs.getInt("start_year"));
            m.put("form", form);
            m.put("title", disciplineLabel(form));
            m.put("reason", rs.getString("reason"));
            m.put("decisionNo", rs.getString("decision_no"));
            m.put("decidedAt", decided == null ? null : decided.toLocalDate().toString());
            m.put("date", dateStr);
            m.put("effectiveDate", dateStr);
            m.put("status", rs.getString("status"));
            m.put("revokedAt", revoked == null ? null : revoked.toLocalDate().toString());
            m.put("revokeReason", rs.getString("revoke_reason"));
            m.put("revokedByName", rs.getString("revoked_by_name"));
            m.put("proposedBy", rs.getObject("proposed_by") == null ? null : rs.getLong("proposed_by"));
            m.put("proposedByName", rs.getString("proposed_by_name"));
            m.put("decidedBy", rs.getObject("decided_by") == null ? null : rs.getLong("decided_by"));
            m.put("decidedByName", rs.getString("decided_by_name"));
            return m;
        }, args.toArray());
    }

    private Map<String, Object> findReward(long studentId, long rewardId) {
        return loadRewards(studentId, null, false).stream()
                .filter(m -> ((Number) m.get("id")).longValue() == rewardId)
                .findFirst()
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "REWARD_NOT_FOUND", "Không tìm thấy bản ghi khen thưởng."));
    }

    private Map<String, Object> findRewardRaw(long studentId, long rewardId) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM student_rewards WHERE id=? AND student_id=?", rewardId, studentId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "REWARD_NOT_FOUND", "Không tìm thấy bản ghi khen thưởng.");
        }
        return rows.getFirst();
    }

    private Map<String, Object> findDiscipline(long studentId, long disciplineId) {
        return loadDisciplines(studentId, null, false).stream()
                .filter(m -> ((Number) m.get("id")).longValue() == disciplineId)
                .findFirst()
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "DISCIPLINE_NOT_FOUND", "Không tìm thấy bản ghi kỷ luật."));
    }

    private Map<String, Object> findDisciplineRaw(long studentId, long disciplineId) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM student_disciplines WHERE id=? AND student_id=?", disciplineId, studentId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "DISCIPLINE_NOT_FOUND", "Không tìm thấy bản ghi kỷ luật.");
        }
        return rows.getFirst();
    }

    private AffairsContext authorizeRead(UserPrincipal viewer, long studentId) {
        boolean supervisor = academic.global(viewer, "giam_thi");
        var scope = profileAccess.students(viewer);
        if (!scope.canRead() && !supervisor) {
            throw ProfileAccess.outside("Vai trò của bạn không có quyền xem khen thưởng/kỷ luật học sinh.");
        }
        Map<String, Object> row = profileStore.student(studentId).orElseThrow(() ->
                scope.schoolReader() || supervisor || scope.personal().contains(studentId)
                        ? new AppException(HttpStatus.NOT_FOUND, "PROFILE_NOT_FOUND", "Không tìm thấy hồ sơ học sinh.")
                        : ProfileAccess.outside("Bạn không có quyền xem hồ sơ của học sinh này."));

        Long classId = (Long) row.get("class_id");
        boolean studying = "STUDYING".equals(row.get("enrollment_status"));
        boolean homeroom = classId != null && studying && academic.homeroom(viewer, classId);

        if (!supervisor) {
            profileAccess.student(viewer, scope, row);
        }

        boolean canDecide = academic.schoolReader(viewer) || academic.role(viewer, "hieu_truong", "pho_hieu_truong", "principal");
        boolean canPropose = canDecide || homeroom;
        boolean canProposeDiscipline = canPropose || supervisor;
        boolean officialOnly = !canDecide && !homeroom && !supervisor;
        return new AffairsContext(canPropose, canProposeDiscipline, canDecide, officialOnly);
    }

    private Long resolveAcademicYear(long studentId, Long requestedYearId) {
        if (requestedYearId != null) {
            Integer cnt = jdbc.queryForObject("SELECT count(*) FROM academic_years WHERE id=?", Integer.class, requestedYearId);
            if (cnt == null || cnt == 0) {
                throw badRequest("ACADEMIC_YEAR_NOT_FOUND", "Năm học không tồn tại.");
            }
            return requestedYearId;
        }
        List<Long> studentYear = jdbc.queryForList("""
                SELECT e.academic_year_id FROM enrollments e
                JOIN academic_years ay ON ay.id = e.academic_year_id
                WHERE e.student_id = ?
                ORDER BY ay.is_current DESC, ay.start_date DESC LIMIT 1
                """, Long.class, studentId);
        if (!studentYear.isEmpty()) {
            return studentYear.getFirst();
        }
        List<Long> current = jdbc.queryForList("SELECT id FROM academic_years ORDER BY is_current DESC, start_date DESC LIMIT 1", Long.class);
        if (current.isEmpty()) {
            throw badRequest("ACADEMIC_YEAR_NOT_FOUND", "Chưa có năm học trong hệ thống.");
        }
        return current.getFirst();
    }

    private static String disciplineLabel(String form) {
        return switch (form) {
            case "KHIEN_TRACH" -> "Khiển trách";
            case "CANH_CAO" -> "Cảnh cáo";
            case "TAM_DINH_CHI" -> "Tạm dừng học ở trường có thời hạn";
            default -> form;
        };
    }

    private static String trimNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private void recordAudit(UserPrincipal viewer, String action, long id, String metadata) {
        audit.record(viewer.getId().toString(), null, action, "STUDENT_AFFAIRS", Long.toString(id), null, null, metadata, "SUCCESS");
    }

    private static AppException forbidden(String msg) {
        return new AppException(HttpStatus.FORBIDDEN, "PROFILE_FORBIDDEN", msg);
    }

    private static AppException badRequest(String code, String msg) {
        return new AppException(HttpStatus.BAD_REQUEST, code, msg);
    }

    private record AffairsContext(boolean canPropose, boolean canProposeDiscipline, boolean canDecide, boolean officialOnly) {
    }
}
