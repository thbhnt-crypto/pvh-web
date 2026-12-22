package vn.edu.thptphanvanhon.backend.modules.account;

import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.account.AccountDtos.*;
import vn.edu.thptphanvanhon.backend.modules.account.AccountOnboardingService.IssuedActivation;
import vn.edu.thptphanvanhon.backend.modules.account.AccountOnboardingService.ParentLinkOutcome;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit.Styles;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StudentFamilyExcelService {

    public static final String SHEET_NAME = "Danh sach HS - Gia dinh";
    private static final int HEADER_ROW_INDEX = 4; // Row 5 in Excel (1-based)
    private static final int DATA_START_ROW_INDEX = 5; // Row 6 in Excel (1-based)
    private static final int MAX_ROWS = 500;
    private static final Pattern CODE_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{1,32}$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter VN_DATETIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")
            .withZone(ExcelStyleKit.VN_ZONE);

    private static final String[] HEADERS = {
            "Mã học sinh (trống = tự sinh)",
            "Họ (*)",
            "Tên đệm",
            "Tên (*)",
            "Ngày sinh (*)",
            "Giới tính (*)",
            "Dân tộc",
            "Địa chỉ",
            "Họ tên cha",
            "SĐT cha",
            "Email cha",
            "Họ tên mẹ",
            "SĐT mẹ",
            "Email mẹ",
            "Người giám hộ khác - Họ tên",
            "Người giám hộ khác - SĐT",
            "Người giám hộ khác - Email"
    };

    private final JdbcTemplate jdbc;
    private final AcademicAccess access;
    private final PasswordEncoder passwordEncoder;
    private final AccountOnboardingService onboarding;
    private final AccountManagementService management;
    private final AuditService auditService;

    @Value("${app.public-base-url:http://127.0.0.1:5173}")
    private String publicBaseUrl;

    // =========================================================================
    // 1. Export Template (17 columns)
    // =========================================================================

    public ResponseEntity<byte[]> exportTemplate(Long classId, UserPrincipal p) {
        access.manage(p);
        String classLabel = classId == null ? "Mau chung" : findClassName(classId);
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sheet = wb.createSheet(SHEET_NAME);
            writeTitleBlock(sheet, styles, "BIỂU MẪU NHẬP DANH SÁCH HỌC SINH + THÔNG TIN GIA ĐÌNH (" + classLabel + ")",
                    "Điền dữ liệu từ dòng 6 trở xuống. Bỏ trống 'Mã học sinh' để hệ thống tự sinh. Hai anh/chị em cùng SĐT cha hoặc mẹ sẽ tự động dùng chung 1 tài khoản phụ huynh.");
            writeHeaderRow(sheet, styles);

            // Provide 1 guidance sheet with examples
            Sheet guide = wb.createSheet("Huong dan & Vi du");
            ExcelStyleKit.setText(guide.createRow(0), 0, "HƯỚNG DẪN ĐIỀN MẪU HỌC SINH & GIA ĐÌNH (M13)", styles.titleHeader());
            ExcelStyleKit.setText(guide.createRow(1), 0,
                    "Ngày sinh chấp nhận dd/MM/yyyy hoặc yyyy-MM-dd. SĐT gồm 10 chữ số bắt đầu bằng 0 (vd: 0900123456). Giới tính: Nam hoặc Nữ.",
                    styles.noteItalic());
            Row gh = guide.createRow(3);
            gh.setHeightInPoints(26f);
            for (int c = 0; c < HEADERS.length; c++) {
                ExcelStyleKit.setText(gh, c, HEADERS[c], styles.tableHeader());
            }
            String[][] samples = {
                    {"", "Nguyễn", "Minh", "Khôi", "15/05/2011", "Nam", "Kinh", "Xã Bà Điểm, TP.HCM",
                            "Nguyễn Văn Bình", "0900880001", "binh.ph@thptphanvanhon.edu.vn",
                            "Lê Thị Mai", "0900880002", "mai.ph@thptphanvanhon.edu.vn", "", "", ""},
                    {"", "Nguyễn", "Ngọc", "Hân", "22/08/2011", "Nữ", "Kinh", "Xã Bà Điểm, TP.HCM",
                            "Nguyễn Văn Bình", "0900880001", "binh.ph@thptphanvanhon.edu.vn",
                            "Lê Thị Mai", "0900880002", "mai.ph@thptphanvanhon.edu.vn", "", "", ""}
            };
            for (int i = 0; i < samples.length; i++) {
                Row r = guide.createRow(4 + i);
                for (int c = 0; c < HEADERS.length; c++) {
                    ExcelStyleKit.setText(r, c, samples[i][c], styles.leftText());
                }
            }
            applyColumnWidths(guide);
            return ExcelStyleKit.toXlsxResponse(wb, "mau-nhap-hoc-sinh-gia-dinh");
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể tạo tệp mẫu Excel.");
        }
    }

    // =========================================================================
    // 2. Export Class Students + Family (same 17-column template for round-trip)
    // =========================================================================

    public ResponseEntity<byte[]> exportClassStudentsFamily(Long academicYearId, Long classId, UserPrincipal p) {
        access.manage(p);
        if (classId == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "CLASS_REQUIRED", "Vui lòng chọn lớp cần xuất danh sách.");
        }
        Map<String, Object> cls = findClassContext(classId, academicYearId);
        Long effYearId = ((Number) cls.get("academic_year_id")).longValue();
        String className = String.valueOf(cls.get("class_name"));

        List<Map<String, Object>> students = jdbc.queryForList("""
                SELECT s.id, s.student_code, s.last_name, s.middle_name, s.first_name, u.full_name,
                       s.date_of_birth, s.gender, s.ethnicity, COALESCE(s.current_address, s.address) AS address
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                JOIN users u ON u.id = s.id
                WHERE e.class_id = ? AND e.academic_year_id = ? AND e.status = 'STUDYING'
                ORDER BY s.first_name NULLS LAST, s.last_name NULLS LAST, s.student_code ASC
                """, classId, effYearId);

        Map<Long, Map<String, Map<String, Object>>> familyByStudent = new HashMap<>();
        if (!students.isEmpty()) {
            List<Long> ids = students.stream().map(r -> ((Number) r.get("id")).longValue()).toList();
            String placeholders = String.join(",", Collections.nCopies(ids.size(), "?"));
            jdbc.query("""
                    SELECT student_id, relation, full_name, phone, email
                    FROM student_family_members
                    WHERE student_id IN (""" + placeholders + ") ORDER BY is_primary_contact DESC, id ASC",
                    rs -> {
                        Long sid = rs.getLong("student_id");
                        String rel = rs.getString("relation");
                        familyByStudent.computeIfAbsent(sid, k -> new HashMap<>())
                                .putIfAbsent(rel, Map.of(
                                        "full_name", Objects.toString(rs.getString("full_name"), ""),
                                        "phone", Objects.toString(rs.getString("phone"), ""),
                                        "email", Objects.toString(rs.getString("email"), "")
                                ));
                    }, ids.toArray());
        }

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sheet = wb.createSheet(SHEET_NAME);
            writeTitleBlock(sheet, styles, "DANH SÁCH HỌC SINH + THÔNG TIN GIA ĐÌNH — LỚP " + className,
                    "Tệp dùng đúng biểu mẫu 17 cột (nhập lại được ngay không tạo trùng học sinh hay tài khoản phụ huynh).");
            writeHeaderRow(sheet, styles);

            int rowIdx = DATA_START_ROW_INDEX;
            for (Map<String, Object> st : students) {
                Long sid = ((Number) st.get("id")).longValue();
                String[] parts = resolveNameParts(st);
                Map<String, Map<String, Object>> fam = familyByStudent.getOrDefault(sid, Map.of());
                Map<String, Object> father = fam.getOrDefault("FATHER", Map.of());
                Map<String, Object> mother = fam.getOrDefault("MOTHER", Map.of());
                Map<String, Object> other = fam.getOrDefault("GUARDIAN", fam.getOrDefault("OTHER", Map.of()));

                LocalDate dob = st.get("date_of_birth") instanceof Date d ? d.toLocalDate() : null;
                String genderText = "NU".equals(AccountManagementService.normalizeGenderDisplay(str(st.get("gender")))) ? "Nữ" : "Nam";

                Row r = sheet.createRow(rowIdx++);
                ExcelStyleKit.setText(r, 0, str(st.get("student_code")), styles.centerText());
                ExcelStyleKit.setText(r, 1, parts[0], styles.leftText());
                ExcelStyleKit.setText(r, 2, parts[1], styles.leftText());
                ExcelStyleKit.setText(r, 3, parts[2], styles.leftText());
                ExcelStyleKit.setText(r, 4, dob == null ? "" : dob.format(VN_DATE), styles.centerText());
                ExcelStyleKit.setText(r, 5, genderText, styles.centerText());
                ExcelStyleKit.setText(r, 6, Objects.toString(st.get("ethnicity"), "Kinh"), styles.centerText());
                ExcelStyleKit.setText(r, 7, Objects.toString(st.get("address"), ""), styles.leftText());
                ExcelStyleKit.setText(r, 8, Objects.toString(father.get("full_name"), ""), styles.leftText());
                ExcelStyleKit.setText(r, 9, Objects.toString(father.get("phone"), ""), styles.centerText());
                ExcelStyleKit.setText(r, 10, Objects.toString(father.get("email"), ""), styles.leftText());
                ExcelStyleKit.setText(r, 11, Objects.toString(mother.get("full_name"), ""), styles.leftText());
                ExcelStyleKit.setText(r, 12, Objects.toString(mother.get("phone"), ""), styles.centerText());
                ExcelStyleKit.setText(r, 13, Objects.toString(mother.get("email"), ""), styles.leftText());
                ExcelStyleKit.setText(r, 14, Objects.toString(other.get("full_name"), ""), styles.leftText());
                ExcelStyleKit.setText(r, 15, Objects.toString(other.get("phone"), ""), styles.centerText());
                ExcelStyleKit.setText(r, 16, Objects.toString(other.get("email"), ""), styles.leftText());
            }
            return ExcelStyleKit.toXlsxResponse(wb, "hoc-sinh-gia-dinh-" + className);
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất tệp Excel lớp.");
        }
    }

    // =========================================================================
    // 3. Preview & Confirm Bulk Import (M7 previewToken pattern)
    // =========================================================================

    public StudentFamilyImportPreviewDto previewImport(MultipartFile file, Long academicYearId, Long classId, UserPrincipal p) {
        access.manage(p);
        Map<String, Object> cls = findClassContext(classId, academicYearId);
        Long effYearId = ((Number) cls.get("academic_year_id")).longValue();
        String className = String.valueOf(cls.get("class_name"));
        int startYear = ((Number) cls.get("start_year")).intValue();

        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        String previewToken = buildPreviewToken(bytes, effYearId, classId, p.getId());
        ParsedWorkbook parsed = parseAndValidate(bytes, effYearId, classId, className, startYear, previewToken);
        return parsed.preview();
    }

    @Transactional
    public StudentFamilyImportResultDto confirmImport(
            MultipartFile file, Long academicYearId, Long classId, String previewToken, UserPrincipal p) {
        access.manage(p);
        Map<String, Object> cls = findClassContext(classId, academicYearId);
        Long effYearId = ((Number) cls.get("academic_year_id")).longValue();
        String className = String.valueOf(cls.get("class_name"));
        int startYear = ((Number) cls.get("start_year")).intValue();

        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        String expectedToken = buildPreviewToken(bytes, effYearId, classId, p.getId());
        ExcelStyleKit.verifyPreviewToken(expectedToken, previewToken);

        ParsedWorkbook parsed = parseAndValidate(bytes, effYearId, classId, className, startYear, expectedToken);
        if (!parsed.preview().canImport()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "IMPORT_VALIDATION_FAILED",
                    "Tệp Excel vẫn còn " + parsed.preview().errorRowCount() + " dòng lỗi hoặc lỗi định dạng. Vui lòng sửa trước khi xác nhận nhập.");
        }

        int createdStudents = 0;
        int updatedStudents = 0;
        int createdParents = 0;
        int reusedParents = 0;
        int createdLinks = 0;
        int tokensIssued = 0;
        Set<String> seenCreatedParentPhones = new HashSet<>();

        for (ParsedRow row : parsed.rows()) {
            Long studentId = row.existingStudentId();
            if (studentId == null) {
                String code = row.resolvedStudentCode();
                if (code == null || code.isBlank()) {
                    code = management.generateNextStudentCode(startYear);
                }
                String email = onboarding.chooseUniqueEmail(null, code.toLowerCase(Locale.ROOT) + "@students.invalid");
                String pwHash = passwordEncoder.encode(UUID.randomUUID().toString() + "!Aa1");
                studentId = jdbc.queryForObject("""
                        INSERT INTO users(username, email, password_hash, full_name, status, must_change_password)
                        VALUES (?, ?, ?, ?, 'PENDING_VERIFICATION', TRUE)
                        RETURNING id
                        """, Long.class, code, email, pwHash, row.fullName());
                jdbc.update("""
                        INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id)
                        VALUES (?, 'student', 'SELF', 'self')
                        ON CONFLICT (user_id, role_id, scope_type, scope_id) DO NOTHING
                        """, studentId);
                jdbc.update("""
                        INSERT INTO students(id, student_code, date_of_birth, gender, ethnicity,
                                             address, current_address, permanent_address,
                                             enrollment_year, last_name, middle_name, first_name, status)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'STUDYING')
                        """, studentId, code, Date.valueOf(row.dateOfBirth()), row.gender(), row.ethnicity(),
                        row.address(), row.address(), row.address(),
                        startYear, row.lastName(), row.middleName(), row.firstName());
                jdbc.update("""
                        INSERT INTO enrollments(student_id, class_id, academic_year_id, status, enroll_date)
                        VALUES (?, ?, ?, 'STUDYING', CURRENT_DATE)
                        ON CONFLICT (student_id, academic_year_id) DO UPDATE
                        SET class_id = EXCLUDED.class_id, status = 'STUDYING', updated_at = NOW()
                        """, studentId, classId, effYearId);
                jdbc.update("""
                        INSERT INTO student_status_history(student_id, from_status, to_status, from_class_id, to_class_id, effective_date, reason, actor_id)
                        VALUES (?, NULL, 'STUDYING', NULL, ?, CURRENT_DATE, 'Nhập hàng loạt Excel học sinh & gia đình (M13)', ?)
                        """, studentId, classId, p.getId());

                onboarding.issueActivationToken(studentId, "HANDOVER", p.getId(), false);
                tokensIssued++;
                createdStudents++;
            } else {
                jdbc.update("UPDATE users SET full_name = ?, updated_at = NOW() WHERE id = ?", row.fullName(), studentId);
                jdbc.update("""
                        UPDATE students
                        SET date_of_birth = ?, gender = ?, ethnicity = ?,
                            address = ?, current_address = ?, permanent_address = ?,
                            last_name = ?, middle_name = ?, first_name = ?, updated_at = NOW()
                        WHERE id = ?
                        """, Date.valueOf(row.dateOfBirth()), row.gender(), row.ethnicity(),
                        row.address(), row.address(), row.address(),
                        row.lastName(), row.middleName(), row.firstName(), studentId);
                jdbc.update("""
                        INSERT INTO enrollments(student_id, class_id, academic_year_id, status, enroll_date)
                        VALUES (?, ?, ?, 'STUDYING', CURRENT_DATE)
                        ON CONFLICT (student_id, academic_year_id) DO UPDATE
                        SET class_id = EXCLUDED.class_id, status = 'STUDYING', updated_at = NOW()
                        """, studentId, classId, effYearId);
                updatedStudents++;
            }

            // Upsert family members & parent accounts (siblings automatically reuse the same parent account!)
            for (FamilyContact fc : row.contacts()) {
                onboarding.upsertFamilyMember(studentId, fc.relation(), fc.fullName(), fc.phone(), fc.email(), fc.primary());
                if (fc.phone() != null) {
                    ParentLinkOutcome outcome = onboarding.ensureParentAccountAndLink(
                            studentId, fc.relation(), fc.fullName(), fc.phone(), fc.email(), p.getId(), true);
                    if (outcome.parentCreated()) {
                        createdParents++;
                        tokensIssued++;
                        seenCreatedParentPhones.add(fc.phone());
                    } else if (outcome.parentUserId() != null) {
                        reusedParents++;
                    }
                    if (outcome.linkCreated()) {
                        createdLinks++;
                    }
                }
            }
        }

        auditService.record(String.valueOf(p.getId()), "USER", "STUDENTS_FAMILY_EXCEL_IMPORTED", "CLASS",
                String.valueOf(classId), null, null,
                "{\"createdStudents\":" + createdStudents + ",\"updatedStudents\":" + updatedStudents
                        + ",\"createdParents\":" + createdParents + ",\"createdLinks\":" + createdLinks + "}",
                "SUCCESS");

        return new StudentFamilyImportResultDto(
                createdStudents, updatedStudents, createdParents, reusedParents, createdLinks, tokensIssued);
    }

    // =========================================================================
    // 4. GVCN Handover Sheet Export (Login Name + Activation Code/Link, NEVER plain-text password)
    // =========================================================================

    @Transactional
    public ResponseEntity<byte[]> exportClassHandover(Long classId, Long academicYearId, UserPrincipal p) {
        if (!access.schoolReader(p) && !access.homeroom(p, classId)) {
            AcademicAccess.denied();
        }
        Map<String, Object> cls = findClassContext(classId, academicYearId);
        Long effYearId = ((Number) cls.get("academic_year_id")).longValue();
        String className = String.valueOf(cls.get("class_name"));
        String base = publicBaseUrl.replaceAll("/+$", "");

        List<Map<String, Object>> students = jdbc.queryForList("""
                SELECT s.id AS user_id, s.student_code, u.username AS login_name, u.full_name,
                       u.status AS account_status, u.must_change_password,
                       t.short_code, t.expires_at
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                JOIN users u ON u.id = s.id
                LEFT JOIN LATERAL (
                    SELECT short_code, expires_at
                    FROM account_activation_tokens
                    WHERE user_id = u.id AND used_at IS NULL AND expires_at > NOW()
                    ORDER BY id DESC LIMIT 1
                ) t ON TRUE
                WHERE e.class_id = ? AND e.academic_year_id = ? AND e.status = 'STUDYING'
                ORDER BY s.first_name NULLS LAST, s.last_name NULLS LAST, s.student_code ASC
                """, classId, effYearId);

        List<Map<String, Object>> guardians = jdbc.queryForList("""
                SELECT DISTINCT ON (gu.id)
                       gu.id AS user_id, gu.username AS login_name, gu.full_name, g.relationship,
                       gu.status AS account_status, gu.must_change_password,
                       t.short_code, t.expires_at,
                       (SELECT string_agg(st2.student_code || ' - ' || su2.full_name, '; ' ORDER BY st2.student_code)
                        FROM guardian_student_links gl2
                        JOIN students st2 ON st2.id = gl2.student_id
                        JOIN users su2 ON su2.id = st2.id
                        WHERE gl2.guardian_id = g.id AND gl2.status = 'VERIFIED') AS children_list
                FROM enrollments e
                JOIN guardian_student_links gl ON gl.student_id = e.student_id AND gl.status = 'VERIFIED'
                JOIN guardians g ON g.id = gl.guardian_id
                JOIN users gu ON gu.id = g.user_id
                LEFT JOIN LATERAL (
                    SELECT short_code, expires_at
                    FROM account_activation_tokens
                    WHERE user_id = gu.id AND used_at IS NULL AND expires_at > NOW()
                    ORDER BY id DESC LIMIT 1
                ) t ON TRUE
                WHERE e.class_id = ? AND e.academic_year_id = ? AND e.status = 'STUDYING'
                ORDER BY gu.id, gu.full_name ASC
                """, classId, effYearId);

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);

            // Sheet 1: Student accounts
            Sheet sSheet = wb.createSheet("Tai khoan Hoc sinh");
            ExcelStyleKit.setText(sSheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — BÀN GIAO TÀI KHOẢN HỌC SINH LỚP " + className, styles.schoolHeader());
            ExcelStyleKit.setText(sSheet.createRow(1), 0,
                    "Lưu ý bảo mật: Bảng bàn giao CHỈ chứa tên đăng nhập (Mã HS) và mã/liên kết kích hoạt một lần — KHÔNG chứa mật khẩu dạng văn bản thường.",
                    styles.noteItalic());
            String[] sHeaders = {"STT", "Tên đăng nhập (Mã HS)", "Họ và tên học sinh", "Lớp", "Trạng thái tài khoản", "Mã kích hoạt một lần", "Liên kết kích hoạt", "Hạn kích hoạt"};
            Row sh = sSheet.createRow(3);
            sh.setHeightInPoints(24f);
            for (int c = 0; c < sHeaders.length; c++) ExcelStyleKit.setText(sh, c, sHeaders[c], styles.tableHeader());

            int rIdx = 4;
            int stt = 1;
            for (Map<String, Object> row : students) {
                Row r = sSheet.createRow(rIdx++);
                String acctStatus = str(row.get("account_status"));
                boolean mustChange = Boolean.TRUE.equals(row.get("must_change_password"));
                String statusLabel = activationStatusLabel(acctStatus, mustChange);
                String code = str(row.get("short_code"));
                String link = (code == null || code.isBlank()) ? "" : base + "/kich-hoat-tai-khoan?code=" + URLEncoder.encode(code, StandardCharsets.UTF_8);
                String exp = row.get("expires_at") instanceof Timestamp ts ? VN_DATETIME.format(ts.toInstant()) : "";

                ExcelStyleKit.setInt(r, 0, stt++, styles.integerCell());
                ExcelStyleKit.setText(r, 1, str(row.get("login_name")), styles.centerText());
                ExcelStyleKit.setText(r, 2, str(row.get("full_name")), styles.leftText());
                ExcelStyleKit.setText(r, 3, className, styles.centerText());
                ExcelStyleKit.setText(r, 4, statusLabel, styles.centerText());
                ExcelStyleKit.setText(r, 5, code == null ? "Đã kích hoạt" : code, styles.centerText());
                ExcelStyleKit.setText(r, 6, link, styles.leftText());
                ExcelStyleKit.setText(r, 7, exp, styles.centerText());
            }
            int[] sWidths = {6, 22, 28, 10, 22, 20, 48, 18};
            for (int c = 0; c < sWidths.length; c++) sSheet.setColumnWidth(c, sWidths[c] * 256);

            // Sheet 2: Parent accounts
            Sheet gSheet = wb.createSheet("Tai khoan Phu huynh");
            ExcelStyleKit.setText(gSheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — BÀN GIAO TÀI KHOẢN PHỤ HUYNH LỚP " + className, styles.schoolHeader());
            ExcelStyleKit.setText(gSheet.createRow(1), 0,
                    "Tên đăng nhập phụ huynh là Số điện thoại trong hồ sơ gia đình. Anh/chị em cùng SĐT dùng chung 1 tài khoản. KHÔNG xuất mật khẩu văn bản thường.",
                    styles.noteItalic());
            String[] gHeaders = {"STT", "Tên đăng nhập (SĐT)", "Họ tên phụ huynh", "Quan hệ", "Con đã liên kết", "Trạng thái tài khoản", "Mã kích hoạt một lần", "Liên kết kích hoạt", "Hạn kích hoạt"};
            Row gh = gSheet.createRow(3);
            gh.setHeightInPoints(24f);
            for (int c = 0; c < gHeaders.length; c++) ExcelStyleKit.setText(gh, c, gHeaders[c], styles.tableHeader());

            rIdx = 4;
            stt = 1;
            for (Map<String, Object> row : guardians) {
                Row r = gSheet.createRow(rIdx++);
                String acctStatus = str(row.get("account_status"));
                boolean mustChange = Boolean.TRUE.equals(row.get("must_change_password"));
                String statusLabel = activationStatusLabel(acctStatus, mustChange);
                String code = str(row.get("short_code"));
                String link = (code == null || code.isBlank()) ? "" : base + "/kich-hoat-tai-khoan?code=" + URLEncoder.encode(code, StandardCharsets.UTF_8);
                String exp = row.get("expires_at") instanceof Timestamp ts ? VN_DATETIME.format(ts.toInstant()) : "";

                ExcelStyleKit.setInt(r, 0, stt++, styles.integerCell());
                ExcelStyleKit.setText(r, 1, str(row.get("login_name")), styles.centerText());
                ExcelStyleKit.setText(r, 2, str(row.get("full_name")), styles.leftText());
                ExcelStyleKit.setText(r, 3, relationLabel(str(row.get("relationship"))), styles.centerText());
                ExcelStyleKit.setText(r, 4, Objects.toString(row.get("children_list"), ""), styles.leftText());
                ExcelStyleKit.setText(r, 5, statusLabel, styles.centerText());
                ExcelStyleKit.setText(r, 6, code == null ? "Đã kích hoạt" : code, styles.centerText());
                ExcelStyleKit.setText(r, 7, link, styles.leftText());
                ExcelStyleKit.setText(r, 8, exp, styles.centerText());
            }
            int[] gWidths = {6, 18, 26, 12, 36, 22, 20, 48, 18};
            for (int c = 0; c < gWidths.length; c++) gSheet.setColumnWidth(c, gWidths[c] * 256);

            auditService.record(String.valueOf(p.getId()), "USER", "CLASS_HANDOVER_EXPORTED", "CLASS",
                    String.valueOf(classId), null, null, "{\"className\":\"" + className + "\"}", "SUCCESS");

            return ExcelStyleKit.toXlsxResponse(wb, "ban-giao-tai-khoan-" + className);
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất bảng bàn giao tài khoản.");
        }
    }

    // =========================================================================
    // Internal Parsing & Validation
    // =========================================================================

    private record FamilyContact(String relation, String fullName, String phone, String email, boolean primary) {}

    private record ParsedRow(
            int rowNumber,
            String resolvedStudentCode,
            boolean autoGenerated,
            Long existingStudentId,
            String lastName,
            String middleName,
            String firstName,
            String fullName,
            LocalDate dateOfBirth,
            String gender,
            String ethnicity,
            String address,
            List<FamilyContact> contacts) {}

    private record ParsedWorkbook(StudentFamilyImportPreviewDto preview, List<ParsedRow> rows) {}

    private ParsedWorkbook parseAndValidate(
            byte[] bytes, Long yearId, Long classId, String className, int startYear, String previewToken) {
        List<String> fileErrors = new ArrayList<>();
        List<StudentFamilyImportRowDto> rowDtos = new ArrayList<>();
        List<ParsedRow> parsedRows = new ArrayList<>();

        try (XSSFWorkbook wb = ExcelStyleKit.openXlsx(bytes)) {
            Sheet sheet = wb.getSheet(SHEET_NAME);
            if (sheet == null) {
                sheet = wb.getNumberOfSheets() > 0 ? wb.getSheetAt(0) : null;
            }
            if (sheet == null) {
                fileErrors.add("Không tìm thấy trang tính dữ liệu học sinh trong tệp Excel.");
                return emptyErrorPreview(previewToken, yearId, classId, className, fileErrors);
            }
            FormulaEvaluator eval = wb.getCreationHelper().createFormulaEvaluator();

            // Locate header row flexibly (supports row index 4 template OR row index 0 flat table)
            int headerRowIdx = detectHeaderRow(sheet, eval);
            if (headerRowIdx < 0) {
                fileErrors.add("Không nhận diện được dòng tiêu đề biểu mẫu (cần cột 'Họ', 'Tên', 'Ngày sinh', 'Giới tính').");
                return emptyErrorPreview(previewToken, yearId, classId, className, fileErrors);
            }

            // First pass: collect raw rows & count phone occurrences across rows (to detect siblings & conflicting names)
            List<RawRow> rawRows = new ArrayList<>();
            int lastRowNum = sheet.getLastRowNum();
            for (int r = headerRowIdx + 1; r <= lastRowNum; r++) {
                Row row = sheet.getRow(r);
                if (ExcelStyleKit.isRowBlank(row, 16, eval)) continue;
                if (rawRows.size() >= MAX_ROWS) {
                    fileErrors.add("Mỗi lần nhập tối đa " + MAX_ROWS + " học sinh.");
                    break;
                }
                rawRows.add(new RawRow(
                        r + 1,
                        cell(row, 0, eval), cell(row, 1, eval), cell(row, 2, eval), cell(row, 3, eval),
                        cell(row, 4, eval), cell(row, 5, eval), cell(row, 6, eval), cell(row, 7, eval),
                        cell(row, 8, eval), cell(row, 9, eval), cell(row, 10, eval),
                        cell(row, 11, eval), cell(row, 12, eval), cell(row, 13, eval),
                        cell(row, 14, eval), cell(row, 15, eval), cell(row, 16, eval)
                ));
            }
            if (rawRows.isEmpty()) {
                fileErrors.add("Tệp Excel chưa có dòng dữ liệu học sinh nào.");
                return emptyErrorPreview(previewToken, yearId, classId, className, fileErrors);
            }

            // Detect phone usage across the file
            Map<String, List<Integer>> phoneRows = new HashMap<>();
            Map<String, Set<String>> phoneNames = new HashMap<>();
            for (RawRow rr : rawRows) {
                for (String[] pair : new String[][]{{rr.fatherPhone, rr.fatherName}, {rr.motherPhone, rr.motherName}, {rr.otherPhone, rr.otherName}}) {
                    String norm = PhoneNormalizer.normalize(pair[0]);
                    if (PhoneNormalizer.isValid(norm)) {
                        phoneRows.computeIfAbsent(norm, k -> new ArrayList<>()).add(rr.excelRow);
                        if (!pair[1].isBlank()) {
                            phoneNames.computeIfAbsent(norm, k -> new HashSet<>()).add(normalizeNameKey(pair[1]));
                        }
                    }
                }
            }

            // Preload existing student codes and parent phones in DB
            Set<String> existingParentPhones = new HashSet<>(jdbc.queryForList(
                    "SELECT u.username FROM guardians g JOIN users u ON u.id = g.user_id", String.class));
            jdbc.queryForList("SELECT u.phone FROM guardians g JOIN users u ON u.id = g.user_id WHERE u.phone IS NOT NULL", String.class)
                    .forEach(ph -> {
                        String n = PhoneNormalizer.normalize(ph);
                        if (n != null) existingParentPhones.add(n);
                    });

            Set<String> seenCodesInFile = new HashSet<>();
            Set<String> newParentPhonesInFile = new HashSet<>();
            Set<String> reusedParentPhonesInFile = new HashSet<>();
            Set<String> siblingPhones = new HashSet<>();

            int validCount = 0;
            int newStudents = 0;
            int updatedStudents = 0;
            int autoCodeSeqOffset = 0;

            for (RawRow rr : rawRows) {
                List<String> errors = new ArrayList<>();
                String codeRaw = rr.studentCode.trim().toUpperCase(Locale.ROOT);
                boolean autoGen = codeRaw.isEmpty();
                if (!autoGen && !CODE_PATTERN.matcher(codeRaw).matches()) {
                    errors.add("Mã học sinh '" + codeRaw + "' chỉ được chứa chữ, số, dấu '-' hoặc '_' (tối đa 32 ký tự).");
                }
                if (!autoGen && !seenCodesInFile.add(codeRaw)) {
                    errors.add("Trùng mã học sinh '" + codeRaw + "' ngay trong tệp Excel.");
                }
                if (rr.lastName.isBlank()) errors.add("Thiếu Họ học sinh.");
                if (rr.firstName.isBlank()) errors.add("Thiếu Tên học sinh.");

                LocalDate dob = parseDateFlexible(rr.dob);
                if (dob == null) {
                    errors.add("Ngày sinh '" + rr.dob + "' không hợp lệ (dùng dd/MM/yyyy hoặc yyyy-MM-dd).");
                } else if (dob.isAfter(LocalDate.now().minusYears(12)) || dob.isBefore(LocalDate.now().minusYears(25))) {
                    errors.add("Ngày sinh '" + rr.dob + "' nằm ngoài độ tuổi THPT (12–25 tuổi).");
                }

                String gender = parseGenderStrict(rr.gender);
                if (gender == null) {
                    errors.add("Giới tính '" + rr.gender + "' không hợp lệ (nhập Nam hoặc Nữ).");
                }

                // Validate parent contacts
                List<FamilyContact> contacts = new ArrayList<>();
                Set<String> rowPhones = new HashSet<>();
                String fPhone = validateParentContact("cha", "FATHER", rr.fatherName, rr.fatherPhone, rr.fatherEmail, false, errors, contacts, rowPhones);
                String mPhone = validateParentContact("mẹ", "MOTHER", rr.motherName, rr.motherPhone, rr.motherEmail, true, errors, contacts, rowPhones);
                String oPhone = validateParentContact("người giám hộ khác", "GUARDIAN", rr.otherName, rr.otherPhone, rr.otherEmail, false, errors, contacts, rowPhones);

                if (fPhone == null && mPhone == null && oPhone == null) {
                    errors.add("Cần nhập ít nhất 1 số điện thoại hợp lệ của cha, mẹ hoặc người giám hộ.");
                }

                List<String> sharedPhones = new ArrayList<>();
                for (String ph : rowPhones) {
                    Set<String> names = phoneNames.getOrDefault(ph, Set.of());
                    if (names.size() > 1) {
                        errors.add("SĐT " + ph + " bị dùng cho nhiều họ tên phụ huynh khác nhau trong tệp (" + names.size() + " tên).");
                    } else if (phoneRows.getOrDefault(ph, List.of()).size() > 1) {
                        sharedPhones.add(ph);
                        siblingPhones.add(ph);
                    }
                }

                // Match existing student for idempotent re-import
                String fullName = AccountManagementService.joinFullName(rr.lastName, rr.middleName, rr.firstName);
                Long existingStudentId = null;
                String resolvedCode = codeRaw;
                if (!autoGen) {
                    existingStudentId = findStudentIdByCode(codeRaw);
                } else if (dob != null && !fullName.isBlank()) {
                    Map<String, Object> matched = findExistingStudentByNameDobClass(fullName, dob, classId, yearId);
                    if (matched != null) {
                        existingStudentId = ((Number) matched.get("id")).longValue();
                        resolvedCode = String.valueOf(matched.get("student_code"));
                        autoGen = false;
                    } else {
                        autoCodeSeqOffset++;
                        resolvedCode = "(Tự sinh #" + autoCodeSeqOffset + ")";
                    }
                }

                boolean rowValid = errors.isEmpty();
                if (rowValid) {
                    validCount++;
                    if (existingStudentId == null) newStudents++;
                    else updatedStudents++;

                    for (String ph : rowPhones) {
                        if (existingParentPhones.contains(ph) || newParentPhonesInFile.contains(ph)) {
                            reusedParentPhonesInFile.add(ph);
                        } else {
                            newParentPhonesInFile.add(ph);
                        }
                    }
                    parsedRows.add(new ParsedRow(
                            rr.excelRow,
                            autoGen ? null : resolvedCode,
                            autoGen,
                            existingStudentId,
                            rr.lastName.trim(),
                            rr.middleName.isBlank() ? null : rr.middleName.trim(),
                            rr.firstName.trim(),
                            fullName,
                            dob,
                            gender,
                            rr.ethnicity.isBlank() ? "Kinh" : rr.ethnicity.trim(),
                            rr.address.isBlank() ? null : rr.address.trim(),
                            contacts
                    ));
                }

                rowDtos.add(new StudentFamilyImportRowDto(
                        rr.excelRow,
                        resolvedCode,
                        autoGen,
                        fullName,
                        dob,
                        gender,
                        existingStudentId == null ? "CREATE" : "UPDATE",
                        fPhone,
                        mPhone,
                        oPhone,
                        sharedPhones,
                        rowValid,
                        errors
                ));
            }

            int errorCount = rawRows.size() - validCount;
            boolean allValid = fileErrors.isEmpty() && errorCount == 0;
            StudentFamilyImportPreviewDto dto = new StudentFamilyImportPreviewDto(
                    previewToken,
                    yearId,
                    classId,
                    className,
                    allValid,
                    allValid && !parsedRows.isEmpty(),
                    rawRows.size(),
                    validCount,
                    errorCount,
                    newStudents,
                    updatedStudents,
                    newParentPhonesInFile.size(),
                    reusedParentPhonesInFile.size(),
                    siblingPhones.size(),
                    fileErrors,
                    rowDtos
            );
            return new ParsedWorkbook(dto, parsedRows);
        } catch (IOException ex) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE", "Không thể đọc nội dung tệp Excel.");
        }
    }

    private record RawRow(
            int excelRow,
            String studentCode, String lastName, String middleName, String firstName,
            String dob, String gender, String ethnicity, String address,
            String fatherName, String fatherPhone, String fatherEmail,
            String motherName, String motherPhone, String motherEmail,
            String otherName, String otherPhone, String otherEmail) {}

    private String validateParentContact(
            String label, String relation, String name, String rawPhone, String rawEmail, boolean primary,
            List<String> errors, List<FamilyContact> contacts, Set<String> rowPhones) {
        boolean any = !name.isBlank() || !rawPhone.isBlank() || !rawEmail.isBlank();
        if (!any) return null;

        String normPhone = null;
        if (!rawPhone.isBlank()) {
            normPhone = PhoneNormalizer.normalize(rawPhone);
            if (!PhoneNormalizer.isValid(normPhone)) {
                errors.add("SĐT " + label + " '" + rawPhone + "' không hợp lệ (cần 10 chữ số bắt đầu bằng 0).");
                normPhone = null;
            } else if (!rowPhones.add(normPhone)) {
                errors.add("SĐT " + label + " (" + normPhone + ") bị trùng với SĐT phụ huynh khác trên cùng một học sinh.");
            }
        }
        String cleanEmail = null;
        if (!rawEmail.isBlank()) {
            cleanEmail = rawEmail.trim().toLowerCase(Locale.ROOT);
            if (!EMAIL_PATTERN.matcher(cleanEmail).matches()) {
                errors.add("Email " + label + " '" + rawEmail + "' không đúng định dạng.");
                cleanEmail = null;
            }
        }
        contacts.add(new FamilyContact(relation, name.trim(), normPhone, cleanEmail, primary));
        return normPhone;
    }

    private int detectHeaderRow(Sheet sheet, FormulaEvaluator eval) {
        for (int r = 0; r <= Math.min(10, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String c1 = cell(row, 1, eval).toLowerCase(Locale.ROOT);
            String c3 = cell(row, 3, eval).toLowerCase(Locale.ROOT);
            String c4 = cell(row, 4, eval).toLowerCase(Locale.ROOT);
            if (c1.contains("họ") && c3.contains("tên") && c4.contains("ngày sinh")) {
                return r;
            }
        }
        return -1;
    }

    private ParsedWorkbook emptyErrorPreview(String token, Long yearId, Long classId, String className, List<String> fileErrors) {
        return new ParsedWorkbook(
                new StudentFamilyImportPreviewDto(token, yearId, classId, className, false, false, 0, 0, 0, 0, 0, 0, 0, 0, fileErrors, List.of()),
                List.of()
        );
    }

    private Long findStudentIdByCode(String code) {
        List<Long> ids = jdbc.queryForList("SELECT id FROM students WHERE LOWER(student_code) = LOWER(?) LIMIT 1", Long.class, code);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private Map<String, Object> findExistingStudentByNameDobClass(String fullName, LocalDate dob, Long classId, Long yearId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT s.id, s.student_code
                FROM students s
                JOIN users u ON u.id = s.id
                JOIN enrollments e ON e.student_id = s.id
                WHERE LOWER(TRIM(u.full_name)) = LOWER(TRIM(?))
                  AND s.date_of_birth = ?
                  AND e.class_id = ? AND e.academic_year_id = ?
                LIMIT 1
                """, fullName, Date.valueOf(dob), classId, yearId);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private Map<String, Object> findClassContext(Long classId, Long academicYearId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT c.id, c.name AS class_name, c.academic_year_id,
                       extract(year FROM ay.start_date)::int AS start_year
                FROM classes c
                JOIN academic_years ay ON ay.id = c.academic_year_id
                WHERE c.id = ?
                """, classId);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học.");
        }
        Map<String, Object> cls = rows.getFirst();
        if (academicYearId != null && !academicYearId.equals(((Number) cls.get("academic_year_id")).longValue())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "CLASS_YEAR_MISMATCH", "Lớp không thuộc năm học được chọn.");
        }
        return cls;
    }

    private String findClassName(Long classId) {
        List<String> names = jdbc.queryForList("SELECT name FROM classes WHERE id = ?", String.class, classId);
        return names.isEmpty() ? ("Lớp #" + classId) : names.getFirst();
    }

    private String buildPreviewToken(byte[] bytes, Long yearId, Long classId, Long actorId) {
        return ExcelStyleKit.sha256Hex("M13_STUDENTS_FAMILY|" + yearId + "|" + classId + "|" + actorId + "|", bytes);
    }

    private void writeTitleBlock(Sheet sheet, Styles styles, String title, String note) {
        ExcelStyleKit.setText(sheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — QUẢN LÝ HỌC VỤ", styles.schoolHeader());
        ExcelStyleKit.setText(sheet.createRow(1), 0, title, styles.titleHeader());
        ExcelStyleKit.setText(sheet.createRow(2), 0, note, styles.noteItalic());
    }

    private void writeHeaderRow(Sheet sheet, Styles styles) {
        Row hRow = sheet.createRow(HEADER_ROW_INDEX);
        hRow.setHeightInPoints(28f);
        for (int c = 0; c < HEADERS.length; c++) {
            ExcelStyleKit.setText(hRow, c, HEADERS[c], styles.tableHeader());
        }
        applyColumnWidths(sheet);
    }

    private static void applyColumnWidths(Sheet sheet) {
        int[] widths = {22, 14, 16, 14, 15, 12, 12, 28, 22, 15, 24, 22, 15, 24, 22, 15, 24};
        for (int c = 0; c < widths.length; c++) {
            sheet.setColumnWidth(c, widths[c] * 256);
        }
    }

    private static String[] resolveNameParts(Map<String, Object> st) {
        String last = str(st.get("last_name"));
        String middle = str(st.get("middle_name"));
        String first = str(st.get("first_name"));
        if (last != null && !last.isBlank() && first != null && !first.isBlank()) {
            return new String[]{last, middle == null ? "" : middle, first};
        }
        String full = Objects.toString(st.get("full_name"), "").trim();
        String[] parts = full.split("\\s+");
        if (parts.length == 1) return new String[]{parts[0], "", parts[0]};
        if (parts.length == 2) return new String[]{parts[0], "", parts[1]};
        return new String[]{parts[0], String.join(" ", Arrays.copyOfRange(parts, 1, parts.length - 1)), parts[parts.length - 1]};
    }

    private static LocalDate parseDateFlexible(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String s = raw.trim();
        for (DateTimeFormatter fmt : List.of(
                DateTimeFormatter.ofPattern("uuuu-MM-dd").withResolverStyle(java.time.format.ResolverStyle.STRICT),
                DateTimeFormatter.ofPattern("dd/MM/uuuu").withResolverStyle(java.time.format.ResolverStyle.STRICT),
                DateTimeFormatter.ofPattern("d/M/uuuu").withResolverStyle(java.time.format.ResolverStyle.STRICT),
                DateTimeFormatter.ofPattern("dd-MM-uuuu").withResolverStyle(java.time.format.ResolverStyle.STRICT))) {
            try {
                return LocalDate.parse(s, fmt);
            } catch (DateTimeParseException ignored) {}
        }
        return null;
    }

    private static String parseGenderStrict(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if (Set.of("NAM", "MALE", "M").contains(up)) return "NAM";
        if (Set.of("NU", "NỮ", "FEMALE", "F").contains(up)) return "NU";
        return null;
    }

    private static String normalizeNameKey(String name) {
        return name.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private static String activationStatusLabel(String status, boolean mustChange) {
        if ("LOCKED".equalsIgnoreCase(status) || "DISABLED".equalsIgnoreCase(status)) return "Đã khóa";
        if ("PENDING_VERIFICATION".equalsIgnoreCase(status) || mustChange) return "Chưa kích hoạt";
        return "Đã kích hoạt";
    }

    private static String relationLabel(String rel) {
        if (rel == null) return "Khác";
        return switch (rel.toUpperCase(Locale.ROOT)) {
            case "FATHER" -> "Cha";
            case "MOTHER" -> "Mẹ";
            case "GUARDIAN", "SPONSOR" -> "Người giám hộ";
            default -> "Khác";
        };
    }

    private static String cell(Row row, int col, FormulaEvaluator eval) {
        return ExcelStyleKit.readCellString(row.getCell(col), eval);
    }

    private static String str(Object o) {
        return o == null ? null : String.valueOf(o);
    }
}
