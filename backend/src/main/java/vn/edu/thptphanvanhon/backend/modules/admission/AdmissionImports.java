package vn.edu.thptphanvanhon.backend.modules.admission;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.*;
import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionStore.*;
import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionWorkbook.clean;

@Service
class AdmissionImports {
    private final AdmissionStore store;
    private final AdmissionService admission;
    private final AdmissionApiSource api;
    private final TransactionTemplate transactions;

    AdmissionImports(AdmissionStore store, AdmissionService admission, AdmissionApiSource api,
                     PlatformTransactionManager manager) {
        this.store = store;
        this.admission = admission;
        this.api = api;
        this.transactions = new TransactionTemplate(manager);
    }

    private record Checked(ImportRow preview, Applicant applicant, boolean duplicate) {}

    ResponseEntity<byte[]> template(long id, boolean sample) {
        var campaign = store.campaign(id, false);
        if (sample && (!campaign.demo() || campaign.intakeYear() != 2027)) {
            throw invalid("SAMPLE_UNAVAILABLE", "Tệp có dữ liệu mẫu chỉ dùng cho đợt mô phỏng 2027.");
        }
        return AdmissionWorkbook.template(sample ? AdmissionApiSource.sample() : List.of());
    }

    @Transactional(readOnly = true)
    ImportPreview preview(long id, MultipartFile file) {
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        var campaign = store.campaign(id, false);
        var rows = check(campaign, new AdmissionWorkbook(bytes).read(campaign.intakeYear()));
        List<String> errors = new ArrayList<>();
        if (rows.isEmpty()) errors.add("Tệp không có hồ sơ.");
        if (!List.of("OPEN","PLACEMENT").contains(campaign.status())) errors.add("Đợt đã duyệt hoặc hoàn tất.");
        var output = rows.stream().map(Checked::preview).toList();
        long validRows = output.stream().filter(ImportRow::valid).count();
        boolean valid = errors.isEmpty() && validRows == rows.size();
        return new ImportPreview(token(id, bytes), valid, valid, rows.size(), validRows, rows.size() - validRows,
                errors, output);
    }

    ImportResult confirm(long id, MultipartFile file, String previewToken) {
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        ExcelStyleKit.verifyPreviewToken(token(id, bytes), previewToken);
        var c = store.campaign(id, false);
        return importSource(c, "FILE", new AdmissionWorkbook(bytes));
    }

    ImportResult sync(long id) {
        var c = store.campaign(id, false);
        if (api.isMock() && !c.demo()) {
            throw conflict("DEMO_SOURCE_ONLY", "Máy chủ Sở giả lập chỉ dùng cho đợt mô phỏng.");
        }
        return importSource(c, "API", api);
    }

    private ImportResult importSource(CampaignRow c, String type, AdmissionSource source) {
        try {
            AdmissionService.editable(c);
            List<AdmissionSource.Row> raw = source.read(c.intakeYear());
            return transactions.execute(tx -> {
                var current = store.campaign(c.id(), true);
                AdmissionService.editable(current);
                var checked = check(current, raw);
                if (checked.isEmpty() || checked.stream().anyMatch(row -> !row.preview().valid())) {
                    throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, "IMPORT_VALIDATION_FAILED",
                            "Danh sách trống hoặc có dòng không hợp lệ. Kiểm tra kết quả xem trước.");
                }
                int inserted = 0;
                for (var row : checked) {
                    if (row.duplicate()) continue;
                    insert(c.id(), row.applicant());
                    inserted++;
                }
                if (inserted > 0) admission.invalidate(current);
                int duplicates = checked.size() - inserted;
                store.log(c.id(), type, "SUCCESS", inserted, duplicates, null);
                return new ImportResult(inserted, duplicates);
            });
        } catch (AppException ex) {
            transactions.executeWithoutResult(tx -> {
                if (Boolean.TRUE.equals(store.sql().queryForObject("""
                        SELECT EXISTS(SELECT FROM admission_campaigns WHERE id=? FOR UPDATE)
                        """, Boolean.class, c.id()))) {
                    store.log(c.id(), type, "FAILED", 0, 0, ex.getErrorCode());
                }
            });
            throw ex;
        }
    }

    private List<Checked> check(CampaignRow c, List<AdmissionSource.Row> rows) {
        var byCode = new HashMap<String, ApplicationRow>();
        var byExam = new HashMap<String, ApplicationRow>();
        for (var r : store.applications(c.id())) {
            byCode.put(r.application().applicationCode(), r);
            byExam.put(r.application().examNumber(), r);
        }
        var codes = new HashSet<String>();
        var numbers = new HashSet<String>();
        var normalized = new ArrayList<Checked>();
        for (var row : rows) {
            var errors = new ArrayList<>(row.errors());
            Applicant a = normalize(c, row.applicant(), errors);
            boolean duplicate = false;
            if (a != null) {
                if (a.applicationCode() != null && !codes.add(a.applicationCode())) errors.add("Trùng mã hồ sơ trong tệp.");
                if (a.examNumber() != null && !numbers.add(a.examNumber())) errors.add("Trùng số báo danh trong tệp.");
                var codeMatch = byCode.get(a.applicationCode());
                var examMatch = byExam.get(a.examNumber());
                if (codeMatch != null || examMatch != null) {
                    duplicate = codeMatch == examMatch && matches(a, codeMatch);
                    if (!duplicate) errors.add("Mã hồ sơ hoặc SBD đã có với dữ liệu khác.");
                }
            }
            normalized.add(new Checked(new ImportRow(row.number(), a == null ? null : a.applicationCode(),
                    a == null ? null : a.examNumber(), a == null ? null : a.fullName(), errors.isEmpty(), errors),
                    a, duplicate));
        }
        return normalized;
    }

    private static Applicant normalize(CampaignRow c, Applicant a, List<String> errors) {
        if (a == null) {
            errors.add("Thiếu hồ sơ.");
            return null;
        }
        String code = upper(a.applicationCode());
        String exam = upper(a.examNumber());
        if (!AdmissionService.validCode(code, 40)) errors.add("Mã hồ sơ không hợp lệ.");
        if (!AdmissionService.validCode(exam, 32)) errors.add("SBD không hợp lệ.");
        String fullName = field(a.fullName(), 128, true, "Họ tên", errors);
        String school = field(a.middleSchool(), 200, true, "Trường THCS", errors);
        String ethnicity = field(a.ethnicity(), 32, false, "Dân tộc", errors);
        String gender = switch (Objects.toString(upper(a.gender()), "")) {
            case "MALE", "NAM" -> "MALE";
            case "FEMALE", "NỮ", "NU" -> "FEMALE";
            case "OTHER", "KHÁC", "KHAC" -> "OTHER";
            default -> {
                errors.add("Giới tính không hợp lệ.");
                yield null;
            }
        };
        if (a.birthDate() == null || c.intakeYear() - a.birthDate().getYear() < 14
                || c.intakeYear() - a.birthDate().getYear() > 18) {
            errors.add("Ngày sinh không phù hợp độ tuổi lớp 10.");
        }
        String phone = field(a.guardianPhone(), 20, false, "SĐT PH", errors);
        if (phone != null && !phone.matches("\\+?[0-9][0-9 .-]{7,18}")) errors.add("SĐT PH không hợp lệ.");
        String email = field(a.guardianEmail(), 128, false, "Email PH", errors);
        if (email != null) {
            email = email.toLowerCase(Locale.ROOT);
            if (!email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) errors.add("Email PH không hợp lệ.");
            else if (c.demo() && !email.endsWith(".test") && !email.endsWith(".invalid")) {
                errors.add("Đợt mô phỏng chỉ nhận email mô phỏng.");
            }
        }
        String identity = field(a.identityNumber(), 20, false, "Mã định danh", errors);
        if (identity != null && !identity.matches("[0-9]{12}")) errors.add("Mã định danh cần 12 chữ số.");
        if (a.winningPreference() == null || a.winningPreference() < 1 || a.winningPreference() > 3) {
            errors.add("Nguyện vọng cần từ 1 đến 3.");
        }
        validateScore(a.mathScore(), 10, "Toán", errors);
        validateScore(a.literatureScore(), 10, "Văn", errors);
        validateScore(a.languageScore(), 10, "Ngoại ngữ", errors);
        validateScore(a.totalScore(), 40, "Tổng điểm", errors);
        return new Applicant(code, exam, fullName, a.birthDate(), gender, ethnicity == null ? "Kinh" : ethnicity,
                school, a.mathScore(), a.literatureScore(), a.languageScore(), a.totalScore(),
                a.winningPreference(), phone, email, identity);
    }

    private static String field(String value, int limit, boolean required, String label, List<String> errors) {
        value = clean(value);
        if (value == null ? required : value.length() > limit || value.chars().anyMatch(Character::isISOControl)) {
            errors.add(label + ": thiếu hoặc không hợp lệ.");
        }
        return value;
    }

    private static void validateScore(BigDecimal score, int max, String label, List<String> errors) {
        if (score == null || score.signum() < 0 || score.compareTo(BigDecimal.valueOf(max)) > 0
                || score.stripTrailingZeros().scale() > 2) errors.add(label + ": điểm không hợp lệ.");
    }

    private static boolean matches(Applicant a, ApplicationRow row) {
        var b = row.application();
        return Objects.equals(a.fullName(), b.fullName()) && Objects.equals(a.birthDate(), b.birthDate())
                && Objects.equals(a.gender(), b.gender()) && Objects.equals(a.ethnicity(), b.ethnicity())
                && Objects.equals(a.middleSchool(), b.middleSchool()) && sameScore(a.mathScore(), b.mathScore())
                && sameScore(a.literatureScore(), b.literatureScore()) && sameScore(a.languageScore(), b.languageScore())
                && sameScore(a.totalScore(), b.totalScore()) && Objects.equals(a.winningPreference(), b.winningPreference())
                && Objects.equals(a.guardianPhone(), b.guardianPhone()) && Objects.equals(a.guardianEmail(), b.guardianEmail())
                && Objects.equals(a.identityNumber(), row.identityNumber());
    }

    private static boolean sameScore(BigDecimal a, BigDecimal b) { return a != null && a.compareTo(b) == 0; }

    private void insert(long id, Applicant a) {
        store.sql().update("""
                INSERT INTO admission_applications(campaign_id,application_code,exam_number,full_name,birth_date,gender,
                    ethnicity,middle_school,math_score,literature_score,language_score,total_score,winning_preference,
                    guardian_phone,guardian_email,identity_number,lookup_hash)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, id, a.applicationCode(), a.examNumber(), a.fullName(), a.birthDate(), a.gender(), a.ethnicity(),
                a.middleSchool(), a.mathScore(), a.literatureScore(), a.languageScore(), a.totalScore(), a.winningPreference(),
                a.guardianPhone(), a.guardianEmail(), a.identityNumber(), PublicRateLimiter.digest(AdmissionService.newCode()));
    }

    private static String token(long id, byte[] bytes) {
        return ExcelStyleKit.sha256Hex("admission:" + id, bytes);
    }
}
