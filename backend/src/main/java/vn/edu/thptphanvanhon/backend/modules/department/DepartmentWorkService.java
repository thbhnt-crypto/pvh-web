package vn.edu.thptphanvanhon.backend.modules.department;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.department.DepartmentDtos.*;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.DepartmentDto;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.DepartmentMemberDto;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.UpdateDepartmentMembersRequest;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DepartmentWorkService {

    private static final Set<String> PLAN_TYPES = Set.of("TEACHING", "MEETING");
    private static final Set<String> PLAN_PERIODS = Set.of("YEAR", "MONTH", "WEEK");
    private static final Set<String> PLAN_STATUSES = Set.of("DRAFT", "SUBMITTED", "APPROVED_BY_HEAD", "APPROVED_BY_VP", "REJECTED");
    private static final Set<String> MEETING_STATUSES = Set.of("SCHEDULED", "DONE", "CANCELLED");
    private static final Set<String> ATTENDANCE_VALUES = Set.of("PRESENT", "EXCUSED", "ABSENT");

    private final JdbcTemplate jdbc;
    private final AcademicAccess academic;
    private final AuditService audit;

    @Transactional(readOnly = true)
    public List<DepartmentDto> listDepartments(UserPrincipal viewer, String typeFilter) {
        boolean schoolViewer = isSchoolViewer(viewer);
        Set<String> myDepts = schoolViewer ? Set.of() : userDepartments(viewer);
        if (!schoolViewer && myDepts.isEmpty()) {
            throw forbidden("Tài khoản của bạn không thuộc tổ chuyên môn hoặc bộ phận nào.");
        }

        String normalizedType = normalizeDeptTypeFilter(typeFilter);
        StringBuilder sql = new StringBuilder("""
                SELECT d.id, d.code, d.name, d.type, d.leader_id, u.full_name AS leader_name,
                       d.description, d.contact_email, d.contact_phone,
                       (SELECT count(*) FROM department_members dm WHERE dm.department_id = d.id) AS member_count
                FROM departments d
                LEFT JOIN users u ON u.id = d.leader_id
                WHERE d.is_active = TRUE
                """);
        List<Object> args = new ArrayList<>();
        if (normalizedType != null) {
            sql.append(" AND d.type = ?");
            args.add(normalizedType);
        }
        if (!schoolViewer) {
            String placeholders = String.join(",", myDepts.stream().map(x -> "?").toList());
            sql.append(" AND d.id IN (").append(placeholders).append(")");
            args.addAll(myDepts);
        }
        sql.append(" ORDER BY (d.type = 'ACADEMIC') DESC, d.name, d.id");

        return jdbc.query(sql.toString(), (rs, rowNum) -> DepartmentDto.builder()
                .id(rs.getString("id"))
                .code(rs.getString("code"))
                .name(rs.getString("name"))
                .type(rs.getString("type"))
                .leaderId(rs.getObject("leader_id") == null ? null : rs.getLong("leader_id"))
                .leaderName(rs.getString("leader_name"))
                .memberCount(rs.getInt("member_count"))
                .description(rs.getString("description"))
                .contactEmail(rs.getString("contact_email"))
                .contactPhone(rs.getString("contact_phone"))
                .build(), args.toArray());
    }

    @Transactional(readOnly = true)
    public List<DepartmentMemberDto> listDepartmentMembersScoped(UserPrincipal viewer, String deptId) {
        requireDeptRead(viewer, deptId);
        return jdbc.query("""
                SELECT dm.user_id, u.full_name, dm.role_in_dept
                FROM department_members dm
                JOIN users u ON u.id = dm.user_id
                WHERE dm.department_id = ?
                ORDER BY CASE dm.role_in_dept WHEN 'HEAD' THEN 1 WHEN 'DEPUTY' THEN 2 ELSE 3 END, u.full_name
                """, (rs, i) -> DepartmentMemberDto.builder()
                .userId(rs.getLong("user_id"))
                .fullName(rs.getString("full_name"))
                .roleInDept(rs.getString("role_in_dept"))
                .build(), deptId);
    }

    @Transactional(readOnly = true)
    public DepartmentDetailDto getDepartmentDetail(UserPrincipal viewer, String deptId) {
        DeptRow dept = requireDeptRead(viewer, deptId);
        boolean schoolEditor = isSchoolAdminOrLeader(viewer);
        List<MemberDetailDto> members = jdbc.query("""
                SELECT dm.user_id, sp.staff_code, u.full_name, u.email,
                       COALESCE(sp.phone, u.phone) AS phone,
                       sp.position, sp.main_subject_id, s.name AS main_subject_name, dm.role_in_dept
                FROM department_members dm
                JOIN users u ON u.id = dm.user_id
                LEFT JOIN staff_profiles sp ON sp.user_id = dm.user_id
                LEFT JOIN subjects s ON s.id = sp.main_subject_id
                WHERE dm.department_id = ?
                ORDER BY CASE dm.role_in_dept WHEN 'HEAD' THEN 1 WHEN 'DEPUTY' THEN 2 ELSE 3 END, u.full_name, dm.user_id
                """, (rs, i) -> {
            long uid = rs.getLong("user_id");
            String rawPhone = rs.getString("phone");
            boolean canSeeRawPhone = schoolEditor || (viewer != null && Objects.equals(viewer.getId(), uid));
            return new MemberDetailDto(
                    uid,
                    rs.getString("staff_code"),
                    rs.getString("full_name"),
                    rs.getString("email"),
                    maskPhone(rawPhone, canSeeRawPhone),
                    rs.getString("position"),
                    rs.getString("main_subject_id"),
                    rs.getString("main_subject_name"),
                    rs.getString("role_in_dept")
            );
        }, deptId);

        LeaderSummary head = members.stream()
                .filter(m -> "HEAD".equals(m.roleInDept()))
                .map(m -> new LeaderSummary(m.userId(), m.staffCode(), m.fullName()))
                .findFirst().orElse(null);
        List<LeaderSummary> deputies = members.stream()
                .filter(m -> "DEPUTY".equals(m.roleInDept()))
                .map(m -> new LeaderSummary(m.userId(), m.staffCode(), m.fullName()))
                .toList();

        DeptPermissionsDto perms = computePermissions(viewer, deptId);
        return new DepartmentDetailDto(
                dept.id(), dept.code(), dept.name(), dept.type(),
                dept.description(), dept.contactEmail(), dept.contactPhone(),
                members.size(), head, deputies, members, perms
        );
    }

    @Transactional
    public DepartmentDto updateDepartmentFlexible(String deptId, Map<String, Object> body, UserPrincipal viewer) {
        DeptRow dept = findDept(deptId);
        boolean schoolAdmin = isSchoolAdminOrLeader(viewer);
        boolean isHead = isHeadOf(viewer, deptId);
        if (!schoolAdmin && !isHead) {
            throw forbidden("Chỉ Ban Giám hiệu, quản trị viên hoặc Tổ trưởng tổ này mới được cập nhật thông tin tổ.");
        }

        String newCode = schoolAdmin && hasNonBlank(body, "code")
                ? String.valueOf(body.get("code")).trim().toUpperCase(Locale.ROOT) : dept.code();
        String newName = schoolAdmin && hasNonBlank(body, "name")
                ? String.valueOf(body.get("name")).trim() : dept.name();
        String newType = schoolAdmin && hasNonBlank(body, "type")
                ? normalizeStoredType(String.valueOf(body.get("type"))) : dept.type();
        Long newLeader = schoolAdmin && body.containsKey("leaderId")
                ? (body.get("leaderId") == null ? null : ((Number) body.get("leaderId")).longValue()) : dept.leaderId();

        String description = body.containsKey("description") ? nullableString(body.get("description"), 4000) : dept.description();
        String email = body.containsKey("contactEmail") ? nullableString(body.get("contactEmail"), 128) : dept.contactEmail();
        String phone = body.containsKey("contactPhone") ? nullableString(body.get("contactPhone"), 20) : dept.contactPhone();

        if (!newCode.equalsIgnoreCase(dept.code())) {
            Integer dup = jdbc.queryForObject("SELECT count(*) FROM departments WHERE upper(code)=? AND id<>?", Integer.class, newCode, deptId);
            if (dup != null && dup > 0) {
                throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_DEPARTMENT_CODE", "Mã code phòng ban đã tồn tại: " + newCode);
            }
        }
        if (newLeader != null) {
            Integer exists = jdbc.queryForObject("SELECT count(*) FROM users WHERE id=?", Integer.class, newLeader);
            if (exists == null || exists == 0) {
                throw new AppException(HttpStatus.BAD_REQUEST, "LEADER_NOT_FOUND", "Trưởng tổ/phòng ban không tồn tại");
            }
        }

        jdbc.update("""
                UPDATE departments
                SET code = ?, name = ?, type = ?, leader_id = ?, description = ?, contact_email = ?, contact_phone = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, newCode, newName, newType, newLeader, description, email, phone, deptId);

        recordAudit(viewer, "DEPARTMENT_UPDATE", "DEPARTMENT", deptId, "{\"code\":\"" + newCode + "\"}");
        DeptRow updated = findDept(deptId);
        Integer count = jdbc.queryForObject("SELECT count(*) FROM department_members WHERE department_id=?", Integer.class, deptId);
        return DepartmentDto.builder()
                .id(updated.id()).code(updated.code()).name(updated.name()).type(updated.type())
                .leaderId(updated.leaderId()).memberCount(count == null ? 0 : count)
                .description(updated.description()).contactEmail(updated.contactEmail()).contactPhone(updated.contactPhone())
                .build();
    }

    @Transactional
    public void updateDepartmentMembersM4(String deptId, UpdateDepartmentMembersRequest request, UserPrincipal viewer) {
        if (!isSchoolViewer(viewer)) {
            throw forbidden("Chỉ Ban Giám hiệu, Giáo vụ hoặc Quản trị viên mới được phân bổ thành viên tổ.");
        }
        DeptRow dept = findDept(deptId);
        Set<Long> seen = new HashSet<>();
        Long headUserId = null;
        for (var item : request.getMembers()) {
            if (!seen.add(item.getUserId())) {
                throw new AppException(HttpStatus.BAD_REQUEST, "DUPLICATE_MEMBER",
                        "Người dùng " + item.getUserId() + " xuất hiện nhiều lần trong danh sách thành viên.");
            }
            String role = item.getRoleInDept().trim().toUpperCase(Locale.ROOT);
            if (!Set.of("HEAD", "DEPUTY", "MEMBER").contains(role)) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_DEPT_ROLE", "Vai trò trong tổ không hợp lệ: " + role);
            }
            if ("HEAD".equals(role)) {
                if (headUserId != null) {
                    throw new AppException(HttpStatus.BAD_REQUEST, "MULTIPLE_HEADS", "Mỗi tổ chỉ được có tối đa 01 Tổ trưởng (HEAD).");
                }
                headUserId = item.getUserId();
            }
        }
        if (!seen.isEmpty()) {
            String placeholders = String.join(",", seen.stream().map(x -> "?").toList());
            Integer found = jdbc.queryForObject("SELECT count(*) FROM users WHERE id IN (" + placeholders + ")", Integer.class, seen.toArray());
            if (found == null || found != seen.size()) {
                throw new AppException(HttpStatus.BAD_REQUEST, "USER_NOT_FOUND", "Một hoặc nhiều người dùng trong danh sách không tồn tại.");
            }
            if ("ACADEMIC".equals(dept.type())) {
                // Đảm bảo mỗi GV chỉ thuộc đúng 1 tổ chuyên môn đang hoạt động: gỡ khỏi tổ ACADEMIC khác
                List<Object> params = new ArrayList<>();
                params.add(deptId);
                params.addAll(seen);
                jdbc.update("""
                        DELETE FROM department_members dm
                        USING departments d
                        WHERE dm.department_id = d.id
                          AND d.is_active = TRUE
                          AND d.type = 'ACADEMIC'
                          AND dm.department_id <> ?
                          AND dm.user_id IN (""" + placeholders + ")", params.toArray());
            }
        }

        jdbc.update("DELETE FROM department_members WHERE department_id = ?", deptId);
        jdbc.update("DELETE FROM user_role_scopes WHERE scope_type = 'DEPARTMENT' AND scope_id = ? AND role_id IN ('to_truong','to_pho')", deptId);

        for (var item : request.getMembers()) {
            String role = item.getRoleInDept().trim().toUpperCase(Locale.ROOT);
            jdbc.update("INSERT INTO department_members(department_id, user_id, role_in_dept) VALUES (?,?,?)",
                    deptId, item.getUserId(), role);
            if ("ACADEMIC".equals(dept.type())) {
                String pos = "HEAD".equals(role) ? "TO_TRUONG" : ("DEPUTY".equals(role) ? "TO_PHO" : "GIAO_VIEN");
                jdbc.update("UPDATE staff_profiles SET department_id = ?, position = CASE WHEN position IN ('HIEU_TRUONG','PHO_HIEU_TRUONG') THEN position ELSE ? END WHERE user_id = ?",
                        deptId, pos, item.getUserId());
            }
            if ("HEAD".equals(role)) {
                jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?,'to_truong','DEPARTMENT',?) ON CONFLICT DO NOTHING",
                        item.getUserId(), deptId);
            } else if ("DEPUTY".equals(role)) {
                jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?,'to_pho','DEPARTMENT',?) ON CONFLICT DO NOTHING",
                        item.getUserId(), deptId);
            }
        }

        jdbc.update("UPDATE departments SET leader_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", headUserId, deptId);
        recordAudit(viewer, "DEPARTMENT_MEMBERS_UPDATE", "DEPARTMENT", deptId, "{\"memberCount\":" + request.getMembers().size() + "}");
    }

    @Transactional(readOnly = true)
    public List<TeachingAssignmentView> listAssignments(UserPrincipal viewer, String deptId, Long academicYearId, Long termId) {
        requireDeptRead(viewer, deptId);
        Long targetYear = resolveAcademicYearId(academicYearId);
        StringBuilder sql = new StringBuilder("""
                SELECT ta.id, ta.academic_year_id, ay.name AS year_name,
                       ta.term_id, t.name AS term_name,
                       ta.class_id, c.name AS class_name, c.grade_level,
                       ta.subject_id, s.name AS subject_name, s.periods_per_week,
                       ta.teacher_id, u.full_name AS teacher_name
                FROM teaching_assignments ta
                JOIN academic_years ay ON ay.id = ta.academic_year_id
                LEFT JOIN terms t ON t.id = ta.term_id
                JOIN classes c ON c.id = ta.class_id
                JOIN subjects s ON s.id = ta.subject_id
                JOIN users u ON u.id = ta.teacher_id
                WHERE (EXISTS (SELECT 1 FROM department_members dm WHERE dm.department_id = ? AND dm.user_id = ta.teacher_id)
                       OR s.department_id = ?)
                """);
        List<Object> args = new ArrayList<>(List.of(deptId, deptId));
        if (targetYear != null) {
            sql.append(" AND ta.academic_year_id = ?");
            args.add(targetYear);
        }
        if (termId != null) {
            sql.append(" AND ta.term_id = ?");
            args.add(termId);
        }
        sql.append(" ORDER BY ay.start_date DESC, COALESCE(t.term_number, 0), c.grade_level, c.name, s.id");

        return jdbc.query(sql.toString(), (rs, i) -> new TeachingAssignmentView(
                rs.getLong("id"),
                rs.getLong("academic_year_id"),
                rs.getString("year_name"),
                rs.getObject("term_id") == null ? null : rs.getLong("term_id"),
                rs.getString("term_name"),
                rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getInt("grade_level"),
                rs.getString("subject_id"),
                rs.getString("subject_name"),
                rs.getObject("periods_per_week") == null ? null : rs.getInt("periods_per_week"),
                rs.getLong("teacher_id"),
                rs.getString("teacher_name")
        ), args.toArray());
    }

    @Transactional(readOnly = true)
    public List<DeptPlanDto> listPlans(UserPrincipal viewer, String deptId, Long academicYearId, String planType, String status) {
        requireDeptRead(viewer, deptId);
        StringBuilder sql = new StringBuilder(PLAN_SELECT + " WHERE p.department_id = ?");
        List<Object> args = new ArrayList<>(List.of(deptId));
        if (academicYearId != null) {
            sql.append(" AND p.academic_year_id = ?");
            args.add(academicYearId);
        }
        if (planType != null && !planType.isBlank()) {
            sql.append(" AND p.plan_type = ?");
            args.add(planType.trim().toUpperCase(Locale.ROOT));
        }
        if (status != null && !status.isBlank()) {
            sql.append(" AND p.status = ?");
            args.add(status.trim().toUpperCase(Locale.ROOT));
        }
        sql.append(" ORDER BY p.updated_at DESC, p.id DESC");
        return jdbc.query(sql.toString(), this::mapPlan, args.toArray());
    }

    @Transactional(readOnly = true)
    public DeptPlanDto getPlan(UserPrincipal viewer, String deptId, long planId) {
        requireDeptRead(viewer, deptId);
        return loadPlan(deptId, planId);
    }

    @Transactional
    public DeptPlanDto createPlan(UserPrincipal viewer, String deptId, CreatePlanRequest req) {
        requireDeptRead(viewer, deptId);
        if (!isMemberOf(viewer, deptId) && !isVpOrPrincipal(viewer)) {
            throw forbidden("Chỉ thành viên trong tổ mới được tạo kế hoạch chuyên môn của tổ.");
        }
        String planType = req.planType().trim().toUpperCase(Locale.ROOT);
        String period = req.period().trim().toUpperCase(Locale.ROOT);
        if (!PLAN_TYPES.contains(planType) || !PLAN_PERIODS.contains(period)) {
            throw badRequest("INVALID_PLAN_TYPE", "Loại kế hoạch hoặc kỳ kế hoạch không hợp lệ.");
        }
        Long yearId = resolveAcademicYearId(req.academicYearId());
        if (yearId == null) {
            throw badRequest("ACADEMIC_YEAR_REQUIRED", "Không xác định được năm học cho kế hoạch.");
        }
        int progress = req.progressPercent() == null ? 0 : req.progressPercent();
        boolean authorIsHead = isUserHeadOf(viewer.getId(), deptId);
        String initialStatus = Boolean.TRUE.equals(req.submitImmediately())
                ? (authorIsHead ? "APPROVED_BY_HEAD" : "SUBMITTED")
                : "DRAFT";

        Long id = jdbc.queryForObject("""
                INSERT INTO dept_plans (department_id, academic_year_id, plan_type, period, period_value, title, content,
                    file_id, status, author_id, progress_percent)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class, deptId, yearId, planType, period, req.periodValue().trim(),
                req.title().trim(), req.content().trim(), req.fileId(), initialStatus, viewer.getId(), (short) progress);

        recordAudit(viewer, "DEPT_PLAN_CREATE", "DEPT_PLAN", String.valueOf(id), "{\"deptId\":\"" + deptId + "\",\"status\":\"" + initialStatus + "\"}");
        return loadPlan(deptId, id);
    }

    @Transactional
    public DeptPlanDto updatePlan(UserPrincipal viewer, String deptId, long planId, UpdatePlanRequest req) {
        requireDeptRead(viewer, deptId);
        DeptPlanDto current = loadPlan(deptId, planId);
        boolean isAuthor = Objects.equals(current.authorId(), viewer.getId());
        boolean isLead = isHeadOrDeputyOf(viewer, deptId);
        if (!isAuthor && !isLead && !isVpOrPrincipal(viewer)) {
            throw forbidden("Bạn không có quyền chỉnh sửa kế hoạch này.");
        }

        boolean editableContent = "DRAFT".equals(current.status()) || "REJECTED".equals(current.status());
        boolean changingContent = (req.title() != null && !req.title().trim().equals(current.title()))
                || (req.content() != null && !req.content().trim().equals(current.content()))
                || (req.planType() != null && !req.planType().trim().equalsIgnoreCase(current.planType()))
                || (req.period() != null && !req.period().trim().equalsIgnoreCase(current.period()))
                || (req.periodValue() != null && !req.periodValue().trim().equals(current.periodValue()))
                || (req.fileId() != null && !Objects.equals(req.fileId(), current.fileId()));

        if (!editableContent && changingContent) {
            throw new AppException(HttpStatus.CONFLICT, "PLAN_LOCKED_FOR_EDIT",
                    "Chỉ được sửa nội dung kế hoạch ở trạng thái Nháp (DRAFT) hoặc Bị từ chối (REJECTED); sau khi gửi chỉ được cập nhật tiến độ %.");
        }

        String planType = req.planType() == null || req.planType().isBlank()
                ? current.planType() : req.planType().trim().toUpperCase(Locale.ROOT);
        String period = req.period() == null || req.period().isBlank()
                ? current.period() : req.period().trim().toUpperCase(Locale.ROOT);
        if (!PLAN_TYPES.contains(planType) || !PLAN_PERIODS.contains(period)) {
            throw badRequest("INVALID_PLAN_TYPE", "Loại kế hoạch hoặc kỳ kế hoạch không hợp lệ.");
        }
        String periodValue = req.periodValue() == null || req.periodValue().isBlank() ? current.periodValue() : req.periodValue().trim();
        String title = req.title() == null || req.title().isBlank() ? current.title() : req.title().trim();
        String content = req.content() == null || req.content().isBlank() ? current.content() : req.content().trim();
        UUID fileId = req.fileId() != null ? req.fileId() : current.fileId();
        int progress = req.progressPercent() != null ? req.progressPercent() : current.progressPercent();

        int updated = jdbc.update("""
                UPDATE dept_plans
                SET plan_type = ?, period = ?, period_value = ?, title = ?, content = ?, file_id = ?,
                    progress_percent = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ? AND department_id = ? AND version = ?
                """, planType, period, periodValue, title, content, fileId, (short) progress, planId, deptId, req.version());
        if (updated == 0) {
            throw versionConflict("Kế hoạch đã thay đổi ở phiên khác. Vui lòng tải lại.");
        }
        recordAudit(viewer, "DEPT_PLAN_UPDATE", "DEPT_PLAN", String.valueOf(planId), "{\"progress\":" + progress + "}");
        return loadPlan(deptId, planId);
    }

    @Transactional
    public DeptPlanDto reviewPlan(UserPrincipal viewer, String deptId, long planId, ReviewPlanRequest req) {
        findDept(deptId);
        DeptPlanDto current = loadPlan(deptId, planId);
        String action = req.action().trim().toUpperCase(Locale.ROOT);
        String notes = req.reviewNotes() == null ? null : req.reviewNotes().trim();

        String nextStatus;
        Long headRevId = current.headReviewerId();
        Timestamp headRevAt = current.headReviewedAt() == null ? null : Timestamp.from(current.headReviewedAt());
        Long revId = current.reviewerId();
        Timestamp revAt = current.reviewedAt() == null ? null : Timestamp.from(current.reviewedAt());
        Timestamp now = Timestamp.from(Instant.now());

        switch (action) {
            case "SUBMIT" -> {
                if (!Objects.equals(current.authorId(), viewer.getId()) && !isHeadOrDeputyOf(viewer, deptId)) {
                    throw forbidden("Chỉ người soạn hoặc Tổ trưởng/Tổ phó cùng tổ mới được gửi duyệt kế hoạch.");
                }
                if (!Set.of("DRAFT", "REJECTED").contains(current.status())) {
                    throw stateConflict("Chỉ kế hoạch ở trạng thái DRAFT hoặc REJECTED mới được gửi duyệt.");
                }
                // Kế hoạch do chính Tổ trưởng (HEAD) soạn khi gửi đi thẳng sang APPROVED_BY_HEAD để chờ PHT duyệt
                nextStatus = isUserHeadOf(current.authorId(), deptId) ? "APPROVED_BY_HEAD" : "SUBMITTED";
            }
            case "APPROVE_HEAD" -> {
                if (Objects.equals(current.authorId(), viewer.getId())) {
                    throw forbidden("Người soạn kế hoạch (kể cả Tổ trưởng) không được tự duyệt cấp tổ kế hoạch của chính mình.");
                }
                if (!isHeadOrDeputyOf(viewer, deptId)) {
                    throw forbidden("Chỉ Tổ trưởng hoặc Tổ phó của chính tổ chuyên môn này mới được duyệt cấp tổ.");
                }
                if (!isHeadOf(viewer, deptId) && !isUserHeadOf(current.authorId(), deptId)) {
                    throw forbidden("Kế hoạch của giáo viên do Tổ trưởng trực tiếp duyệt cấp tổ.");
                }
                if (!"SUBMITTED".equals(current.status())) {
                    throw stateConflict("Chỉ kế hoạch đang chờ duyệt cấp tổ (SUBMITTED) mới được duyệt cấp tổ.");
                }
                nextStatus = "APPROVED_BY_HEAD";
                headRevId = viewer.getId();
                headRevAt = now;
                revId = viewer.getId();
                revAt = now;
            }
            case "APPROVE_VP" -> {
                if (!isVpOrPrincipal(viewer)) {
                    throw forbidden("Chỉ Ban Giám hiệu (Phó Hiệu trưởng / Hiệu trưởng) mới được phê duyệt kế hoạch cấp trường.");
                }
                if (!"APPROVED_BY_HEAD".equals(current.status())) {
                    throw stateConflict("Kế hoạch cần được Tổ trưởng duyệt (APPROVED_BY_HEAD) trước khi BGH phê duyệt.");
                }
                nextStatus = "APPROVED_BY_VP";
                revId = viewer.getId();
                revAt = now;
            }
            case "REJECT" -> {
                if (notes == null || notes.isBlank()) {
                    throw badRequest("REVIEW_NOTES_REQUIRED", "Vui lòng nhập lý do từ chối kế hoạch.");
                }
                if ("SUBMITTED".equals(current.status())) {
                    if (!isHeadOrDeputyOf(viewer, deptId) && !isVpOrPrincipal(viewer)) {
                        throw forbidden("Chỉ Tổ trưởng/Tổ phó cùng tổ hoặc Ban Giám hiệu mới được từ chối kế hoạch đang gửi duyệt.");
                    }
                } else if ("APPROVED_BY_HEAD".equals(current.status())) {
                    if (!isVpOrPrincipal(viewer)) {
                        throw forbidden("Kế hoạch đã qua cấp tổ chỉ Ban Giám hiệu mới được trả lại/từ chối.");
                    }
                } else {
                    throw stateConflict("Không thể từ chối kế hoạch ở trạng thái " + current.status() + ".");
                }
                nextStatus = "REJECTED";
                revId = viewer.getId();
                revAt = now;
            }
            default -> throw badRequest("INVALID_REVIEW_ACTION", "Thao tác duyệt không hợp lệ: " + action);
        }

        int updated = jdbc.update("""
                UPDATE dept_plans
                SET status = ?, head_reviewer_id = ?, head_reviewed_at = ?,
                    reviewer_id = ?, reviewed_at = ?, review_notes = ?,
                    updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ? AND department_id = ? AND version = ?
                """, nextStatus, headRevId, headRevAt, revId, revAt, notes, planId, deptId, req.version());
        if (updated == 0) {
            throw versionConflict("Kế hoạch đã thay đổi trạng thái ở phiên khác. Vui lòng tải lại.");
        }
        recordAudit(viewer, "DEPT_PLAN_" + action, "DEPT_PLAN", String.valueOf(planId), "{\"status\":\"" + nextStatus + "\"}");
        return loadPlan(deptId, planId);
    }

    @Transactional(readOnly = true)
    public List<DeptMeetingDto> listMeetings(UserPrincipal viewer, String deptId, String status) {
        requireDeptRead(viewer, deptId);
        StringBuilder sql = new StringBuilder("""
                SELECT m.id FROM dept_meetings m WHERE m.department_id = ?
                """);
        List<Object> args = new ArrayList<>(List.of(deptId));
        if (status != null && !status.isBlank()) {
            sql.append(" AND m.status = ?");
            args.add(status.trim().toUpperCase(Locale.ROOT));
        }
        sql.append(" ORDER BY m.scheduled_at DESC, m.id DESC");
        List<Long> ids = jdbc.queryForList(sql.toString(), Long.class, args.toArray());
        return ids.stream().map(id -> loadMeeting(deptId, id)).toList();
    }

    @Transactional(readOnly = true)
    public DeptMeetingDto getMeeting(UserPrincipal viewer, String deptId, long meetingId) {
        requireDeptRead(viewer, deptId);
        return loadMeeting(deptId, meetingId);
    }

    @Transactional
    public DeptMeetingDto createMeeting(UserPrincipal viewer, String deptId, CreateMeetingRequest req) {
        requireDeptRead(viewer, deptId);
        if (!isHeadOrDeputyOf(viewer, deptId) && !isVpOrPrincipal(viewer)) {
            throw forbidden("Chỉ Tổ trưởng, Tổ phó của tổ hoặc Ban Giám hiệu mới được tạo lịch họp.");
        }
        String title = (req.title() == null || req.title().isBlank())
                ? "Sinh hoạt chuyên môn " + deptId : req.title().trim();
        Long secretaryId = req.secretaryId();
        if (secretaryId != null && !isUserInDept(secretaryId, deptId)) {
            throw badRequest("INVALID_SECRETARY", "Thư ký buổi họp phải là thành viên của tổ.");
        }

        Long id = jdbc.queryForObject("""
                INSERT INTO dept_meetings (department_id, title, scheduled_at, location, agenda, status, secretary_id, created_by)
                VALUES (?, ?, ?, ?, ?, 'SCHEDULED', ?, ?)
                RETURNING id
                """, Long.class, deptId, title, Timestamp.from(req.scheduledAt()),
                nullableString(req.location(), 200), req.agenda().trim(), secretaryId, viewer.getId());

        // Buổi họp mới tạo ở trạng thái SCHEDULED (chưa diễn ra): chưa có biên bản và chưa điểm danh có mặt/vắng
        recordAudit(viewer, "DEPT_MEETING_CREATE", "DEPT_MEETING", String.valueOf(id), "{\"deptId\":\"" + deptId + "\"}");
        return loadMeeting(deptId, id);
    }

    @Transactional
    public DeptMeetingDto updateMeeting(UserPrincipal viewer, String deptId, long meetingId, UpdateMeetingRequest req) {
        requireDeptRead(viewer, deptId);
        DeptMeetingDto current = loadMeeting(deptId, meetingId);
        boolean canManage = isHeadOrDeputyOf(viewer, deptId)
                || isVpOrPrincipal(viewer)
                || Objects.equals(current.secretaryId(), viewer.getId());
        if (!canManage) {
            throw forbidden("Chỉ Tổ trưởng, Tổ phó hoặc Thư ký buổi họp mới được cập nhật biên bản và điểm danh.");
        }

        Instant scheduledAt = req.scheduledAt() != null ? req.scheduledAt() : current.scheduledAt();
        String location = req.location() != null ? nullableString(req.location(), 200) : current.location();
        String title = (req.title() != null && !req.title().isBlank()) ? req.title().trim() : current.title();
        String agenda = (req.agenda() != null && !req.agenda().isBlank()) ? req.agenda().trim() : current.agenda();
        String minutes = req.minutes() != null ? req.minutes() : current.minutes();
        UUID minutesFileId = req.minutesFileId() != null ? req.minutesFileId() : current.minutesFileId();
        String status = (req.status() != null && !req.status().isBlank())
                ? req.status().trim().toUpperCase(Locale.ROOT) : current.status();
        if (!MEETING_STATUSES.contains(status)) {
            throw badRequest("INVALID_MEETING_STATUS", "Trạng thái buổi họp không hợp lệ: " + status);
        }
        if (!"DONE".equals(status)) {
            if ((req.minutes() != null && !req.minutes().isBlank()) || req.minutesFileId() != null) {
                throw badRequest("MEETING_NOT_HELD", "Buổi họp chưa diễn ra (" + status + ") không được ghi biên bản.");
            }
            if (req.attendees() != null && !req.attendees().isEmpty()) {
                throw badRequest("MEETING_NOT_HELD", "Buổi họp chưa diễn ra (" + status + ") không được điểm danh có mặt/vắng.");
            }
            minutes = null;
            minutesFileId = null;
        }
        Long secretaryId = req.secretaryId() != null ? req.secretaryId() : current.secretaryId();
        if (secretaryId != null && !isUserInDept(secretaryId, deptId)) {
            throw badRequest("INVALID_SECRETARY", "Thư ký buổi họp phải là thành viên của tổ.");
        }

        int updated = jdbc.update("""
                UPDATE dept_meetings
                SET scheduled_at = ?, location = ?, title = ?, agenda = ?, minutes = ?, minutes_file_id = ?,
                    status = ?, secretary_id = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ? AND department_id = ? AND version = ?
                """, Timestamp.from(scheduledAt), location, title, agenda, minutes, minutesFileId,
                status, secretaryId, meetingId, deptId, req.version());
        if (updated == 0) {
            throw versionConflict("Buổi họp đã được cập nhật ở phiên khác. Vui lòng tải lại.");
        }

        if (!"DONE".equals(status)) {
            jdbc.update("DELETE FROM dept_meeting_attendees WHERE meeting_id = ?", meetingId);
        } else if (req.attendees() != null) {
            for (var att : req.attendees()) {
                String code = att.attendance().trim().toUpperCase(Locale.ROOT);
                if (!ATTENDANCE_VALUES.contains(code)) {
                    throw badRequest("INVALID_ATTENDANCE", "Trạng thái điểm danh không hợp lệ: " + code);
                }
                jdbc.update("""
                        INSERT INTO dept_meeting_attendees (meeting_id, user_id, attendance, note)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT (meeting_id, user_id) DO UPDATE
                            SET attendance = EXCLUDED.attendance, note = EXCLUDED.note
                        """, meetingId, att.userId(), code, nullableString(att.note(), 500));
            }
        }

        recordAudit(viewer, "DEPT_MEETING_UPDATE", "DEPT_MEETING", String.valueOf(meetingId), "{\"status\":\"" + status + "\"}");
        return loadMeeting(deptId, meetingId);
    }

    @Transactional(readOnly = true)
    public DeptReportDto getReport(UserPrincipal viewer, String deptId, Long academicYearId) {
        DeptRow dept = requireDeptRead(viewer, deptId);
        Long yearId = resolveAcademicYearId(academicYearId);
        String yearName = yearId == null ? "" : jdbc.queryForObject("SELECT name FROM academic_years WHERE id=?", String.class, yearId);
        int memberCount = OptionalIntOf(jdbc.queryForObject("SELECT count(*) FROM department_members WHERE department_id=?", Integer.class, deptId));

        Map<String, Integer> byStatus = new LinkedHashMap<>();
        for (String st : List.of("DRAFT", "SUBMITTED", "APPROVED_BY_HEAD", "APPROVED_BY_VP", "REJECTED")) {
            byStatus.put(st, 0);
        }
        List<Integer> progresses = new ArrayList<>();
        if (yearId != null) {
            jdbc.query("SELECT status, progress_percent FROM dept_plans WHERE department_id = ? AND academic_year_id = ?",
                    rs -> {
                        String st = rs.getString("status");
                        byStatus.put(st, byStatus.getOrDefault(st, 0) + 1);
                        progresses.add(rs.getInt("progress_percent"));
                    }, deptId, yearId);
        }
        int totalPlans = progresses.size();
        double avgProgress = progresses.isEmpty() ? 0.0
                : round1(progresses.stream().mapToInt(Integer::intValue).average().orElse(0.0));

        // Meetings summary (filter within academic year dates if yearId exists)
        String meetingFilter = yearId == null
                ? "WHERE m.department_id = ?"
                : "JOIN academic_years ay ON ay.id = ? WHERE m.department_id = ? AND m.scheduled_at::date BETWEEN (ay.start_date - INTERVAL '30 days')::date AND (ay.end_date + INTERVAL '30 days')::date";
        Object[] meetingArgs = yearId == null ? new Object[]{deptId} : new Object[]{yearId, deptId};

        Map<String, Object> mCounts = jdbc.queryForMap("""
                SELECT count(*) AS total,
                       count(*) FILTER (WHERE m.status = 'DONE') AS done_cnt,
                       count(*) FILTER (WHERE m.status = 'SCHEDULED') AS sched_cnt,
                       count(*) FILTER (WHERE m.status = 'CANCELLED') AS cancel_cnt
                FROM dept_meetings m
                """ + meetingFilter, meetingArgs);
        int totalMeetings = ((Number) mCounts.get("total")).intValue();
        int doneMeetings = ((Number) mCounts.get("done_cnt")).intValue();
        int schedMeetings = ((Number) mCounts.get("sched_cnt")).intValue();
        int cancelMeetings = ((Number) mCounts.get("cancel_cnt")).intValue();

        Map<String, Object> attCounts = jdbc.queryForMap("""
                SELECT count(*) AS total_att,
                       count(*) FILTER (WHERE a.attendance = 'PRESENT') AS present_att
                FROM dept_meeting_attendees a
                JOIN dept_meetings m ON m.id = a.meeting_id
                """ + meetingFilter + " AND m.status = 'DONE'", meetingArgs);
        int totalAtt = ((Number) attCounts.get("total_att")).intValue();
        int presentAtt = ((Number) attCounts.get("present_att")).intValue();
        double attRate = totalAtt == 0 ? 100.0 : round1((presentAtt * 100.0) / totalAtt);

        Long scoreYearId = yearId;
        if (scoreYearId != null && academicYearId == null) {
            Integer completedInCurrent = jdbc.queryForObject(
                    "SELECT count(*) FROM subject_year_results WHERE academic_year_id = ? AND is_complete = TRUE",
                    Integer.class, scoreYearId);
            if (completedInCurrent == null || completedInCurrent == 0) {
                List<Long> fallbackYears = jdbc.queryForList("""
                        SELECT ay.id FROM academic_years ay
                        WHERE EXISTS (SELECT 1 FROM subject_year_results r WHERE r.academic_year_id = ay.id AND r.is_complete = TRUE)
                        ORDER BY ay.start_date DESC LIMIT 1
                        """, Long.class);
                if (!fallbackYears.isEmpty()) {
                    scoreYearId = fallbackYears.getFirst();
                }
            }
        }

        List<SubjectAverageDto> subjectAverages = scoreYearId == null ? List.of() : jdbc.query("""
                SELECT s.id AS subject_id, s.name AS subject_name, s.evaluation_mode,
                       count(r.student_id) FILTER (WHERE r.is_complete = TRUE) AS student_cnt,
                       avg(r.avg_score) FILTER (WHERE r.is_complete = TRUE AND r.avg_score IS NOT NULL) AS avg_score,
                       count(r.student_id) FILTER (
                           WHERE r.is_complete = TRUE AND (
                               (s.evaluation_mode = 'SCORE' AND r.avg_score >= 5.0)
                               OR (s.evaluation_mode = 'COMMENT' AND r.comment_value = 'DAT')
                           )
                       ) AS pass_cnt
                FROM subjects s
                LEFT JOIN subject_year_results r ON r.subject_id = s.id AND r.academic_year_id = ?
                WHERE s.department_id = ?
                GROUP BY s.id, s.name, s.evaluation_mode
                ORDER BY s.id
                """, (rs, i) -> {
            int cnt = rs.getInt("student_cnt");
            BigDecimal avg = rs.getBigDecimal("avg_score");
            int passCnt = rs.getInt("pass_cnt");
            return new SubjectAverageDto(
                    rs.getString("subject_id"),
                    rs.getString("subject_name"),
                    rs.getString("evaluation_mode"),
                    cnt,
                    avg == null ? null : round1(avg.doubleValue()),
                    cnt == 0 ? null : round1((passCnt * 100.0) / cnt)
            );
        }, scoreYearId, deptId);

        Integer sharedExams = jdbc.queryForObject("""
                SELECT count(*) FROM qb_exams
                WHERE department_id = ? AND status IN ('SHARED', 'APPROVED') AND deleted_at IS NULL
                """, Integer.class, deptId);

        return new DeptReportDto(
                new DeptSummaryRef(dept.id(), dept.code(), dept.name(), memberCount),
                yearId,
                yearName,
                new PlansSummaryDto(totalPlans, byStatus, avgProgress),
                new MeetingsSummaryDto(totalMeetings, doneMeetings, schedMeetings, cancelMeetings, attRate),
                sharedExams == null ? 0 : sharedExams,
                subjectAverages
        );
    }

    private static final String PLAN_SELECT = """
            SELECT p.*, d.name AS dept_name, ay.name AS year_name,
                   au.full_name AS author_name,
                   hu.full_name AS head_reviewer_name,
                   ru.full_name AS reviewer_name
            FROM dept_plans p
            JOIN departments d ON d.id = p.department_id
            JOIN academic_years ay ON ay.id = p.academic_year_id
            JOIN users au ON au.id = p.author_id
            LEFT JOIN users hu ON hu.id = p.head_reviewer_id
            LEFT JOIN users ru ON ru.id = p.reviewer_id
            """;

    private DeptPlanDto loadPlan(String deptId, long planId) {
        List<DeptPlanDto> list = jdbc.query(PLAN_SELECT + " WHERE p.id = ? AND p.department_id = ?",
                this::mapPlan, planId, deptId);
        if (list.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "PLAN_NOT_FOUND", "Không tìm thấy kế hoạch chuyên môn.");
        }
        return list.getFirst();
    }

    private DeptPlanDto mapPlan(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        Timestamp headAt = rs.getTimestamp("head_reviewed_at");
        Timestamp revAt = rs.getTimestamp("reviewed_at");
        return new DeptPlanDto(
                rs.getLong("id"),
                rs.getLong("version"),
                rs.getString("department_id"),
                rs.getString("dept_name"),
                rs.getLong("academic_year_id"),
                rs.getString("year_name"),
                rs.getString("plan_type"),
                rs.getString("period"),
                rs.getString("period_value"),
                rs.getString("title"),
                rs.getString("content"),
                rs.getObject("file_id", UUID.class),
                rs.getString("status"),
                rs.getLong("author_id"),
                rs.getString("author_name"),
                rs.getObject("head_reviewer_id") == null ? null : rs.getLong("head_reviewer_id"),
                rs.getString("head_reviewer_name"),
                headAt == null ? null : headAt.toInstant(),
                rs.getObject("reviewer_id") == null ? null : rs.getLong("reviewer_id"),
                rs.getString("reviewer_name"),
                revAt == null ? null : revAt.toInstant(),
                rs.getString("review_notes"),
                rs.getInt("progress_percent"),
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant()
        );
    }

    private DeptMeetingDto loadMeeting(String deptId, long meetingId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT m.*, d.name AS dept_name, su.full_name AS secretary_name
                FROM dept_meetings m
                JOIN departments d ON d.id = m.department_id
                LEFT JOIN users su ON su.id = m.secretary_id
                WHERE m.id = ? AND m.department_id = ?
                """, meetingId, deptId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "MEETING_NOT_FOUND", "Không tìm thấy buổi họp chuyên môn.");
        }
        Map<String, Object> m = rows.getFirst();
        List<MeetingAttendeeDto> attendees = jdbc.query("""
                SELECT a.user_id, u.full_name, COALESCE(dm.role_in_dept, 'MEMBER') AS role_in_dept, a.attendance, a.note
                FROM dept_meeting_attendees a
                JOIN users u ON u.id = a.user_id
                LEFT JOIN department_members dm ON dm.department_id = ? AND dm.user_id = a.user_id
                WHERE a.meeting_id = ?
                ORDER BY CASE COALESCE(dm.role_in_dept, 'MEMBER') WHEN 'HEAD' THEN 1 WHEN 'DEPUTY' THEN 2 ELSE 3 END, u.full_name
                """, (rs, i) -> new MeetingAttendeeDto(
                rs.getLong("user_id"),
                rs.getString("full_name"),
                rs.getString("role_in_dept"),
                rs.getString("attendance"),
                rs.getString("note")
        ), deptId, meetingId);
        int presentCount = (int) attendees.stream().filter(a -> "PRESENT".equals(a.attendance())).count();
        return new DeptMeetingDto(
                ((Number) m.get("id")).longValue(),
                ((Number) m.get("version")).longValue(),
                (String) m.get("department_id"),
                (String) m.get("dept_name"),
                ((Timestamp) m.get("scheduled_at")).toInstant(),
                (String) m.get("location"),
                (String) m.get("title"),
                (String) m.get("agenda"),
                (String) m.get("minutes"),
                (UUID) m.get("minutes_file_id"),
                (String) m.get("status"),
                m.get("secretary_id") == null ? null : ((Number) m.get("secretary_id")).longValue(),
                (String) m.get("secretary_name"),
                presentCount,
                attendees.size(),
                attendees
        );
    }

    private DeptRow requireDeptRead(UserPrincipal viewer, String deptId) {
        DeptRow dept = findDept(deptId);
        if (isSchoolViewer(viewer)) {
            return dept;
        }
        if (userDepartments(viewer).contains(deptId)) {
            return dept;
        }
        throw forbidden("Bạn chỉ có quyền truy cập tổ chuyên môn của chính mình.");
    }

    private DeptRow findDept(String deptId) {
        List<DeptRow> rows = jdbc.query("""
                SELECT id, code, name, type, leader_id, description, contact_email, contact_phone
                FROM departments WHERE id = ? AND is_active = TRUE
                """, (rs, i) -> new DeptRow(
                rs.getString("id"),
                rs.getString("code"),
                rs.getString("name"),
                rs.getString("type"),
                rs.getObject("leader_id") == null ? null : rs.getLong("leader_id"),
                rs.getString("description"),
                rs.getString("contact_email"),
                rs.getString("contact_phone")
        ), deptId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "DEPARTMENT_NOT_FOUND", "Không tìm thấy tổ chuyên môn / bộ phận: " + deptId);
        }
        return rows.getFirst();
    }

    private DeptPermissionsDto computePermissions(UserPrincipal viewer, String deptId) {
        boolean schoolAdmin = isSchoolAdminOrLeader(viewer);
        boolean schoolViewer = isSchoolViewer(viewer);
        boolean vp = isVpOrPrincipal(viewer);
        boolean head = isHeadOf(viewer, deptId);
        boolean headOrDeputy = head || isHeadOrDeputyOf(viewer, deptId);
        boolean member = headOrDeputy || isMemberOf(viewer, deptId);
        return new DeptPermissionsDto(
                schoolAdmin || head,
                schoolViewer,
                member || vp,
                head,
                vp,
                headOrDeputy || vp
        );
    }

    private boolean isSchoolViewer(UserPrincipal viewer) {
        if (viewer == null) return false;
        return academic.schoolReader(viewer)
                || academic.role(viewer, "hieu_truong", "pho_hieu_truong", "principal", "admin")
                || hasPermission(viewer, "DEPT_READ")
                || hasPermission(viewer, "DEPT_WRITE");
    }

    private boolean isSchoolAdminOrLeader(UserPrincipal viewer) {
        if (viewer == null) return false;
        return isVpOrPrincipal(viewer) || academic.global(viewer, "admin") || hasPermission(viewer, "DEPT_WRITE");
    }

    private boolean isVpOrPrincipal(UserPrincipal viewer) {
        if (viewer == null) return false;
        return academic.role(viewer, "principal", "hieu_truong", "pho_hieu_truong");
    }

    private Set<String> userDepartments(UserPrincipal viewer) {
        if (viewer == null || viewer.getId() == null) return Set.of();
        Set<String> result = new HashSet<>();
        if (viewer.getGrants() != null) {
            for (GrantDto g : viewer.getGrants()) {
                if ("DEPARTMENT".equals(g.getScopeType()) && g.getScopeId() != null) {
                    result.add(g.getScopeId());
                }
            }
        }
        result.addAll(jdbc.queryForList("""
                SELECT dm.department_id FROM department_members dm
                JOIN departments d ON d.id = dm.department_id
                WHERE dm.user_id = ? AND d.is_active = TRUE
                """, String.class, viewer.getId()));
        result.addAll(jdbc.queryForList("""
                SELECT sp.department_id FROM staff_profiles sp
                JOIN departments d ON d.id = sp.department_id
                WHERE sp.user_id = ? AND d.is_active = TRUE
                """, String.class, viewer.getId()));
        return result;
    }

    private boolean isMemberOf(UserPrincipal viewer, String deptId) {
        return userDepartments(viewer).contains(deptId);
    }

    private boolean isHeadOf(UserPrincipal viewer, String deptId) {
        if (viewer == null || viewer.getId() == null) return false;
        if (viewer.getGrants() != null && viewer.getGrants().stream().anyMatch(g ->
                "to_truong".equals(g.getRoleId()) && "DEPARTMENT".equals(g.getScopeType()) && deptId.equals(g.getScopeId()))) {
            return true;
        }
        Integer cnt = jdbc.queryForObject("""
                SELECT count(*) FROM department_members
                WHERE department_id = ? AND user_id = ? AND role_in_dept = 'HEAD'
                """, Integer.class, deptId, viewer.getId());
        return cnt != null && cnt > 0;
    }

    private boolean isHeadOrDeputyOf(UserPrincipal viewer, String deptId) {
        if (isHeadOf(viewer, deptId)) return true;
        if (viewer == null || viewer.getId() == null) return false;
        if (viewer.getGrants() != null && viewer.getGrants().stream().anyMatch(g ->
                "to_pho".equals(g.getRoleId()) && "DEPARTMENT".equals(g.getScopeType()) && deptId.equals(g.getScopeId()))) {
            return true;
        }
        Integer cnt = jdbc.queryForObject("""
                SELECT count(*) FROM department_members
                WHERE department_id = ? AND user_id = ? AND role_in_dept IN ('HEAD', 'DEPUTY')
                """, Integer.class, deptId, viewer.getId());
        return cnt != null && cnt > 0;
    }

    private boolean isUserInDept(long userId, String deptId) {
        Integer cnt = jdbc.queryForObject("SELECT count(*) FROM department_members WHERE department_id=? AND user_id=?",
                Integer.class, deptId, userId);
        return cnt != null && cnt > 0;
    }

    private boolean isUserHeadOf(long userId, String deptId) {
        Integer cnt = jdbc.queryForObject("""
                SELECT count(*) FROM department_members
                WHERE department_id = ? AND user_id = ? AND role_in_dept = 'HEAD'
                """, Integer.class, deptId, userId);
        if (cnt != null && cnt > 0) return true;
        Integer scopeCnt = jdbc.queryForObject("""
                SELECT count(*) FROM user_role_scopes
                WHERE user_id = ? AND role_id = 'to_truong' AND scope_type = 'DEPARTMENT' AND scope_id = ?
                """, Integer.class, userId, deptId);
        return scopeCnt != null && scopeCnt > 0;
    }

    private static boolean hasPermission(UserPrincipal viewer, String perm) {
        return viewer.getPermissions() != null && viewer.getPermissions().contains(perm);
    }

    private Long resolveAcademicYearId(Long requested) {
        if (requested != null) {
            Integer cnt = jdbc.queryForObject("SELECT count(*) FROM academic_years WHERE id=?", Integer.class, requested);
            if (cnt == null || cnt == 0) {
                throw new AppException(HttpStatus.NOT_FOUND, "ACADEMIC_YEAR_NOT_FOUND", "Không tìm thấy năm học.");
            }
            return requested;
        }
        List<Long> ids = jdbc.queryForList("SELECT id FROM academic_years ORDER BY is_current DESC, start_date DESC LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private static String normalizeDeptTypeFilter(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        if ("SUBJECT".equals(upper) || "ACADEMIC".equals(upper)) return "ACADEMIC";
        if ("OFFICE".equals(upper) || "ADMINISTRATIVE".equals(upper)) return "ADMINISTRATIVE";
        return upper;
    }

    private static String normalizeStoredType(String raw) {
        String norm = normalizeDeptTypeFilter(raw);
        return norm == null ? "ACADEMIC" : norm;
    }

    private static String maskPhone(String phone, boolean unmasked) {
        if (phone == null || phone.isBlank()) return null;
        if (unmasked || phone.length() < 6) return phone;
        return phone.substring(0, 2) + "•••••" + phone.substring(phone.length() - 3);
    }

    private static boolean hasNonBlank(Map<String, Object> map, String key) {
        Object val = map.get(key);
        return val != null && !String.valueOf(val).isBlank();
    }

    private static String nullableString(Object val, int maxLen) {
        if (val == null) return null;
        String s = String.valueOf(val).trim();
        if (s.isEmpty()) return null;
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }

    private static int OptionalIntOf(Integer value) {
        return value == null ? 0 : value;
    }

    private static double round1(double val) {
        return Math.round(val * 10.0) / 10.0;
    }

    private void recordAudit(UserPrincipal viewer, String action, String resourceType, String resourceId, String metadata) {
        audit.record(viewer != null && viewer.getId() != null ? viewer.getId().toString() : "SYSTEM",
                null, action, resourceType, resourceId, null, null, metadata, "SUCCESS");
    }

    private static AppException forbidden(String msg) {
        return new AppException(HttpStatus.FORBIDDEN, "DEPARTMENT_FORBIDDEN", msg);
    }

    private static AppException badRequest(String code, String msg) {
        return new AppException(HttpStatus.BAD_REQUEST, code, msg);
    }

    private static AppException stateConflict(String msg) {
        return new AppException(HttpStatus.CONFLICT, "INVALID_PLAN_STATE", msg);
    }

    private static AppException versionConflict(String msg) {
        return new AppException(HttpStatus.CONFLICT, "DEPARTMENT_VERSION_CONFLICT", msg);
    }

    private record DeptRow(
            String id,
            String code,
            String name,
            String type,
            Long leaderId,
            String description,
            String contactEmail,
            String contactPhone
    ) {
    }
}
