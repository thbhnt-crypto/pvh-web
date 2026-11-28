package vn.edu.thptphanvanhon.backend.modules.emulation;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.emulation.EmulationDtos.*;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class EmulationService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String REGULATION_NOTE =
            "Thang điểm thi đua nề nếp nội bộ (thông lệ — cần nhà trường xác nhận; bản gọn dùng cán bộ Giám thị / Đoàn trường chấm trực tiếp). Tự động cộng/trừ điểm giờ học A/B/C/D từ Sổ đầu bài M8.";

    private static final List<CriteriaDto> FIXED_CRITERIA = List.of(
            new CriteriaDto("LATE_ARRIVAL", "Đi học trễ", "PENALTY", "Điểm trừ nề nếp", -2),
            new CriteriaDto("UNIFORM_VIOLATION", "Sai đồng phục / tác phong", "PENALTY", "Điểm trừ nề nếp", -2),
            new CriteriaDto("HYGIENE_ISSUE", "Vệ sinh lớp chưa đạt", "PENALTY", "Điểm trừ nề nếp", -3),
            new CriteriaDto("DISORDER", "Mất trật tự / vi phạm nội quy", "PENALTY", "Điểm trừ nề nếp", -4),
            new CriteriaDto("GOOD_DEED", "Gương người tốt việc tốt", "BONUS", "Điểm cộng thi đua", 3),
            new CriteriaDto("CLEAN_CLASS", "Lớp sạch đẹp tiêu biểu", "BONUS", "Điểm cộng thi đua", 2),
            new CriteriaDto("ACTIVITY_BONUS", "Thành tích phong trào / Đoàn", "BONUS", "Điểm cộng thi đua", 5)
    );
    private static final Map<String, CriteriaDto> CRITERIA_MAP;
    static {
        Map<String, CriteriaDto> m = new LinkedHashMap<>();
        for (CriteriaDto c : FIXED_CRITERIA) m.put(c.code(), c);
        CRITERIA_MAP = Collections.unmodifiableMap(m);
    }

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final AuditService audit;

    public EmulationService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicAccess access,
            AuditService audit) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.access = access;
        this.audit = audit;
    }

    public record PagedEntries(EmulationListData data, PageMeta meta) {}

    public List<CriteriaDto> listCriteria() {
        return FIXED_CRITERIA;
    }

    public PagedEntries listEntries(
            Long yearId, Integer weekNumber, Long classId, String criteriaCode, int page, int size, UserPrincipal p) {
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        Long resolvedYearId = yearId != null ? yearId : findCurrentAcademicYearId();
        boolean isStaff = isStaffOrTeacher(p);
        Set<Long> studentAllowedClasses = isStaff ? Set.of() : findPersonalClassIds(p, resolvedYearId);
        if (!isStaff && studentAllowedClasses.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "EMULATION_FORBIDDEN",
                    "Bạn không có quyền xem sổ chấm điểm thi đua nề nếp.");
        }

        StringBuilder where = new StringBuilder(" WHERE e.academic_year_id = :yearId ");
        MapSqlParameterSource params = new MapSqlParameterSource("yearId", resolvedYearId);
        if (!isStaff) {
            where.append(" AND e.class_id IN (:allowedClasses) ");
            params.addValue("allowedClasses", studentAllowedClasses);
        }
        if (weekNumber != null) {
            where.append(" AND e.week_number = :weekNumber ");
            params.addValue("weekNumber", weekNumber);
        }
        if (classId != null) {
            if (!isStaff && !studentAllowedClasses.contains(classId)) {
                throw new AppException(HttpStatus.FORBIDDEN, "EMULATION_FORBIDDEN",
                        "Học sinh/Phụ huynh chỉ xem được thi đua của lớp mình.");
            }
            where.append(" AND e.class_id = :classId ");
            params.addValue("classId", classId);
        }
        if (criteriaCode != null && !criteriaCode.isBlank()) {
            where.append(" AND e.criteria_code = :criteriaCode ");
            params.addValue("criteriaCode", criteriaCode.trim().toUpperCase(Locale.ROOT));
        }

        Map<String, Object> sumRow = namedJdbc.queryForMap("""
                SELECT count(*) AS total_entries,
                       COALESCE(sum(e.points) FILTER (WHERE e.points > 0), 0) AS bonus_pts,
                       COALESCE(sum(e.points) FILTER (WHERE e.points < 0), 0) AS penalty_pts,
                       count(DISTINCT e.class_id) AS classes_cnt
                FROM class_emulation_entries e
                """ + where, params);
        long total = ((Number) sumRow.get("total_entries")).longValue();
        EmulationSummaryDto summary = new EmulationSummaryDto(
                total,
                ((Number) sumRow.get("bonus_pts")).longValue(),
                ((Number) sumRow.get("penalty_pts")).longValue(),
                ((Number) sumRow.get("classes_cnt")).longValue());

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        boolean redactNotes = !isStaff;
        List<EmulationEntryDto> items = namedJdbc.query("""
                SELECT e.id, e.academic_year_id, e.week_number, e.entry_date, e.class_id, c.name AS class_name,
                       e.criteria_code, e.points, e.note, e.recorded_by, u.full_name AS recorded_by_name,
                       e.version, e.created_at
                FROM class_emulation_entries e
                JOIN classes c ON c.id = e.class_id
                LEFT JOIN users u ON u.id = e.recorded_by
                """ + where + " ORDER BY e.entry_date DESC, e.id DESC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> {
                    String code = rs.getString("criteria_code");
                    String label = criteriaLabel(code);
                    String note = redactNotes ? label : rs.getString("note");
                    return new EmulationEntryDto(
                            rs.getLong("id"),
                            rs.getLong("academic_year_id"),
                            rs.getInt("week_number"),
                            toLocalDate(rs.getDate("entry_date")),
                            rs.getLong("class_id"),
                            rs.getString("class_name"),
                            code,
                            label,
                            rs.getInt("points"),
                            note,
                            rs.getObject("recorded_by") == null ? null : rs.getLong("recorded_by"),
                            rs.getString("recorded_by_name"),
                            rs.getLong("version"),
                            toInstant(rs.getTimestamp("created_at")));
                });

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PagedEntries(new EmulationListData(items, summary), new PageMeta(page, size, total, totalPages));
    }

    @Transactional
    public EmulationEntryDto createEntry(CreateEmulationEntryRequest req, UserPrincipal p) {
        requireRecorder(p);
        if (req == null || req.classId() == null || req.criteriaCode() == null || req.criteriaCode().isBlank()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EMULATION_DATA",
                    "Vui lòng chọn lớp học và tiêu chí thi đua hợp lệ.");
        }
        String code = req.criteriaCode().trim().toUpperCase(Locale.ROOT);
        CriteriaDto criteria = CRITERIA_MAP.get(code);
        if (criteria == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EMULATION_CRITERIA",
                    "Mã tiêu chí thi đua không hợp lệ: " + code);
        }

        List<Map<String, Object>> clsRows = jdbc.queryForList(
                "SELECT id, academic_year_id, name FROM classes WHERE id = ?", req.classId());
        if (clsRows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học.");
        }
        Long classYearId = ((Number) clsRows.getFirst().get("academic_year_id")).longValue();
        Long yearId = req.yearId() != null ? req.yearId() : classYearId;
        if (!yearId.equals(classYearId)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EMULATION_DATA",
                    "Lớp học không thuộc năm học đã chọn.");
        }
        LocalDate entryDate = req.entryDate() != null ? req.entryDate() : LocalDate.now(VN_ZONE);
        int weekNumber = req.weekNumber() != null ? req.weekNumber() : inferWeekNumber(yearId, entryDate);
        if (weekNumber < 1 || weekNumber > 45) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EMULATION_DATA", "Tuần học hợp lệ từ 1 đến 45.");
        }
        int points = req.points() != null ? req.points() : criteria.defaultPoints();
        if (points == 0 || points < -20 || points > 20) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EMULATION_DATA",
                    "Điểm cộng/trừ phải khác 0 và nằm trong khoảng -20 đến +20.");
        }
        if ("PENALTY".equals(criteria.category()) && points > 0) {
            points = -points;
        } else if ("BONUS".equals(criteria.category()) && points < 0) {
            points = -points;
        }

        Long id = jdbc.queryForObject("""
                INSERT INTO class_emulation_entries (
                    academic_year_id, week_number, entry_date, class_id, criteria_code, points, note, recorded_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                yearId, weekNumber, entryDate, req.classId(), code, points, trimToNull(req.note(), 500), p.getId());

        audit.record(p.getId().toString(), "USER", "EMULATION_ENTRY_CREATED", "EMULATION_ENTRY",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getEntryById(id);
    }

    @Transactional
    public void deleteEntry(Long id, Long version, UserPrincipal p) {
        EmulationEntryDto cur = getEntryById(id);
        boolean canDelete = access.role(p, "giam_thi") || access.global(p, "principal")
                || (cur.recordedBy() != null && cur.recordedBy().equals(p.getId()));
        if (!canDelete) {
            throw new AppException(HttpStatus.FORBIDDEN, "EMULATION_FORBIDDEN",
                    "Chỉ người chấm hoặc Giám thị / Ban Giám hiệu mới được xóa phiếu thi đua.");
        }
        if (version != null && !version.equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Phiếu thi đua đã bị thay đổi ở phiên khác. Vui lòng tải lại.");
        }
        jdbc.update("DELETE FROM class_emulation_entries WHERE id = ?", id);
        audit.record(p.getId().toString(), "USER", "EMULATION_ENTRY_DELETED", "EMULATION_ENTRY",
                String.valueOf(id), null, null, null, "SUCCESS");
    }

    public WeeklyRankingData getWeeklyRanking(Long yearId, Integer weekNumber, UserPrincipal p) {
        Long resolvedYearId = yearId != null ? yearId : findCurrentAcademicYearId();
        boolean isStaff = isStaffOrTeacher(p);
        Set<Long> personalClasses = isStaff ? Set.of() : findPersonalClassIds(p, resolvedYearId);
        if (!isStaff && personalClasses.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "EMULATION_FORBIDDEN",
                    "Bạn không có quyền xem bảng xếp hạng thi đua.");
        }
        int week = weekNumber != null ? weekNumber : findLatestWeekNumber(resolvedYearId);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                WITH manual_agg AS (
                    SELECT class_id,
                           COALESCE(sum(points) FILTER (WHERE points > 0), 0)::int AS manual_bonus,
                           COALESCE(sum(points) FILTER (WHERE points < 0), 0)::int AS manual_penalty
                    FROM class_emulation_entries
                    WHERE academic_year_id = ? AND week_number = ?
                    GROUP BY class_id
                ),
                ll_agg AS (
                    SELECT ll.class_id,
                           count(*) FILTER (WHERE ll.rating = 'A') AS cnt_a,
                           count(*) FILTER (WHERE ll.rating = 'B') AS cnt_b,
                           count(*) FILTER (WHERE ll.rating = 'C') AS cnt_c,
                           count(*) FILTER (WHERE ll.rating = 'D') AS cnt_d
                    FROM lesson_logs ll
                    JOIN lesson_log_weeks w ON w.id = ll.week_id
                    JOIN terms t ON t.id = ll.term_id
                    WHERE t.academic_year_id = ? AND w.week_number = ?
                      AND ll.status IN ('RECORDED', 'SIGNED')
                    GROUP BY ll.class_id
                )
                SELECT c.id AS class_id, c.name AS class_name, c.grade_level,
                       COALESCE(m.manual_bonus, 0) AS manual_bonus,
                       COALESCE(m.manual_penalty, 0) AS manual_penalty,
                       COALESCE(l.cnt_a, 0) AS cnt_a,
                       COALESCE(l.cnt_b, 0) AS cnt_b,
                       COALESCE(l.cnt_c, 0) AS cnt_c,
                       COALESCE(l.cnt_d, 0) AS cnt_d
                FROM classes c
                LEFT JOIN manual_agg m ON m.class_id = c.id
                LEFT JOIN ll_agg l ON l.class_id = c.id
                WHERE c.academic_year_id = ?
                  AND c.name NOT LIKE 'DEMO-%'
                ORDER BY c.grade_level ASC, c.name ASC
                """, resolvedYearId, week, resolvedYearId, week, resolvedYearId);

        List<ClassWeeklyRankingDto> computed = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            int bonus = ((Number) r.get("manual_bonus")).intValue();
            int penalty = ((Number) r.get("manual_penalty")).intValue();
            long cntA = ((Number) r.get("cnt_a")).longValue();
            long cntB = ((Number) r.get("cnt_b")).longValue();
            long cntC = ((Number) r.get("cnt_c")).longValue();
            long cntD = ((Number) r.get("cnt_d")).longValue();
            int llPts = (int) (cntA * 2 + cntB - cntC * 2 - cntD * 5);
            int totalPts = 100 + bonus + penalty + llPts;
            computed.add(new ClassWeeklyRankingDto(
                    0,
                    ((Number) r.get("class_id")).longValue(),
                    String.valueOf(r.get("class_name")),
                    ((Number) r.get("grade_level")).intValue(),
                    100, bonus, penalty, llPts,
                    cntA, cntB, cntC, cntD, totalPts,
                    ratingLabel(totalPts)));
        }

        computed.sort(Comparator.comparingInt(ClassWeeklyRankingDto::totalPoints).reversed()
                .thenComparing(ClassWeeklyRankingDto::className));

        List<ClassWeeklyRankingDto> ranked = new ArrayList<>();
        int rank = 1;
        for (ClassWeeklyRankingDto item : computed) {
            ClassWeeklyRankingDto withRank = new ClassWeeklyRankingDto(
                    rank++, item.classId(), item.className(), item.gradeLevel(),
                    item.basePoints(), item.manualBonus(), item.manualPenalty(), item.lessonLogPoints(),
                    item.lessonLogGradeA(), item.lessonLogGradeB(), item.lessonLogGradeC(), item.lessonLogGradeD(),
                    item.totalPoints(), item.ratingLabel());
            if (isStaff || personalClasses.contains(item.classId())) {
                ranked.add(withRank);
            }
        }

        String topClass = computed.isEmpty() ? null : computed.getFirst().className();
        double avg = computed.isEmpty() ? 0.0
                : Math.round(computed.stream().mapToInt(ClassWeeklyRankingDto::totalPoints).average().orElse(0.0) * 10.0) / 10.0;
        WeeklyRankingSummaryDto summary = new WeeklyRankingSummaryDto(
                resolvedYearId, week, computed.size(), topClass, avg, REGULATION_NOTE);
        return new WeeklyRankingData(ranked, summary);
    }

    private EmulationEntryDto getEntryById(Long id) {
        List<EmulationEntryDto> rows = jdbc.query("""
                SELECT e.id, e.academic_year_id, e.week_number, e.entry_date, e.class_id, c.name AS class_name,
                       e.criteria_code, e.points, e.note, e.recorded_by, u.full_name AS recorded_by_name,
                       e.version, e.created_at
                FROM class_emulation_entries e
                JOIN classes c ON c.id = e.class_id
                LEFT JOIN users u ON u.id = e.recorded_by
                WHERE e.id = ?
                """, (rs, i) -> {
            String code = rs.getString("criteria_code");
            return new EmulationEntryDto(
                    rs.getLong("id"),
                    rs.getLong("academic_year_id"),
                    rs.getInt("week_number"),
                    toLocalDate(rs.getDate("entry_date")),
                    rs.getLong("class_id"),
                    rs.getString("class_name"),
                    code,
                    criteriaLabel(code),
                    rs.getInt("points"),
                    rs.getString("note"),
                    rs.getObject("recorded_by") == null ? null : rs.getLong("recorded_by"),
                    rs.getString("recorded_by_name"),
                    rs.getLong("version"),
                    toInstant(rs.getTimestamp("created_at")));
        }, id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "EMULATION_ENTRY_NOT_FOUND", "Không tìm thấy phiếu chấm điểm thi đua.");
        }
        return rows.getFirst();
    }

    private void requireRecorder(UserPrincipal p) {
        if (!access.role(p, "giam_thi", "doan_truong") && !access.global(p, "principal")) {
            throw new AppException(HttpStatus.FORBIDDEN, "EMULATION_FORBIDDEN",
                    "Chỉ cán bộ Giám thị, Đoàn trường hoặc Ban Giám hiệu mới có quyền chấm điểm thi đua.");
        }
    }

    private boolean isStaffOrTeacher(UserPrincipal p) {
        return p.getGrants() != null && p.getGrants().stream()
                .anyMatch(g -> !Set.of("student", "guardian", "guest").contains(g.getRoleId()));
    }

    private Set<Long> findPersonalClassIds(UserPrincipal p, Long yearId) {
        Set<Long> studentIds = access.personalStudents(p);
        if (studentIds.isEmpty()) return Set.of();
        MapSqlParameterSource params = new MapSqlParameterSource("stuIds", studentIds).addValue("yearId", yearId);
        return new HashSet<>(namedJdbc.queryForList("""
                SELECT DISTINCT class_id FROM enrollments
                WHERE student_id IN (:stuIds) AND academic_year_id = :yearId AND status = 'STUDYING'
                """, params, Long.class));
    }

    private Long findCurrentAcademicYearId() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM academic_years WHERE is_current = TRUE ORDER BY id DESC LIMIT 1", Long.class);
        if (!ids.isEmpty()) return ids.getFirst();
        ids = jdbc.queryForList("SELECT id FROM academic_years ORDER BY start_date DESC LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private int inferWeekNumber(Long yearId, LocalDate date) {
        List<Integer> wk = jdbc.queryForList("""
                SELECT w.week_number
                FROM lesson_log_weeks w
                JOIN terms t ON t.id = w.term_id
                WHERE t.academic_year_id = ? AND ? BETWEEN w.week_start AND w.week_end
                ORDER BY w.week_number ASC LIMIT 1
                """, Integer.class, yearId, date);
        if (!wk.isEmpty()) return wk.getFirst();
        List<Date> starts = jdbc.queryForList("SELECT start_date FROM academic_years WHERE id = ?", Date.class, yearId);
        if (!starts.isEmpty() && starts.getFirst() != null) {
            long days = Math.max(0, ChronoUnit.DAYS.between(starts.getFirst().toLocalDate(), date));
            return (int) Math.min(45, Math.max(1, (days / 7) + 1));
        }
        return 1;
    }

    private int findLatestWeekNumber(Long yearId) {
        List<Integer> maxWk = jdbc.queryForList(
                "SELECT COALESCE(max(week_number), 1) FROM class_emulation_entries WHERE academic_year_id = ?",
                Integer.class, yearId);
        return maxWk.isEmpty() || maxWk.getFirst() == null ? 1 : maxWk.getFirst();
    }

    public static String criteriaLabel(String code) {
        CriteriaDto c = CRITERIA_MAP.get(code);
        return c != null ? c.label() : (code == null ? "" : code);
    }

    public static String ratingLabel(int totalPoints) {
        if (totalPoints >= 120) return "Xuất sắc";
        if (totalPoints >= 105) return "Tốt";
        if (totalPoints >= 90) return "Khá";
        return "Cần cố gắng";
    }

    private static String trimToNull(String s, int maxLen) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : (t.length() <= maxLen ? t : t.substring(0, maxLen));
    }

    private static LocalDate toLocalDate(Date d) { return d == null ? null : d.toLocalDate(); }
    private static Instant toInstant(Timestamp ts) { return ts == null ? null : ts.toInstant(); }
}
