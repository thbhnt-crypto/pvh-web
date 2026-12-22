package vn.edu.thptphanvanhon.backend.modules.transfer;

import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit.Styles;

import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TimetableExcelService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final List<Integer> DAYS = List.of(1, 2, 3, 4, 5, 6); // 1 = Thứ 2 .. 6 = Thứ 7

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final TermRepository terms;
    private final AcademicAccess access;

    private record VersionInfo(Long id, Long termId, String name, String status) {}
    private record PeriodSlot(String session, int periodNo, String startTime, String endTime) {}
    private record ClassMeta(Long id, String name, int gradeLevel, String session, String homeroomName) {}
    private record TeacherMeta(Long id, String code, String fullName) {}
    private record EntryRow(
            Long classId, String className, String subjectId, String subjectName,
            Long teacherId, String teacherCode, String teacherName,
            String roomCode, String kind, int dayOfWeek, String session, int periodNo) {}

    public ResponseEntity<byte[]> exportPublishedByTerm(
            Long termId, String modeRaw, Long classId, Long teacherId, UserPrincipal p) {
        Term term = termId != null
                ? required(terms.findById(termId))
                : required(terms.findByIsCurrentTrue());
        Long publishedVersionId = jdbc.query("""
                SELECT id FROM timetable_versions
                WHERE term_id = ? AND status = 'PUBLISHED'
                ORDER BY id DESC LIMIT 1
                """, rs -> rs.next() ? rs.getLong(1) : null, term.getId());
        if (publishedVersionId == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "TIMETABLE_PUBLISHED_NOT_FOUND",
                    "Học kỳ này chưa có phiên bản thời khóa biểu được công bố.");
        }
        return exportVersion(publishedVersionId, modeRaw, classId, teacherId, p);
    }

    public ResponseEntity<byte[]> exportVersion(
            Long versionId, String modeRaw, Long classId, Long teacherId, UserPrincipal p) {
        VersionInfo ver = jdbc.query("""
                SELECT id, term_id, name, status FROM timetable_versions WHERE id = ?
                """, rs -> rs.next() ? new VersionInfo(
                rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4)) : null, versionId);
        if (ver == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "TIMETABLE_NOT_FOUND",
                    "Không tìm thấy phiên bản thời khóa biểu.");
        }

        String mode = (modeRaw == null || modeRaw.isBlank())
                ? "CLASS" : modeRaw.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("CLASS", "TEACHER", "SCHOOL").contains(mode)) {
            throw invalid("Tham số mode không hợp lệ (chỉ nhận CLASS, TEACHER hoặc SCHOOL).");
        }

        Term term = required(terms.findById(ver.termId()));
        Long yearId = term.getAcademicYear().getId();
        boolean manager = access.global(p, "principal", "giao_vu");
        boolean teacher = access.role(p, "teacher", "gv_bomon", "gv_chunhiem", "to_truong", "to_pho");

        if (!"PUBLISHED".equals(ver.status())) {
            if (!manager) {
                throw forbidden("Chỉ Giáo vụ hoặc Ban Giám hiệu mới được xuất phiên bản thời khóa biểu chưa công bố.");
            }
        } else if (!manager) {
            if (!teacher) {
                throw forbidden("Bạn không có quyền xuất tệp Excel quản trị thời khóa biểu.");
            }
        }

        Long effectiveTeacherFilter = teacherId;
        Set<Long> allowedClassIds = null;

        if (!manager) {
            // teacher trên bản PUBLISHED
            if ("TEACHER".equals(mode)) {
                if (teacherId != null && !teacherId.equals(p.getId())) {
                    throw forbidden("Giáo viên chỉ được xuất thời khóa biểu cá nhân của chính mình.");
                }
                effectiveTeacherFilter = p.getId();
            } else if ("CLASS".equals(mode)) {
                Set<Long> readable = new LinkedHashSet<>(access.readableClasses(p, yearId));
                List<Long> taughtInVer = jdbc.queryForList(
                        "SELECT DISTINCT class_id FROM timetable_entries WHERE version_id = ? AND teacher_id = ?",
                        Long.class, versionId, p.getId());
                readable.addAll(taughtInVer);
                if (classId != null) {
                    if (!readable.contains(classId)) {
                        throw forbidden("Giáo viên không có phân công giảng dạy hoặc chủ nhiệm lớp đã chọn.");
                    }
                    allowedClassIds = Set.of(classId);
                } else {
                    if (readable.isEmpty()) {
                        throw forbidden("Tài khoản giáo viên chưa có lớp giảng dạy trong học kỳ này.");
                    }
                    allowedClassIds = readable;
                }
            }
        } else if (classId != null) {
            allowedClassIds = Set.of(classId);
        }

        List<PeriodSlot> periods = loadPeriods();
        List<ClassMeta> allClasses = loadClasses(yearId);
        List<EntryRow> entries = loadEntries(versionId);

        return switch (mode) {
            case "CLASS" -> renderByClass(ver, term, periods, allClasses, allowedClassIds, entries);
            case "TEACHER" -> renderByTeacher(ver, term, periods, entries, effectiveTeacherFilter);
            case "SCHOOL" -> renderWholeSchool(ver, term, periods, allClasses, entries);
            default -> throw invalid("Chế độ xuất không hợp lệ.");
        };
    }

    private ResponseEntity<byte[]> renderByClass(
            VersionInfo ver, Term term, List<PeriodSlot> periods,
            List<ClassMeta> allClasses, Set<Long> allowedClassIds, List<EntryRow> entries) {
        List<ClassMeta> targetClasses = allowedClassIds == null
                ? allClasses
                : allClasses.stream().filter(c -> allowedClassIds.contains(c.id())).toList();
        if (targetClasses.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học để xuất thời khóa biểu.");
        }

        Map<Long, Map<String, EntryRow>> entriesByClassSlot = new HashMap<>();
        for (EntryRow e : entries) {
            entriesByClassSlot.computeIfAbsent(e.classId(), k -> new HashMap<>())
                    .put(e.dayOfWeek() + ":" + e.session() + ":" + e.periodNo(), e);
        }

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            for (ClassMeta cls : targetClasses) {
                Sheet sheet = wb.createSheet(ExcelStyleKit.safeSheetName(wb, cls.name()));
                sheet.getPrintSetup().setLandscape(true);

                ExcelStyleKit.setText(sheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
                ExcelStyleKit.setText(sheet.createRow(1), 0,
                        "THỜI KHÓA BIỂU LỚP " + cls.name() + " — HK" + term.getTermNumber()
                                + " (" + term.getAcademicYear().getName() + ")",
                        styles.titleHeader());
                ExcelStyleKit.setText(sheet.createRow(2), 0,
                        "GVCN: " + cls.homeroomName() + " | Buổi học: " + formatClassSession(cls.session())
                                + " | Phiên bản: " + ver.name() + " (" + formatStatus(ver.status()) + ")",
                        styles.metaText());

                Row header = sheet.createRow(4);
                header.setHeightInPoints(26f);
                ExcelStyleKit.setText(header, 0, "Buổi", styles.tableHeader());
                ExcelStyleKit.setText(header, 1, "Tiết", styles.tableHeader());
                ExcelStyleKit.setText(header, 2, "Khung giờ", styles.tableHeader());
                for (int i = 0; i < DAYS.size(); i++) {
                    ExcelStyleKit.setText(header, 3 + i, "Thứ " + (DAYS.get(i) + 1), styles.tableHeader());
                }

                Map<String, EntryRow> slotMap = entriesByClassSlot.getOrDefault(cls.id(), Map.of());
                int rIdx = 5;
                for (PeriodSlot p : periods) {
                    Row row = sheet.createRow(rIdx++);
                    row.setHeightInPoints(42f);
                    ExcelStyleKit.setText(row, 0, formatSession(p.session()), styles.centerText());
                    ExcelStyleKit.setInt(row, 1, p.periodNo(), styles.integerCell());
                    ExcelStyleKit.setText(row, 2, p.startTime() + " - " + p.endTime(), styles.centerText());
                    for (int i = 0; i < DAYS.size(); i++) {
                        EntryRow cellEntry = slotMap.get(DAYS.get(i) + ":" + p.session() + ":" + p.periodNo());
                        ExcelStyleKit.setText(row, 3 + i, formatClassCell(cellEntry), styles.wrapGrid());
                    }
                }

                sheet.setColumnWidth(0, 10 * 256);
                sheet.setColumnWidth(1, 7 * 256);
                sheet.setColumnWidth(2, 15 * 256);
                for (int i = 0; i < DAYS.size(); i++) {
                    sheet.setColumnWidth(3 + i, 22 * 256);
                }
            }

            String prefix = targetClasses.size() == 1
                    ? "tkb-lop-" + targetClasses.getFirst().name() + "-hk" + term.getTermNumber()
                    : "tkb-theo-lop-hk" + term.getTermNumber();
            return ExcelStyleKit.toXlsxResponse(wb, prefix);
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất TKB theo lớp.");
        }
    }

    private ResponseEntity<byte[]> renderByTeacher(
            VersionInfo ver, Term term, List<PeriodSlot> periods,
            List<EntryRow> entries, Long teacherFilter) {
        Map<Long, TeacherMeta> teachersMap = new LinkedHashMap<>();
        Map<Long, List<EntryRow>> entriesByTeacher = new LinkedHashMap<>();
        for (EntryRow e : entries) {
            if (e.teacherId() == null) continue;
            if (teacherFilter != null && !teacherFilter.equals(e.teacherId())) continue;
            teachersMap.putIfAbsent(e.teacherId(), new TeacherMeta(e.teacherId(), e.teacherCode(), e.teacherName()));
            entriesByTeacher.computeIfAbsent(e.teacherId(), k -> new ArrayList<>()).add(e);
        }

        if (teacherFilter != null && !teachersMap.containsKey(teacherFilter)) {
            jdbc.query("SELECT id, code, full_name FROM users WHERE id = ?", rs -> {
                teachersMap.put(rs.getLong(1), new TeacherMeta(rs.getLong(1), rs.getString(2), rs.getString(3)));
                entriesByTeacher.putIfAbsent(rs.getLong(1), List.of());
            }, teacherFilter);
        }

        List<TeacherMeta> sortedTeachers = teachersMap.values().stream()
                .sorted(Comparator.comparing(TeacherMeta::fullName, Comparator.nullsLast(String::compareTo)))
                .toList();

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);

            Sheet summary = wb.createSheet("Tong hop GV");
            ExcelStyleKit.setText(summary.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(summary.createRow(1), 0,
                    "BẢNG TỔNG HỢP LỊCH GIẢNG DẠY GIÁO VIÊN — HK" + term.getTermNumber()
                            + " (" + term.getAcademicYear().getName() + ")",
                    styles.titleHeader());
            ExcelStyleKit.setText(summary.createRow(2), 0,
                    "Phiên bản TKB: " + ver.name() + " (" + formatStatus(ver.status()) + ") | Số giáo viên: " + sortedTeachers.size(),
                    styles.metaText());

            Row sHead = summary.createRow(4);
            sHead.setHeightInPoints(26f);
            ExcelStyleKit.setText(sHead, 0, "STT", styles.tableHeader());
            ExcelStyleKit.setText(sHead, 1, "Mã cán bộ", styles.tableHeader());
            ExcelStyleKit.setText(sHead, 2, "Họ và tên giáo viên", styles.tableHeader());
            ExcelStyleKit.setText(sHead, 3, "Tổng tiết/tuần", styles.tableHeader());
            for (int i = 0; i < DAYS.size(); i++) {
                ExcelStyleKit.setText(sHead, 4 + i, "Thứ " + (DAYS.get(i) + 1), styles.tableHeader());
            }
            ExcelStyleKit.setText(sHead, 10, "Các lớp giảng dạy", styles.tableHeader());

            int sr = 5;
            int stt = 1;
            for (TeacherMeta t : sortedTeachers) {
                List<EntryRow> tEntries = entriesByTeacher.getOrDefault(t.id(), List.of());
                Row row = summary.createRow(sr++);
                ExcelStyleKit.setInt(row, 0, stt++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, t.code() == null ? "" : t.code(), styles.centerText());
                ExcelStyleKit.setText(row, 2, t.fullName(), styles.leftText());
                ExcelStyleKit.setInt(row, 3, tEntries.size(), styles.integerCell());
                for (int i = 0; i < DAYS.size(); i++) {
                    int day = DAYS.get(i);
                    int cnt = (int) tEntries.stream().filter(e -> e.dayOfWeek() == day).count();
                    ExcelStyleKit.setInt(row, 4 + i, cnt, styles.integerCell());
                }
                String classList = tEntries.stream().map(EntryRow::className).distinct().sorted().collect(Collectors.joining(", "));
                ExcelStyleKit.setText(row, 10, classList, styles.leftText());
            }

            summary.setColumnWidth(0, 6 * 256);
            summary.setColumnWidth(1, 14 * 256);
            summary.setColumnWidth(2, 28 * 256);
            summary.setColumnWidth(3, 15 * 256);
            for (int i = 0; i < DAYS.size(); i++) {
                summary.setColumnWidth(4 + i, 9 * 256);
            }
            summary.setColumnWidth(10, 34 * 256);

            // Tạo sheet lưới chi tiết cho từng giáo viên
            for (TeacherMeta t : sortedTeachers) {
                Sheet tSheet = wb.createSheet(ExcelStyleKit.safeSheetName(wb, "GV " + t.fullName()));
                tSheet.getPrintSetup().setLandscape(true);

                ExcelStyleKit.setText(tSheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
                ExcelStyleKit.setText(tSheet.createRow(1), 0,
                        "THỜI KHÓA BIỂU CÁ NHÂN GIÁO VIÊN: " + t.fullName() + " — HK" + term.getTermNumber(),
                        styles.titleHeader());
                List<EntryRow> tEntries = entriesByTeacher.getOrDefault(t.id(), List.of());
                ExcelStyleKit.setText(tSheet.createRow(2), 0,
                        "Mã cán bộ: " + (t.code() == null ? "—" : t.code()) + " | Tổng số tiết/tuần: " + tEntries.size()
                                + " | Phiên bản: " + ver.name(),
                        styles.metaText());

                Row h = tSheet.createRow(4);
                h.setHeightInPoints(26f);
                ExcelStyleKit.setText(h, 0, "Buổi", styles.tableHeader());
                ExcelStyleKit.setText(h, 1, "Tiết", styles.tableHeader());
                ExcelStyleKit.setText(h, 2, "Khung giờ", styles.tableHeader());
                for (int i = 0; i < DAYS.size(); i++) {
                    ExcelStyleKit.setText(h, 3 + i, "Thứ " + (DAYS.get(i) + 1), styles.tableHeader());
                }

                Map<String, EntryRow> slotMap = new HashMap<>();
                for (EntryRow e : tEntries) {
                    slotMap.put(e.dayOfWeek() + ":" + e.session() + ":" + e.periodNo(), e);
                }

                int rIdx = 5;
                for (PeriodSlot p : periods) {
                    Row row = tSheet.createRow(rIdx++);
                    row.setHeightInPoints(38f);
                    ExcelStyleKit.setText(row, 0, formatSession(p.session()), styles.centerText());
                    ExcelStyleKit.setInt(row, 1, p.periodNo(), styles.integerCell());
                    ExcelStyleKit.setText(row, 2, p.startTime() + " - " + p.endTime(), styles.centerText());
                    for (int i = 0; i < DAYS.size(); i++) {
                        EntryRow e = slotMap.get(DAYS.get(i) + ":" + p.session() + ":" + p.periodNo());
                        ExcelStyleKit.setText(row, 3 + i, formatTeacherCell(e), styles.wrapGrid());
                    }
                }

                tSheet.setColumnWidth(0, 10 * 256);
                tSheet.setColumnWidth(1, 7 * 256);
                tSheet.setColumnWidth(2, 15 * 256);
                for (int i = 0; i < DAYS.size(); i++) {
                    tSheet.setColumnWidth(3 + i, 21 * 256);
                }
            }

            return ExcelStyleKit.toXlsxResponse(wb, "tkb-theo-giao-vien-hk" + term.getTermNumber());
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất TKB theo giáo viên.");
        }
    }

    private ResponseEntity<byte[]> renderWholeSchool(
            VersionInfo ver, Term term, List<PeriodSlot> periods,
            List<ClassMeta> allClasses, List<EntryRow> entries) {
        Map<String, EntryRow> bySlotAndClass = new HashMap<>();
        for (EntryRow e : entries) {
            bySlotAndClass.put(e.dayOfWeek() + ":" + e.session() + ":" + e.periodNo() + ":" + e.classId(), e);
        }

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sheet = wb.createSheet("Toan truong");
            sheet.getPrintSetup().setLandscape(true);
            sheet.getPrintSetup().setPaperSize(PrintSetup.A3_PAPERSIZE);

            ExcelStyleKit.setText(sheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(sheet.createRow(1), 0,
                    "THỜI KHÓA BIỂU TỔNG HỢP TOÀN TRƯỜNG — HK" + term.getTermNumber()
                            + " (" + term.getAcademicYear().getName() + ")",
                    styles.titleHeader());
            ExcelStyleKit.setText(sheet.createRow(2), 0,
                    "Phiên bản: " + ver.name() + " (" + formatStatus(ver.status()) + ") | Tổng số lớp: " + allClasses.size(),
                    styles.metaText());

            Row header = sheet.createRow(4);
            header.setHeightInPoints(26f);
            ExcelStyleKit.setText(header, 0, "Thứ", styles.tableHeader());
            ExcelStyleKit.setText(header, 1, "Buổi", styles.tableHeader());
            ExcelStyleKit.setText(header, 2, "Tiết", styles.tableHeader());
            ExcelStyleKit.setText(header, 3, "Khung giờ", styles.tableHeader());
            for (int c = 0; c < allClasses.size(); c++) {
                ExcelStyleKit.setText(header, 4 + c, allClasses.get(c).name(), styles.tableHeader());
            }

            int rIdx = 5;
            for (int day : DAYS) {
                String dayLabel = "Thứ " + (day + 1);
                for (PeriodSlot p : periods) {
                    Row row = sheet.createRow(rIdx++);
                    row.setHeightInPoints(34f);
                    ExcelStyleKit.setText(row, 0, dayLabel, styles.centerText());
                    ExcelStyleKit.setText(row, 1, formatSession(p.session()), styles.centerText());
                    ExcelStyleKit.setInt(row, 2, p.periodNo(), styles.integerCell());
                    ExcelStyleKit.setText(row, 3, p.startTime() + "-" + p.endTime(), styles.centerText());
                    for (int c = 0; c < allClasses.size(); c++) {
                        EntryRow e = bySlotAndClass.get(day + ":" + p.session() + ":" + p.periodNo() + ":" + allClasses.get(c).id());
                        ExcelStyleKit.setText(row, 4 + c, formatSchoolMasterCell(e), styles.wrapGrid());
                    }
                }
            }

            sheet.createFreezePane(4, 5);
            sheet.setColumnWidth(0, 9 * 256);
            sheet.setColumnWidth(1, 9 * 256);
            sheet.setColumnWidth(2, 6 * 256);
            sheet.setColumnWidth(3, 13 * 256);
            for (int c = 0; c < allClasses.size(); c++) {
                sheet.setColumnWidth(4 + c, 18 * 256);
            }

            return ExcelStyleKit.toXlsxResponse(wb, "tkb-toan-truong-hk" + term.getTermNumber());
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất TKB toàn trường.");
        }
    }

    private List<PeriodSlot> loadPeriods() {
        return jdbc.query("""
                SELECT session, period_no, start_time, end_time
                FROM timetable_periods
                ORDER BY (session = 'MORNING') DESC, period_no ASC
                """, (rs, i) -> new PeriodSlot(
                rs.getString(1), rs.getInt(2),
                TIME_FMT.format(rs.getTime(3).toLocalTime()),
                TIME_FMT.format(rs.getTime(4).toLocalTime())));
    }

    private List<ClassMeta> loadClasses(Long academicYearId) {
        return jdbc.query("""
                SELECT c.id, c.name, c.grade_level, c.session, COALESCE(u.full_name, 'Chưa phân công')
                FROM classes c
                LEFT JOIN users u ON u.id = c.homeroom_teacher_id
                WHERE c.academic_year_id = ?
                ORDER BY c.grade_level, c.name
                """, (rs, i) -> new ClassMeta(
                rs.getLong(1), rs.getString(2), rs.getInt(3), rs.getString(4), rs.getString(5)), academicYearId);
    }

    private List<EntryRow> loadEntries(Long versionId) {
        return namedJdbc.query("""
                SELECT e.class_id, c.name AS class_name, e.subject_id, s.name AS subject_name,
                       e.teacher_id, u.code AS teacher_code, u.full_name AS teacher_name,
                       COALESCE(r.code, r.name) AS room_code, e.kind, e.day_of_week, e.session, e.period_no
                FROM timetable_entries e
                JOIN classes c ON c.id = e.class_id
                JOIN subjects s ON s.id = e.subject_id
                LEFT JOIN users u ON u.id = e.teacher_id
                LEFT JOIN rooms r ON r.id = e.room_id
                WHERE e.version_id = :versionId
                ORDER BY c.grade_level, c.name, e.day_of_week, (e.session = 'MORNING') DESC, e.period_no
                """, new MapSqlParameterSource("versionId", versionId),
                (rs, i) -> new EntryRow(
                        rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getObject(5, Long.class), rs.getString(6), rs.getString(7),
                        rs.getString(8), rs.getString(9), rs.getInt(10), rs.getString(11), rs.getInt(12)));
    }

    private static String formatClassCell(EntryRow e) {
        if (e == null) return "";
        if ("SALUTE".equals(e.kind()) || "FLAG_SALUTE".equals(e.kind())) return "Chào cờ";
        if ("HOMEROOM".equals(e.kind())) {
            return "Sinh hoạt lớp" + (e.teacherName() != null ? "\nGV: " + e.teacherName() : "");
        }
        StringBuilder sb = new StringBuilder(e.subjectName());
        if (e.teacherName() != null && !e.teacherName().isBlank()) {
            sb.append("\nGV: ").append(e.teacherName());
        }
        if (e.roomCode() != null && !e.roomCode().isBlank()) {
            sb.append("\nP: ").append(e.roomCode());
        }
        return sb.toString();
    }

    private static String formatTeacherCell(EntryRow e) {
        if (e == null) return "";
        if ("SALUTE".equals(e.kind()) || "FLAG_SALUTE".equals(e.kind())) return e.className() + " - Chào cờ";
        String label = "HOMEROOM".equals(e.kind()) ? "Sinh hoạt lớp" : e.subjectName();
        return e.className() + " - " + label
                + (e.roomCode() != null && !e.roomCode().isBlank() ? "\nP: " + e.roomCode() : "");
    }

    private static String formatSchoolMasterCell(EntryRow e) {
        if (e == null) return "";
        if ("SALUTE".equals(e.kind()) || "FLAG_SALUTE".equals(e.kind())) return "Chào cờ";
        String label = "HOMEROOM".equals(e.kind()) ? "SHL" : e.subjectName();
        StringBuilder sb = new StringBuilder(label);
        if (e.teacherName() != null && !e.teacherName().isBlank()) {
            sb.append("\n").append(e.teacherName());
        }
        if (e.roomCode() != null && !e.roomCode().isBlank()) {
            sb.append(" (").append(e.roomCode()).append(")");
        }
        return sb.toString();
    }

    private static String formatClassSession(String s) {
        if ("BOTH".equalsIgnoreCase(s)) return "Nguyên ngày (T2–T5 cả ngày, T6 sáng)";
        return formatSession(s);
    }

    private static String formatSession(String s) {
        return "AFTERNOON".equals(s) ? "Chiều" : "Sáng";
    }

    private static String formatStatus(String st) {
        if (st == null) return "";
        return switch (st) {
            case "PUBLISHED" -> "Đã công bố";
            case "APPROVED" -> "Đã phê duyệt";
            case "SUBMITTED" -> "Chờ duyệt";
            case "DRAFT" -> "Bản nháp";
            case "ARCHIVED" -> "Lưu trữ";
            default -> st;
        };
    }

    private static AppException forbidden(String msg) {
        return new AppException(HttpStatus.FORBIDDEN, "TIMETABLE_FORBIDDEN", msg);
    }
}
