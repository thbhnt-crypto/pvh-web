package vn.edu.thptphanvanhon.backend.modules.timetable;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.EnrollmentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableDtos.*;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableSolver.*;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.sql.PreparedStatement;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TimetableService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

    private static final List<DefaultConstraint> DEFAULT_CONSTRAINTS = List.of(
            new DefaultConstraint("CLASS_OVERLAP", true, 100, "{}"),
            new DefaultConstraint("TEACHER_OVERLAP", true, 100, "{}"),
            new DefaultConstraint("ROOM_OVERLAP", true, 100, "{}"),
            new DefaultConstraint("TEACHER_UNAVAILABLE", true, 100, "{}"),
            new DefaultConstraint("FIXED_PERIODS", true, 100, "{}"),
            new DefaultConstraint("MAX_PERIODS_PER_SESSION", true, 100, "{}"),
            new DefaultConstraint("SPLIT_TWO", false, 3, "{}"),
            new DefaultConstraint("DOUBLE_PERIOD", false, 3, "{}"),
            new DefaultConstraint("TEACHER_GAP", false, 2, "{}"),
            new DefaultConstraint("TEACHER_MAX_PER_DAY", false, 2, "{\"maxPerDay\":7,\"maxPerSession\":5}"),
            new DefaultConstraint("BALANCE_DAYS", false, 1, "{}")
    );

    private record DefaultConstraint(String key, boolean isHard, int weight, String paramsJson) {}

    private record VersionRow(
            Long id, Long termId, String name, String status, long version, int seed, int violationCount,
            Instant generatedAt, Instant submittedAt, Long approvedBy, Instant approvedAt, Instant publishedAt) {}

    private record StoredEntry(
            Long id, Long versionId, Long classId, int dayOfWeek, String session, int periodNo,
            String subjectId, Long teacherId, Long roomId, String kind, boolean isLocked) {
        Entry toSolverEntry() {
            return new Entry(classId, subjectId, teacherId, roomId,
                    new Slot(dayOfWeek, Session.valueOf(session), periodNo), Kind.valueOf(kind), isLocked);
        }
    }

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final TermRepository terms;
    private final EnrollmentRepository enrollments;
    private final UserRepository users;
    private final AcademicAccess access;
    private final AuditService audit;
    private final TimetableSolver solver = new TimetableSolver();

    private boolean isGiaoVu(UserPrincipal p) {
        return access.global(p, "giao_vu");
    }

    private boolean isGiaoVuGenerate(UserPrincipal p) {
        if (!isGiaoVu(p)) {
            return false;
        }
        return p.getPermissions() == null || p.getPermissions().isEmpty()
                || p.getPermissions().contains("TIMETABLE_GENERATE");
    }

    private boolean isGiaoVuPublish(UserPrincipal p) {
        if (!isGiaoVu(p)) {
            return false;
        }
        return p.getPermissions() == null || p.getPermissions().isEmpty()
                || p.getPermissions().contains("TIMETABLE_PUBLISH");
    }

    private boolean isBgh(UserPrincipal p) {
        return access.global(p, "principal");
    }

    private boolean canApprove(UserPrincipal p) {
        List<GrantDto> grants = p.getGrants() == null ? List.of() : p.getGrants();
        boolean hieuTruongOrPrincipal = grants.stream().anyMatch(g ->
                "GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId())
                        && ("hieu_truong".equals(g.getRoleId()) || "principal".equals(g.getRoleId())));
        if (hieuTruongOrPrincipal) {
            return true;
        }
        boolean phtGlobal = grants.stream().anyMatch(g ->
                "pho_hieu_truong".equals(g.getRoleId()) && "GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId()));
        boolean phtChuyenMon = grants.stream().anyMatch(g ->
                "pho_hieu_truong".equals(g.getRoleId()) && "DOMAIN".equals(g.getScopeType()) && "CHUYEN_MON".equals(g.getScopeId()));
        return phtGlobal && phtChuyenMon;
    }

    private boolean isTeacher(UserPrincipal p) {
        return access.role(p, "teacher", "gv_bomon", "gv_chunhiem", "to_truong", "to_pho");
    }

    private static AppException forbidden(String message) {
        return new AppException(HttpStatus.FORBIDDEN, "TIMETABLE_FORBIDDEN", message);
    }

    private static OffsetDateTime toOffset(Instant instant) {
        return instant == null ? null : instant.atZone(VN_ZONE).toOffsetDateTime();
    }

    private VersionPermissionsDto versionPermissions(UserPrincipal p, String status) {
        return new VersionPermissionsDto(
                isGiaoVu(p) && "DRAFT".equals(status),
                isGiaoVu(p) && "DRAFT".equals(status),
                canApprove(p) && "SUBMITTED".equals(status),
                isGiaoVuPublish(p) && "APPROVED".equals(status),
                (isGiaoVu(p) || isBgh(p)) && !"PUBLISHED".equals(status)
        );
    }

    private VersionDto toVersionDto(VersionRow row, UserPrincipal p) {
        return new VersionDto(
                row.id(), row.termId(), row.name(), row.status(), row.version(), row.seed(), row.violationCount(),
                toOffset(row.generatedAt()), toOffset(row.submittedAt()), row.approvedBy(),
                toOffset(row.approvedAt()), toOffset(row.publishedAt()),
                versionPermissions(p, row.status()));
    }

    private void ensureDefaultConstraints(Long termId) {
        for (DefaultConstraint dc : DEFAULT_CONSTRAINTS) {
            jdbc.update("""
                    INSERT INTO timetable_constraints (term_id, constraint_key, params_json, is_hard, weight)
                    VALUES (?, ?, ?::jsonb, ?, ?)
                    ON CONFLICT (term_id, constraint_key) DO NOTHING
                    """, termId, dc.key(), dc.paramsJson(), dc.isHard(), dc.weight());
        }
    }

    @Transactional
    public ConfigDto getConfig(Long termId, UserPrincipal p) {
        if (!isGiaoVu(p) && !isBgh(p)) {
            throw forbidden("Chỉ giáo vụ hoặc Ban giám hiệu được xem cấu hình thời khóa biểu");
        }
        Term term = required(terms.findById(termId));
        ensureDefaultConstraints(termId);

        List<PeriodDto> periods = loadPeriods();
        List<ClassConfigDto> classes = jdbc.query("""
                SELECT id, name, grade_level, session, room_id
                FROM classes WHERE academic_year_id = ?
                ORDER BY grade_level, name
                """, (rs, i) -> new ClassConfigDto(
                rs.getLong(1), rs.getString(2), rs.getInt(3), rs.getString(4), rs.getObject(5, Long.class)),
                term.getAcademicYear().getId());

        List<TeacherConfigDto> teachers = jdbc.query("""
                SELECT DISTINCT u.id, u.full_name
                FROM users u
                WHERE u.status = 'ACTIVE' AND (
                    EXISTS (SELECT 1 FROM user_role_scopes g WHERE g.user_id = u.id AND g.role_id IN ('teacher','gv_bomon','gv_chunhiem','to_truong','to_pho'))
                    OR EXISTS (SELECT 1 FROM teaching_assignments a WHERE a.teacher_id = u.id AND a.academic_year_id = ?)
                )
                ORDER BY u.full_name, u.id
                """, (rs, i) -> new TeacherConfigDto(rs.getLong(1), rs.getString(2)),
                term.getAcademicYear().getId());

        List<RoomDto> rooms = jdbc.query("""
                SELECT id, code, name, type, capacity FROM rooms ORDER BY code, id
                """, (rs, i) -> new RoomDto(
                rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5)));

        return new ConfigDto(
                termId, periods, classes, teachers, rooms,
                loadRequirements(termId),
                loadUnavailability(termId, null),
                loadConstraints(termId));
    }

    @Transactional
    public List<RequirementDto> refreshRequirements(RefreshRequirementsInput input, UserPrincipal p) {
        if (!isGiaoVu(p)) {
            throw forbidden("Chỉ giáo vụ được đồng bộ yêu cầu xếp thời khóa biểu");
        }
        Term term = required(terms.findById(input.termId()));
        refreshRequirementsInternal(term);
        recordAudit(p, "TIMETABLE_REQUIREMENTS_REFRESHED", term.getId().toString());
        return loadRequirements(term.getId());
    }

    private void refreshRequirementsInternal(Term term) {
        Long termId = term.getId();
        Long yearId = term.getAcademicYear().getId();

        // Remove requirements that no longer have an assignment in this term/year
        jdbc.update("""
                DELETE FROM timetable_requirements r
                WHERE r.term_id = ?
                  AND NOT EXISTS (
                      SELECT 1 FROM teaching_assignments a
                      JOIN classes c ON c.id = a.class_id
                      WHERE c.academic_year_id = ?
                        AND a.class_id = r.class_id
                        AND a.subject_id = r.subject_id
                        AND (a.term_id = ? OR a.term_id IS NULL)
                  )
                """, termId, yearId, termId);

        // Upsert from teaching_assignments (preferring term-specific assignment over year-wide)
        jdbc.update("""
                INSERT INTO timetable_requirements (term_id, class_id, subject_id, teacher_id, periods_per_week, prefer_double, room_type)
                SELECT ?, src.class_id, src.subject_id, src.teacher_id,
                       COALESCE(s.periods_per_week, s.weekly_periods),
                       s.id IN ('TOAN', 'VAN'),
                       NULL
                FROM (
                    SELECT DISTINCT ON (a.class_id, a.subject_id)
                           a.class_id, a.subject_id, a.teacher_id
                    FROM teaching_assignments a
                    JOIN classes c ON c.id = a.class_id
                    WHERE c.academic_year_id = ? AND (a.term_id = ? OR a.term_id IS NULL)
                    ORDER BY a.class_id, a.subject_id, (a.term_id IS NOT NULL) DESC, a.id DESC
                ) src
                JOIN subjects s ON s.id = src.subject_id
                ON CONFLICT (term_id, class_id, subject_id) DO UPDATE
                SET teacher_id = EXCLUDED.teacher_id
                """, termId, yearId, termId);
    }

    @Transactional
    public List<RequirementDto> updateRequirements(UpdateRequirementsInput input, UserPrincipal p) {
        if (!isGiaoVu(p)) {
            throw forbidden("Chỉ giáo vụ được cập nhật yêu cầu xếp thời khóa biểu");
        }
        Term term = required(terms.findById(input.termId()));
        Long termId = term.getId();
        Long yearId = term.getAcademicYear().getId();

        Map<String, Long> assignedTeacherByClassSubject = new HashMap<>();
        jdbc.query("""
                SELECT DISTINCT ON (a.class_id, a.subject_id) a.class_id, a.subject_id, a.teacher_id
                FROM teaching_assignments a
                JOIN classes c ON c.id = a.class_id
                WHERE c.academic_year_id = ? AND (a.term_id = ? OR a.term_id IS NULL)
                ORDER BY a.class_id, a.subject_id, (a.term_id IS NOT NULL) DESC, a.id DESC
                """, (rs) -> {
            assignedTeacherByClassSubject.put(rs.getLong(1) + ":" + rs.getString(2), rs.getLong(3));
        }, yearId, termId);

        Set<String> seen = new HashSet<>();
        for (RequirementItemInput item : input.items()) {
            String key = item.classId() + ":" + item.subjectId();
            if (!seen.add(key)) {
                throw invalid("Yêu cầu lớp–môn bị trùng lặp trong danh sách gửi");
            }
            Long assignedTeacher = assignedTeacherByClassSubject.get(key);
            if (assignedTeacher == null || !assignedTeacher.equals(item.teacherId())) {
                throw invalid("Yêu cầu không khớp phân công giảng dạy của học kỳ/lớp/môn");
            }
        }

        for (RequirementItemInput item : input.items()) {
            jdbc.update("""
                    INSERT INTO timetable_requirements (term_id, class_id, subject_id, teacher_id, periods_per_week, prefer_double, room_type)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (term_id, class_id, subject_id) DO UPDATE
                    SET teacher_id = EXCLUDED.teacher_id,
                        periods_per_week = EXCLUDED.periods_per_week,
                        prefer_double = EXCLUDED.prefer_double,
                        room_type = EXCLUDED.room_type
                    """, termId, item.classId(), item.subjectId(), item.teacherId(),
                    item.periodsPerWeek(), item.preferDouble(), item.roomType());
        }
        recordAudit(p, "TIMETABLE_REQUIREMENTS_UPDATED", termId.toString());
        return loadRequirements(termId);
    }

    @Transactional
    public List<UnavailabilityDto> updateUnavailability(Long teacherId, UpdateUnavailabilityInput input, UserPrincipal p) {
        if (!isGiaoVu(p)) {
            throw forbidden("Chỉ giáo vụ được cập nhật lịch bận của giáo viên");
        }
        Term term = required(terms.findById(input.termId()));
        required(users.findById(teacherId));

        Set<String> validPeriods = loadPeriods().stream()
                .map(pr -> pr.session() + ":" + pr.periodNo()).collect(Collectors.toSet());
        Set<String> seen = new HashSet<>();
        for (UnavailabilitySlotInput slot : input.slots()) {
            if (!validPeriods.contains(slot.session() + ":" + slot.periodNo())) {
                throw invalid("Tiết học không nằm trong khung tiết chuẩn");
            }
            String key = slot.dayOfWeek() + ":" + slot.session() + ":" + slot.periodNo();
            if (!seen.add(key)) {
                throw invalid("Ô bận của giáo viên bị trùng lặp trong yêu cầu");
            }
        }

        jdbc.update("DELETE FROM teacher_unavailability WHERE teacher_id = ? AND term_id = ?", teacherId, term.getId());
        for (UnavailabilitySlotInput slot : input.slots()) {
            String reason = slot.reason() == null || slot.reason().isBlank() ? null : slot.reason().trim();
            jdbc.update("""
                    INSERT INTO teacher_unavailability (teacher_id, term_id, day_of_week, session, period_no, reason)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, teacherId, term.getId(), slot.dayOfWeek(), slot.session(), slot.periodNo(), reason);
        }
        recordAudit(p, "TIMETABLE_UNAVAILABILITY_UPDATED", term.getId() + ":" + teacherId);
        return loadUnavailability(term.getId(), teacherId);
    }

    @Transactional
    public List<ConstraintDto> updateConstraints(UpdateConstraintsInput input, UserPrincipal p) {
        if (!isGiaoVu(p)) {
            throw forbidden("Chỉ giáo vụ được điều chỉnh ràng buộc thời khóa biểu");
        }
        Term term = required(terms.findById(input.termId()));
        Long termId = term.getId();
        ensureDefaultConstraints(termId);

        Map<String, Boolean> existingHardFlag = new HashMap<>();
        jdbc.query("SELECT constraint_key, is_hard FROM timetable_constraints WHERE term_id = ?", (rs) -> {
            existingHardFlag.put(rs.getString(1), rs.getBoolean(2));
        }, termId);

        for (ConstraintItemInput item : input.items()) {
            Boolean isHard = existingHardFlag.get(item.key());
            if (isHard == null) {
                throw invalid("Ràng buộc không tồn tại: " + item.key());
            }
            if (isHard) {
                throw invalid("Không thể chỉnh trọng số của ràng buộc cứng: " + item.key());
            }
        }

        for (ConstraintItemInput item : input.items()) {
            String paramsJson = JSON.writeValueAsString(item.params() == null ? Map.of() : item.params());
            jdbc.update("""
                    UPDATE timetable_constraints
                    SET weight = ?, params_json = ?::jsonb
                    WHERE term_id = ? AND constraint_key = ?
                    """, item.weight(), paramsJson, termId, item.key());
        }
        recordAudit(p, "TIMETABLE_CONSTRAINTS_UPDATED", termId.toString());
        return loadConstraints(termId);
    }

    @Transactional
    public ClassConfigDto updateClassSession(Long classId, UpdateClassSessionInput input, UserPrincipal p) {
        if (!isGiaoVu(p) && !isBgh(p)) {
            throw forbidden("Chỉ giáo vụ hoặc Ban giám hiệu được đổi buổi học của lớp");
        }
        String normalized = ClassSession.parse(input.session()).name();
        int updated = jdbc.update(
                "UPDATE classes SET session = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                normalized, classId);
        if (updated != 1) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học");
        }
        recordAudit(p, "TIMETABLE_CLASS_SESSION_UPDATED", classId + ":" + normalized);
        return jdbc.queryForObject("""
                SELECT id, name, grade_level, session, room_id
                FROM classes WHERE id = ?
                """, (rs, i) -> new ClassConfigDto(
                rs.getLong(1), rs.getString(2), rs.getInt(3), rs.getString(4), rs.getObject(5, Long.class)),
                classId);
    }

    public List<VersionDto> listVersions(Long termId, UserPrincipal p) {
        if (!isGiaoVu(p) && !isBgh(p)) {
            throw forbidden("Không có quyền xem danh sách phiên bản thời khóa biểu");
        }
        required(terms.findById(termId));
        return jdbc.query("""
                SELECT id, term_id, name, status, version, generator_seed, violation_count,
                       generated_at, submitted_at, approved_by, approved_at, published_at
                FROM timetable_versions
                WHERE term_id = ?
                ORDER BY id DESC
                """, (rs, i) -> toVersionDto(mapVersionRow(rs), p), termId);
    }

    @Transactional
    public GenerateResultDto generate(GenerateTimetableInput input, UserPrincipal p) {
        if (!isGiaoVuGenerate(p)) {
            throw forbidden("Cần quyền giáo vụ (TIMETABLE_GENERATE) để xếp thời khóa biểu tự động");
        }
        Term term = required(terms.findById(input.termId()));
        Long termId = term.getId();
        ensureDefaultConstraints(termId);
        refreshRequirementsInternal(term);

        List<Entry> lockedEntries = new ArrayList<>();
        List<Violation> preViolations = new ArrayList<>();
        Problem baseProblem = buildProblem(term, List.of());

        if (input.baseVersionId() != null) {
            VersionRow baseVer = findVersionOrThrow(input.baseVersionId());
            if (!baseVer.termId().equals(termId)) {
                throw invalid("Phiên bản gốc không thuộc cùng học kỳ");
            }
            Map<String, Requirement> reqMap = baseProblem.requirements().stream()
                    .collect(Collectors.toMap(r -> r.classId() + ":" + r.subjectId(), r -> r));
            Map<String, Integer> lockedPerSubject = new HashMap<>();

            for (StoredEntry se : loadStoredEntries(baseVer.id())) {
                if (!se.isLocked() || !"LESSON".equals(se.kind())) {
                    continue;
                }
                String key = se.classId() + ":" + se.subjectId();
                Requirement req = reqMap.get(key);
                if (req == null) {
                    preViolations.add(new Violation("LOCKED_REQUIREMENT", Severity.HARD,
                            "Tiết khóa thuộc phân công giảng dạy đã bị gỡ bỏ",
                            Map.of("classId", se.classId(), "subjectId", se.subjectId(),
                                    "dayOfWeek", se.dayOfWeek(), "session", se.session(), "periodNo", se.periodNo())));
                    continue;
                }
                int used = lockedPerSubject.getOrDefault(key, 0);
                if (used >= req.periodsPerWeek()) {
                    preViolations.add(new Violation("LOCKED_WEEKLY_PERIODS", Severity.HARD,
                            "Số tiết khóa vượt quá số tiết yêu cầu mới của môn",
                            Map.of("classId", se.classId(), "subjectId", se.subjectId(),
                                    "dayOfWeek", se.dayOfWeek(), "session", se.session(), "periodNo", se.periodNo())));
                    continue;
                }
                lockedPerSubject.put(key, used + 1);
                lockedEntries.add(new Entry(
                        se.classId(), se.subjectId(), req.teacherId(), se.roomId(),
                        new Slot(se.dayOfWeek(), Session.valueOf(se.session()), se.periodNo()),
                        Kind.valueOf(se.kind()), true));
            }
        }

        Problem problem = buildProblem(term, lockedEntries);
        Solution solution = solver.solve(problem, input.seed());

        List<Violation> allViolations = new ArrayList<>(preViolations);
        allViolations.addAll(solution.violations());

        String trimmedName = input.name().trim();
        long versionId = Objects.requireNonNull(jdbc.queryForObject("""
                INSERT INTO timetable_versions (term_id, name, status, generator_seed, version, violation_count)
                VALUES (?, ?, 'DRAFT', ?, 0, ?)
                RETURNING id
                """, Long.class, termId, trimmedName, input.seed(), allViolations.size()));

        for (Entry e : solution.entries()) {
            jdbc.update("""
                    INSERT INTO timetable_entries (
                        version_id, class_id, day_of_week, session, period_no,
                        subject_id, teacher_id, room_id, kind, is_locked
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, versionId, e.classId(), e.slot().day(), e.slot().session().name(), e.slot().period(),
                    e.subjectId(), e.teacherId(), e.roomId(), e.kind().name(), e.locked());
        }

        persistViolations(versionId, allViolations);
        recordAudit(p, "TIMETABLE_GENERATED", Long.toString(versionId));

        VersionRow created = findVersionOrThrow(versionId);
        List<ViolationDto> violationDtos = loadViolations(versionId);
        return new GenerateResultDto(versionId, toVersionDto(created, p), violationDtos);
    }

    public VersionDetailDto getVersionDetail(Long versionId, Long classId, Long teacherId, Long roomId, UserPrincipal p) {
        VersionRow ver = findVersionOrThrow(versionId);
        boolean manager = isGiaoVu(p) || isBgh(p);
        Long effectiveTeacherFilter = teacherId;

        if (!manager) {
            if (!isTeacher(p)) {
                throw forbidden("Học sinh và phụ huynh vui lòng tra cứu qua /api/v1/timetable/me");
            }
            if (!"PUBLISHED".equals(ver.status())) {
                throw forbidden("Giáo viên chỉ được xem phiên bản thời khóa biểu đã công bố");
            }
            if (teacherId != null && !teacherId.equals(p.getId())) {
                throw forbidden("Giáo viên chỉ được xem thời khóa biểu được phân công của mình");
            }
            if (classId != null && !access.homeroom(p, classId)) {
                effectiveTeacherFilter = p.getId();
            } else if (classId == null) {
                effectiveTeacherFilter = p.getId();
            }
        }

        List<EntryDto> entries = loadEntryDtos(versionId, classId, effectiveTeacherFilter, roomId);
        List<ViolationDto> violations = manager ? loadViolations(versionId) : List.of();
        return new VersionDetailDto(toVersionDto(ver, p), loadPeriods(), entries, violations);
    }

    @Transactional
    public EntryUpdateResultDto updateEntry(Long versionId, Long entryId, UpdateEntryInput input, UserPrincipal p) {
        if (!isGiaoVu(p)) {
            throw forbidden("Chỉ giáo vụ được chỉnh sửa tiết học trong thời khóa biểu");
        }
        VersionRow ver = findVersionForUpdateOrThrow(versionId);
        if (!"DRAFT".equals(ver.status())) {
            throw new AppException(HttpStatus.CONFLICT, "TIMETABLE_NOT_DRAFT", "Chỉ được chỉnh tay phiên bản đang ở trạng thái DRAFT");
        }
        version(input.version(), ver.version());

        StoredEntry target = jdbc.query("""
                SELECT id, version_id, class_id, day_of_week, session, period_no,
                       subject_id, teacher_id, room_id, kind, is_locked
                FROM timetable_entries WHERE id = ? AND version_id = ? FOR UPDATE
                """, rs -> rs.next() ? mapStoredEntry(rs) : null, entryId, versionId);
        if (target == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "ENTRY_NOT_FOUND", "Không tìm thấy tiết học trong phiên bản này");
        }

        boolean sameSlot = target.dayOfWeek() == input.dayOfWeek()
                && target.session().equals(input.session())
                && target.periodNo() == input.periodNo()
                && Objects.equals(target.roomId(), input.roomId());

        if (!"LESSON".equals(target.kind())) {
            if (!sameSlot || !Boolean.TRUE.equals(input.isLocked())) {
                throw new AppException(HttpStatus.CONFLICT, "FIXED_PERIOD_CONFLICT",
                        "Không thể di chuyển hoặc mở khóa tiết cố định Chào cờ / Sinh hoạt lớp");
            }
        }

        Term term = required(terms.findById(ver.termId()));
        Problem problem = buildProblem(term, List.of());

        Set<String> validPeriods = loadPeriods().stream()
                .map(pr -> pr.session() + ":" + pr.periodNo()).collect(Collectors.toSet());
        if (!validPeriods.contains(input.session() + ":" + input.periodNo())) {
            throw new AppException(HttpStatus.CONFLICT, "INVALID_SLOT", "Tiết học không thuộc khung tiết hợp lệ");
        }

        Classroom classroom = problem.classrooms().stream()
                .filter(c -> c.id() == target.classId()).findFirst()
                .orElseThrow(() -> new AppException(HttpStatus.CONFLICT, "CLASS_NOT_FOUND", "Không tìm thấy cấu hình lớp"));

        Session targetSession = Session.valueOf(input.session());
        Slot newSlot = new Slot(input.dayOfWeek(), targetSession, input.periodNo());
        if (!TimetableSolver.isSlotAllowed(classroom, newSlot)) {
            throw new AppException(HttpStatus.CONFLICT, "WRONG_CLASS_SESSION",
                    classroom.isBoth()
                            ? "Lớp học nguyên ngày chỉ xếp tiết Sáng Thứ 2–Thứ 6 và Chiều Thứ 2–Thứ 5 (tiết 1–4)"
                            : "Tiết chỉnh tay khác buổi học của lớp");
        }

        if ("LESSON".equals(target.kind())
                && (newSlot.equals(TimetableSolver.fixedSlot(classroom, Kind.SALUTE))
                || newSlot.equals(TimetableSolver.fixedSlot(classroom, Kind.HOMEROOM)))) {
            throw new AppException(HttpStatus.CONFLICT, "FIXED_PERIOD_CONFLICT",
                    "Không thể đặt tiết học thường vào vị trí cố định Chào cờ hoặc Sinh hoạt lớp");
        }

        List<StoredEntry> others = loadStoredEntries(versionId).stream()
                .filter(e -> !e.id().equals(entryId)).toList();

        for (StoredEntry other : others) {
            if (other.dayOfWeek() == input.dayOfWeek() && other.session().equals(input.session()) && other.periodNo() == input.periodNo()) {
                if (other.classId().equals(target.classId())) {
                    throw new AppException(HttpStatus.CONFLICT, "CLASS_OVERLAP", "Trùng tiết của lớp tại ô đã chọn");
                }
                if (target.teacherId() != null && target.teacherId().equals(other.teacherId())) {
                    throw new AppException(HttpStatus.CONFLICT, "TEACHER_OVERLAP", "Giáo viên bị trùng lịch dạy ở lớp khác tại ô đã chọn");
                }
                if (input.roomId() != null && input.roomId().equals(other.roomId())) {
                    throw new AppException(HttpStatus.CONFLICT, "ROOM_OVERLAP", "Phòng học đã có lớp khác sử dụng tại ô đã chọn");
                }
            }
        }

        if (target.teacherId() != null && problem.unavailable().contains(new Unavailable(target.teacherId(), newSlot))) {
            throw new AppException(HttpStatus.CONFLICT, "TEACHER_BUSY", "Giáo viên đã đăng ký bận tại ô tiết này");
        }

        if (input.roomId() != null) {
            Room room = problem.rooms().stream().filter(r -> r.id() == input.roomId()).findFirst()
                    .orElseThrow(() -> new AppException(HttpStatus.CONFLICT, "ROOM_INVALID", "Phòng học không tồn tại"));
            if (room.capacity() < classroom.size()) {
                throw new AppException(HttpStatus.CONFLICT, "ROOM_CAPACITY", "Sức chứa phòng học nhỏ hơn sĩ số lớp");
            }
            Requirement req = problem.requirements().stream()
                    .filter(r -> r.classId() == target.classId() && r.subjectId().equals(target.subjectId()))
                    .findFirst().orElse(null);
            if ("LESSON".equals(target.kind()) && req != null && req.roomType() != null && !req.roomType().equals(room.type())) {
                throw new AppException(HttpStatus.CONFLICT, "ROOM_TYPE_MISMATCH", "Loại phòng không khớp yêu cầu môn học");
            }
        }

        jdbc.update("""
                UPDATE timetable_entries
                SET day_of_week = ?, session = ?, period_no = ?, room_id = ?, is_locked = ?
                WHERE id = ? AND version_id = ?
                """, input.dayOfWeek(), input.session(), input.periodNo(), input.roomId(), input.isLocked(), entryId, versionId);

        List<Entry> updatedAllEntries = loadStoredEntries(versionId).stream().map(StoredEntry::toSolverEntry).toList();
        List<Violation> recomputed = solver.violations(problem, updatedAllEntries);
        jdbc.update("DELETE FROM timetable_violations WHERE version_id = ?", versionId);
        persistViolations(versionId, recomputed);

        int updatedVer = jdbc.update("""
                UPDATE timetable_versions
                SET version = version + 1, violation_count = ?
                WHERE id = ? AND version = ?
                """, recomputed.size(), versionId, ver.version());
        if (updatedVer != 1) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Phiên bản thời khóa biểu đã được cập nhật");
        }

        recordAudit(p, "TIMETABLE_ENTRY_UPDATED", versionId + ":" + entryId);
        VersionRow freshVer = findVersionOrThrow(versionId);
        EntryDto freshEntry = loadSingleEntryDto(entryId);
        return new EntryUpdateResultDto(toVersionDto(freshVer, p), freshEntry, loadViolations(versionId));
    }

    private void assertNoHardViolations(Long versionId) {
        Long hardCount = jdbc.queryForObject(
                "SELECT count(*) FROM timetable_violations WHERE version_id = ? AND severity = 'HARD'",
                Long.class, versionId);
        if (hardCount != null && hardCount > 0) {
            throw new AppException(HttpStatus.CONFLICT, "TIMETABLE_HAS_HARD_VIOLATIONS",
                    "Phiên bản thời khóa biểu còn " + hardCount + " vi phạm ràng buộc cứng (HARD), không thể gửi duyệt hoặc công bố");
        }
    }

    @Transactional
    public VersionDto submitVersion(Long versionId, VersionActionInput input, UserPrincipal p) {
        if (!isGiaoVu(p)) {
            throw forbidden("Chỉ giáo vụ được gửi duyệt thời khóa biểu");
        }
        VersionRow ver = findVersionForUpdateOrThrow(versionId);
        if (!"DRAFT".equals(ver.status())) {
            throw new AppException(HttpStatus.CONFLICT, "INVALID_TIMETABLE_STATE", "Chỉ có thể gửi duyệt phiên bản DRAFT");
        }
        version(input.version(), ver.version());
        assertNoHardViolations(versionId);
        jdbc.update("""
                UPDATE timetable_versions
                SET status = 'SUBMITTED', submitted_at = now(), version = version + 1
                WHERE id = ? AND version = ?
                """, versionId, ver.version());
        recordAudit(p, "TIMETABLE_SUBMITTED", versionId.toString());
        return toVersionDto(findVersionOrThrow(versionId), p);
    }

    @Transactional
    public VersionDto approveVersion(Long versionId, VersionActionInput input, UserPrincipal p) {
        if (!canApprove(p)) {
            throw forbidden("Chỉ Hiệu trưởng hoặc Phó hiệu trưởng phụ trách chuyên môn được duyệt thời khóa biểu");
        }
        VersionRow ver = findVersionForUpdateOrThrow(versionId);
        if (!"SUBMITTED".equals(ver.status())) {
            throw new AppException(HttpStatus.CONFLICT, "INVALID_TIMETABLE_STATE", "Chỉ có thể phê duyệt phiên bản SUBMITTED");
        }
        version(input.version(), ver.version());
        assertNoHardViolations(versionId);
        jdbc.update("""
                UPDATE timetable_versions
                SET status = 'APPROVED', approved_by = ?, approved_at = now(), version = version + 1
                WHERE id = ? AND version = ?
                """, p.getId(), versionId, ver.version());
        recordAudit(p, "TIMETABLE_APPROVED", versionId.toString());
        return toVersionDto(findVersionOrThrow(versionId), p);
    }

    @Transactional
    public VersionDto publishVersion(Long versionId, VersionActionInput input, UserPrincipal p) {
        if (!isGiaoVuPublish(p)) {
            throw forbidden("Cần quyền giáo vụ (TIMETABLE_PUBLISH) để công bố thời khóa biểu");
        }
        VersionRow ver = findVersionForUpdateOrThrow(versionId);
        if (!"APPROVED".equals(ver.status())) {
            throw new AppException(HttpStatus.CONFLICT, "INVALID_TIMETABLE_STATE", "Chỉ có thể công bố phiên bản đã APPROVED");
        }
        version(input.version(), ver.version());
        assertNoHardViolations(versionId);

        jdbc.update("""
                UPDATE timetable_versions
                SET status = 'ARCHIVED', version = version + 1
                WHERE term_id = ? AND status = 'PUBLISHED' AND id <> ?
                """, ver.termId(), versionId);

        jdbc.update("""
                UPDATE timetable_versions
                SET status = 'PUBLISHED', published_at = now(), version = version + 1
                WHERE id = ? AND version = ?
                """, versionId, ver.version());

        recordAudit(p, "TIMETABLE_PUBLISHED", versionId.toString());
        return toVersionDto(findVersionOrThrow(versionId), p);
    }

    @Transactional
    public void deleteVersion(Long versionId, UserPrincipal p) {
        if (!isGiaoVu(p) && !isBgh(p)) {
            throw forbidden("Chỉ giáo vụ hoặc Ban giám hiệu được xóa phiên bản thời khóa biểu");
        }
        VersionRow ver = findVersionForUpdateOrThrow(versionId);
        if ("PUBLISHED".equals(ver.status())) {
            throw new AppException(HttpStatus.CONFLICT, "CANNOT_DELETE_PUBLISHED",
                    "Không thể xóa phiên bản Thời khóa biểu đang áp dụng");
        }
        jdbc.update("DELETE FROM timetable_versions WHERE id = ?", versionId);
        recordAudit(p, "TIMETABLE_VERSION_DELETED", versionId + ":" + ver.status());
    }

    public MyTimetableDto getMyTimetable(Long termId, Long studentId, UserPrincipal p) {
        boolean isStudent = access.role(p, "student");
        boolean isGuardian = access.role(p, "guardian");
        boolean teacher = isTeacher(p);
        if (!isStudent && !isGuardian && !teacher) {
            throw forbidden("Vai trò hiện tại không có thời khóa biểu cá nhân");
        }

        Term term = termId != null ? required(terms.findById(termId))
                : required(terms.findByIsCurrentTrue());
        List<PeriodDto> periods = loadPeriods();

        Set<Long> targetClassIds = new LinkedHashSet<>();
        Long targetTeacherId = null;

        if (isStudent) {
            if (studentId != null && !studentId.equals(p.getId())) {
                throw forbidden("Học sinh chỉ được xem thời khóa biểu của chính mình");
            }
            enrollments.findByStudentIdAndAcademicYearId(p.getId(), term.getAcademicYear().getId())
                    .ifPresent(e -> targetClassIds.add(e.getClassEntity().getId()));
        } else if (isGuardian && (studentId != null || !teacher)) {
            Set<Long> verifiedChildren = access.personalStudents(p);
            if (verifiedChildren.isEmpty()) {
                throw forbidden("Tài khoản phụ huynh chưa có liên kết học sinh đã xác minh");
            }
            if (studentId != null) {
                if (!verifiedChildren.contains(studentId)) {
                    throw forbidden("Chỉ được xem thời khóa biểu của học sinh đã xác minh liên kết");
                }
                enrollments.findByStudentIdAndAcademicYearId(studentId, term.getAcademicYear().getId())
                        .ifPresent(e -> targetClassIds.add(e.getClassEntity().getId()));
            } else {
                for (Long childId : verifiedChildren) {
                    enrollments.findByStudentIdAndAcademicYearId(childId, term.getAcademicYear().getId())
                            .ifPresent(e -> targetClassIds.add(e.getClassEntity().getId()));
                }
            }
        } else {
            if (studentId != null) {
                throw forbidden("Giáo viên không truyền studentId khi xem thời khóa biểu cá nhân");
            }
            targetTeacherId = p.getId();
        }

        VersionRow published = jdbc.query("""
                SELECT id, term_id, name, status, version, generator_seed, violation_count,
                       generated_at, submitted_at, approved_by, approved_at, published_at
                FROM timetable_versions
                WHERE term_id = ? AND status = 'PUBLISHED'
                ORDER BY id DESC LIMIT 1
                """, rs -> rs.next() ? mapVersionRow(rs) : null, term.getId());

        if (published == null) {
            return new MyTimetableDto(null, periods, List.of());
        }

        List<EntryDto> entries;
        if (targetTeacherId != null) {
            entries = loadEntryDtos(published.id(), null, targetTeacherId, null);
        } else if (!targetClassIds.isEmpty()) {
            entries = new ArrayList<>();
            for (Long cId : targetClassIds) {
                entries.addAll(loadEntryDtos(published.id(), cId, null, null));
            }
        } else {
            entries = List.of();
        }

        return new MyTimetableDto(toVersionDto(published, p), periods, entries);
    }

    private Problem buildProblem(Term term, List<Entry> locked) {
        Long termId = term.getId();
        Long yearId = term.getAcademicYear().getId();

        List<Classroom> classrooms = jdbc.query("""
                SELECT c.id, c.session, c.room_id, c.homeroom_teacher_id,
                       GREATEST(c.student_count, (SELECT count(*)::int FROM enrollments e WHERE e.class_id = c.id AND e.status IN ('STUDYING','GRADUATED')))
                FROM classes c
                WHERE c.academic_year_id = ?
                ORDER BY c.id
                """, (rs, i) -> new Classroom(
                rs.getLong(1),
                ClassSession.parse(rs.getString(2)),
                rs.getObject(3, Long.class),
                rs.getObject(4, Long.class),
                rs.getInt(5)), yearId);

        List<Room> rooms = jdbc.query("""
                SELECT id, type, capacity FROM rooms ORDER BY id
                """, (rs, i) -> new Room(rs.getLong(1), rs.getString(2), rs.getInt(3)));

        List<Requirement> requirements = jdbc.query("""
                SELECT class_id, subject_id, teacher_id, periods_per_week, prefer_double, room_type
                FROM timetable_requirements
                WHERE term_id = ?
                ORDER BY class_id, subject_id
                """, (rs, i) -> new Requirement(
                rs.getLong(1), rs.getString(2), rs.getLong(3),
                rs.getInt(4), rs.getBoolean(5), rs.getString(6)), termId);

        Set<Unavailable> unavailable = new LinkedHashSet<>(jdbc.query("""
                SELECT teacher_id, day_of_week, session, period_no
                FROM teacher_unavailability
                WHERE term_id = ?
                """, (rs, i) -> new Unavailable(
                rs.getLong(1), new Slot(rs.getInt(2), Session.valueOf(rs.getString(3)), rs.getInt(4))), termId));

        Map<String, Integer> weights = new LinkedHashMap<>();
        Map<String, Map<String, Object>> constraintParams = new LinkedHashMap<>();
        jdbc.query("""
                SELECT constraint_key, weight, params_json::text
                FROM timetable_constraints
                WHERE term_id = ? AND NOT is_hard
                """, (rs) -> {
            String cKey = rs.getString(1);
            weights.put(cKey, rs.getInt(2));
            String rawParams = rs.getString(3);
            if (rawParams != null && !rawParams.isBlank()) {
                constraintParams.put(cKey, JSON.readValue(rawParams, MAP_TYPE));
            }
        }, termId);

        return new Problem(classrooms, rooms, requirements, unavailable, locked, weights, constraintParams);
    }

    private void persistViolations(Long versionId, List<Violation> violations) {
        for (Violation v : violations) {
            Map<String, Object> details = new LinkedHashMap<>(v.details());
            details.putIfAbsent("message", v.message());
            jdbc.update("""
                    INSERT INTO timetable_violations (version_id, constraint_key, severity, detail_json)
                    VALUES (?, ?, ?, ?::jsonb)
                    """, versionId, v.constraintKey(), v.severity().name(), JSON.writeValueAsString(details));
        }
    }

    private List<ViolationDto> loadViolations(Long versionId) {
        return jdbc.query("""
                SELECT constraint_key, severity, detail_json::text
                FROM timetable_violations
                WHERE version_id = ?
                ORDER BY id
                """, (rs, i) -> {
            String key = rs.getString(1);
            String sev = rs.getString(2);
            Map<String, Object> raw = JSON.readValue(rs.getString(3), MAP_TYPE);
            Map<String, Object> clean = new LinkedHashMap<>(raw);
            Object msgObj = clean.remove("message");
            String message = msgObj instanceof String s ? s : defaultViolationMessage(key);
            return new ViolationDto(key, sev, message, clean);
        }, versionId);
    }

    private static String defaultViolationMessage(String key) {
        return switch (key) {
            case "SPLIT_TWO" -> "Môn hai tiết được xếp cùng ngày";
            case "DOUBLE_PERIOD" -> "Môn ưu tiên tiết đôi chưa có tiết liền";
            case "TEACHER_GAP" -> "Giáo viên có tiết trống trong buổi";
            case "TEACHER_MAX_PER_DAY" -> "Giáo viên vượt số tiết khuyến nghị trong ngày/buổi";
            case "BALANCE_DAYS" -> "Số tiết chênh lệch giữa các ngày";
            case "WEEKLY_PERIODS" -> "Số tiết không khớp yêu cầu";
            default -> "Vi phạm ràng buộc " + key;
        };
    }

    private List<PeriodDto> loadPeriods() {
        return jdbc.query("""
                SELECT session, period_no, start_time, end_time
                FROM timetable_periods
                ORDER BY (session = 'MORNING') DESC, period_no ASC
                """, (rs, i) -> new PeriodDto(
                rs.getString(1), rs.getInt(2),
                TIME_FMT.format(rs.getTime(3).toLocalTime()),
                TIME_FMT.format(rs.getTime(4).toLocalTime())));
    }

    private List<RequirementDto> loadRequirements(Long termId) {
        return jdbc.query("""
                SELECT class_id, subject_id, teacher_id, periods_per_week, prefer_double, room_type
                FROM timetable_requirements
                WHERE term_id = ?
                ORDER BY class_id, subject_id
                """, (rs, i) -> new RequirementDto(
                rs.getLong(1), rs.getString(2), rs.getLong(3),
                rs.getInt(4), rs.getBoolean(5), rs.getString(6)), termId);
    }

    private List<UnavailabilityDto> loadUnavailability(Long termId, Long teacherId) {
        if (teacherId == null) {
            return jdbc.query("""
                    SELECT teacher_id, day_of_week, session, period_no, reason
                    FROM teacher_unavailability
                    WHERE term_id = ?
                    ORDER BY teacher_id, day_of_week, (session = 'MORNING') DESC, period_no
                    """, (rs, i) -> new UnavailabilityDto(
                    rs.getLong(1), rs.getInt(2), rs.getString(3), rs.getInt(4), rs.getString(5)), termId);
        }
        return jdbc.query("""
                SELECT teacher_id, day_of_week, session, period_no, reason
                FROM teacher_unavailability
                WHERE term_id = ? AND teacher_id = ?
                ORDER BY day_of_week, (session = 'MORNING') DESC, period_no
                """, (rs, i) -> new UnavailabilityDto(
                rs.getLong(1), rs.getInt(2), rs.getString(3), rs.getInt(4), rs.getString(5)), termId, teacherId);
    }

    private List<ConstraintDto> loadConstraints(Long termId) {
        return jdbc.query("""
                SELECT constraint_key, is_hard, weight, params_json::text
                FROM timetable_constraints
                WHERE term_id = ?
                ORDER BY is_hard DESC, constraint_key ASC
                """, (rs, i) -> new ConstraintDto(
                rs.getString(1), rs.getBoolean(2), rs.getInt(3),
                JSON.readValue(rs.getString(4), MAP_TYPE)), termId);
    }

    private VersionRow findVersionOrThrow(Long versionId) {
        VersionRow row = jdbc.query("""
                SELECT id, term_id, name, status, version, generator_seed, violation_count,
                       generated_at, submitted_at, approved_by, approved_at, published_at
                FROM timetable_versions WHERE id = ?
                """, rs -> rs.next() ? mapVersionRow(rs) : null, versionId);
        if (row == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "TIMETABLE_NOT_FOUND", "Không tìm thấy phiên bản thời khóa biểu");
        }
        return row;
    }

    private VersionRow findVersionForUpdateOrThrow(Long versionId) {
        VersionRow row = jdbc.query("""
                SELECT id, term_id, name, status, version, generator_seed, violation_count,
                       generated_at, submitted_at, approved_by, approved_at, published_at
                FROM timetable_versions WHERE id = ? FOR UPDATE
                """, rs -> rs.next() ? mapVersionRow(rs) : null, versionId);
        if (row == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "TIMETABLE_NOT_FOUND", "Không tìm thấy phiên bản thời khóa biểu");
        }
        return row;
    }

    private static VersionRow mapVersionRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new VersionRow(
                rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                rs.getLong(5), rs.getInt(6), rs.getInt(7),
                toInstant(rs.getTimestamp(8)), toInstant(rs.getTimestamp(9)),
                rs.getObject(10, Long.class), toInstant(rs.getTimestamp(11)), toInstant(rs.getTimestamp(12)));
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }

    private List<StoredEntry> loadStoredEntries(Long versionId) {
        return jdbc.query("""
                SELECT id, version_id, class_id, day_of_week, session, period_no,
                       subject_id, teacher_id, room_id, kind, is_locked
                FROM timetable_entries
                WHERE version_id = ?
                ORDER BY class_id, day_of_week, (session = 'MORNING') DESC, period_no
                """, (rs, i) -> mapStoredEntry(rs), versionId);
    }

    private static StoredEntry mapStoredEntry(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new StoredEntry(
                rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getInt(4), rs.getString(5), rs.getInt(6),
                rs.getString(7), rs.getObject(8, Long.class), rs.getObject(9, Long.class),
                rs.getString(10), rs.getBoolean(11));
    }

    private List<EntryDto> loadEntryDtos(Long versionId, Long classId, Long teacherId, Long roomId) {
        return namedJdbc.query("""
                SELECT e.id, e.class_id, c.name AS class_name, e.subject_id, s.name AS subject_name,
                       e.teacher_id, u.full_name AS teacher_name, e.room_id, r.name AS room_name,
                       e.kind, e.day_of_week, e.session, e.period_no, e.is_locked
                FROM timetable_entries e
                JOIN classes c ON c.id = e.class_id
                JOIN subjects s ON s.id = e.subject_id
                LEFT JOIN users u ON u.id = e.teacher_id
                LEFT JOIN rooms r ON r.id = e.room_id
                WHERE e.version_id = :versionId
                  AND (CAST(:classId AS BIGINT) IS NULL OR e.class_id = :classId)
                  AND (CAST(:teacherId AS BIGINT) IS NULL OR e.teacher_id = :teacherId)
                  AND (CAST(:roomId AS BIGINT) IS NULL OR e.room_id = :roomId)
                ORDER BY c.grade_level, c.name, e.day_of_week, (e.session = 'MORNING') DESC, e.period_no
                """, new MapSqlParameterSource()
                        .addValue("versionId", versionId)
                        .addValue("classId", classId)
                        .addValue("teacherId", teacherId)
                        .addValue("roomId", roomId),
                (rs, i) -> new EntryDto(
                        rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                        rs.getObject(6, Long.class), rs.getString(7), rs.getObject(8, Long.class), rs.getString(9),
                        rs.getString(10), rs.getInt(11), rs.getString(12), rs.getInt(13), rs.getBoolean(14)));
    }

    private EntryDto loadSingleEntryDto(Long entryId) {
        return jdbc.queryForObject("""
                SELECT e.id, e.class_id, c.name AS class_name, e.subject_id, s.name AS subject_name,
                       e.teacher_id, u.full_name AS teacher_name, e.room_id, r.name AS room_name,
                       e.kind, e.day_of_week, e.session, e.period_no, e.is_locked
                FROM timetable_entries e
                JOIN classes c ON c.id = e.class_id
                JOIN subjects s ON s.id = e.subject_id
                LEFT JOIN users u ON u.id = e.teacher_id
                LEFT JOIN rooms r ON r.id = e.room_id
                WHERE e.id = ?
                """, (rs, i) -> new EntryDto(
                rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getObject(6, Long.class), rs.getString(7), rs.getObject(8, Long.class), rs.getString(9),
                rs.getString(10), rs.getInt(11), rs.getString(12), rs.getInt(13), rs.getBoolean(14)), entryId);
    }

    private void recordAudit(UserPrincipal p, String action, String resourceId) {
        audit.record(p.getId().toString(), "USER", action, "TIMETABLE", resourceId, null, null, null, "SUCCESS");
    }
}
