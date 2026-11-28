package vn.edu.thptphanvanhon.backend.modules.admission;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MailQueue;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.*;
import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionStore.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class AdmissionPublication {
    private final AdmissionStore store;
    private final AdmissionService admission;
    private final AdmissionPlacement placement;
    private final PasswordEncoder passwords;
    private final MailQueue mail;
    private final AcademicAccess access;
    private final vn.edu.thptphanvanhon.backend.modules.account.AccountOnboardingService accountOnboarding;

    @Value("${app.public-base-url:http://localhost:5173}")
    private String publicBase;

    @Transactional
    Completion complete(long id, long version) {
        var c = store.campaign(id, true);
        if (version != c.version()) throw conflict("STALE_VERSION", "Bản xếp lớp đã thay đổi. Tải lại dữ liệu.");
        var rows = store.applications(id).stream().filter(a -> "DA_NHAP_HOC".equals(a.application().status())).toList();
        if ("COMPLETED".equals(c.status())) {
            if ("M10-2026".equals(c.seedKey())) return new Completion(0, 0, 0);
            return new Completion(rows.size(), rows.size(), (int) rows.stream().filter(ApplicationRow::invited).count());
        }
        if (!"APPROVED".equals(c.status())) {
            throw conflict("PLACEMENT_NOT_APPROVED", "Ban Giám hiệu cần duyệt bản xếp lớp trước khi hoàn tất.");
        }
        var plan = placement.get(id);
        if (plan.classes().isEmpty() || !plan.blockers().isEmpty() || !plan.unassigned().isEmpty()) {
            throw conflict("INVALID_PLACEMENT", "Bản xếp lớp còn điều kiện chưa đạt.");
        }
        // Same transaction lock as rollover, which creates and closes academic years.
        store.sql().query("SELECT pg_advisory_xact_lock(96125010)", rs -> null);
        long year = resolveYear(c);
        var classIds = new HashMap<String, Long>();
        var combinationIds = new HashMap<String, Long>();
        for (var cls : plan.classes()) {
            long combo = combinationIds.computeIfAbsent(cls.combinationCode(), code -> combination(year, code));
            long classId = publishClass(year, cls, combo, c.demo(), c.id());
            classIds.put(cls.className(), classId);
        }
        var identities = new java.util.HashSet<String>();
        for (var row : rows) {
            if (row.identityNumber() != null && (!identities.add(row.identityNumber())
                    || Boolean.TRUE.equals(store.sql().queryForObject("""
                    SELECT EXISTS(SELECT FROM students WHERE identity_number=?)
                    """, Boolean.class, row.identityNumber())))) {
                throw conflict("STUDENT_IDENTITY_EXISTS", "Có mã định danh học sinh đã được sử dụng. Cần rà soát hồ sơ.");
            }
        }
        admission.trackDemoDeliveries(c);
        int invited = 0;
        for (var row : rows) {
            var a = row.application();
            long classId = classIds.get(a.className());
            long combo = combinationIds.get(a.assignedCombination());
            long student = createStudent(c, row, year, classId, combo);
            boolean sent = AdmissionService.deliverable(a.guardianEmail());
            if (sent) {
                invite(a, student, code(c, a));
                invited++;
            }
            store.sql().update("""
                    UPDATE admission_applications SET student_id=?,guardian_invited=? WHERE id=?
                    """, student, sent, a.id());
        }
        for (var cls : plan.classes()) {
            if (cls.teacherId() != null) {
                String email = store.sql().queryForObject("SELECT email FROM users WHERE id=?", String.class, cls.teacherId());
                if (c.demo() && (email == null || !email.toLowerCase(Locale.ROOT).endsWith(".test"))) continue;
                mail.enqueue(email, "Danh sách lớp " + cls.className() + " đã công bố",
                        "Danh sách lớp mới đã có trong mục Tuyển sinh của cổng trường.", Duration.ofDays(7));
            }
        }
        store.sql().update("""
                UPDATE admission_campaigns SET academic_year_id=?,status='COMPLETED',completed_at=now() WHERE id=?
                """, year, id);
        return new Completion(rows.size(), rows.size(), invited);
    }

    private long resolveYear(CampaignRow c) {
        var years = store.sql().query("""
                SELECT y.id,y.name,y.is_current FROM academic_years y
                WHERE ((CAST(? AS bigint) IS NOT NULL AND y.id=?) OR
                      (CAST(? AS bigint) IS NULL AND extract(year FROM y.start_date)=?))
                  AND NOT EXISTS(SELECT FROM year_rollover_closed_years k WHERE k.academic_year_id=y.id)
                ORDER BY y.id FOR UPDATE
                """, (rs, n) -> new Year(rs.getLong("id"), rs.getString("name"), rs.getBoolean("is_current")),
                c.yearId(), c.yearId(), c.yearId(), c.intakeYear());
        var compatible = years.stream().filter(y -> y.demo() == c.demo() && (!c.demo() || !y.current())).toList();
        if (compatible.size() != 1) {
            throw conflict("ACADEMIC_YEAR_REQUIRED", "Cần đúng một năm học đang mở phù hợp với đợt. Đợt demo dùng năm riêng.");
        }
        return compatible.getFirst().id();
    }

    private record Year(long id, String name, boolean current) {
        boolean demo() { return name.startsWith("DEMO"); }
    }

    private long combination(long year, String code) {
        return store.sql().query("""
                SELECT id FROM subject_combinations WHERE academic_year_id=? AND code=?
                """, (rs, n) -> rs.getLong(1), year, code).stream().findFirst().orElseThrow(() ->
                conflict("COMBINATION_NOT_FOUND", "Tổ hợp " + code + " chưa được cấu hình trong năm học."));
    }

    private long publishClass(long year, PlacementClass cls, long combo, boolean demo, long campaignId) {
        if (cls.teacherId() != null && !placement.validTeacher(cls.teacherId())) {
            throw conflict("INVALID_HOMEROOM", "Giáo viên chủ nhiệm không còn hoạt động hoặc thiếu vai trò giáo viên.");
        }
        var ids = store.sql().query("""
                INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,student_count,combination_id)
                VALUES (?,?,10,?,?,?) ON CONFLICT(academic_year_id,name) DO NOTHING RETURNING id
                """, (rs, n) -> rs.getLong(1), year, cls.className(), cls.teacherId(), cls.size(), combo);
        long classId;
        if (ids.isEmpty()) {
            List<Long> reusable = store.sql().query("""
                    SELECT c.id FROM classes c WHERE c.academic_year_id=? AND c.name=? AND c.grade_level=10
                      AND c.combination_id=? AND NOT EXISTS(SELECT FROM enrollments e WHERE e.class_id=c.id)
                    FOR UPDATE
                    """, (rs, n) -> rs.getLong(1), year, cls.className(), combo);
            if (demo || reusable.isEmpty()) {
                throw conflict("CLASS_ALREADY_EXISTS", "Lớp " + cls.className() + " đang có học sinh hoặc khác tổ hợp.");
            }
            classId = reusable.getFirst();
            store.sql().update("UPDATE classes SET homeroom_teacher_id=?,student_count=?,updated_at=now() WHERE id=?",
                    cls.teacherId(), cls.size(), classId);
        } else {
            classId = ids.getFirst();
        }
        if (cls.teacherId() != null) {
            store.sql().update("""
                    INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,'gv_chunhiem','CLASS',?)
                    ON CONFLICT DO NOTHING
                    """, cls.teacherId(), Long.toString(classId));
            store.sql().update("UPDATE users SET security_version=security_version+1 WHERE id=?", cls.teacherId());
        }
        store.sql().update("""
                UPDATE admission_placement_classes SET published_class_id=? WHERE campaign_id=? AND class_name=?
                """, classId, campaignId, cls.className());
        return classId;
    }

    private long createStudent(CampaignRow c, ApplicationRow row, long year, long classId, long combo) {
        var a = row.application();
        String code = code(c, a);
        String username = code.toLowerCase(Locale.ROOT);
        var ids = store.sql().query("""
                INSERT INTO users(username,code,email,full_name,password_hash,must_change_password)
                VALUES (?,?,?,?,?,true) ON CONFLICT DO NOTHING RETURNING id
                """, (rs, n) -> rs.getLong(1), username, code, username + "@admission.invalid",
                a.fullName(), passwords.encode(AdmissionService.newCode()));
        if (ids.isEmpty()) throw conflict("STUDENT_CODE_EXISTS", "Mã học sinh đã tồn tại. Cần rà soát lại đợt tuyển sinh.");
        long id = ids.getFirst();
        String[] names = a.fullName().split("\\s+");
        String surname = names.length > 1 ? fit(names[0], 64) : null;
        String middle = names.length > 2 ? fit(String.join(" ", java.util.Arrays.copyOfRange(names, 1, names.length - 1)), 64) : null;
        String first = fit(names[names.length - 1], 64);
        store.sql().update("""
                INSERT INTO students(id,student_code,date_of_birth,gender,ethnicity,enrollment_year,identity_number,
                  last_name,middle_name,first_name,previous_school,admission_year_score,admission_method)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'THI_TUYEN')
                """, id, code, a.birthDate(), a.gender(), a.ethnicity(), c.intakeYear(), row.identityNumber(),
                surname, middle, first, a.middleSchool(), a.totalScore());
        store.sql().update("""
                INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,'student','GLOBAL','*')
                """, id);
        store.sql().update("""
                INSERT INTO enrollments(student_id,class_id,academic_year_id,enroll_date) VALUES (?,?,?,?)
                """, id, classId, year, AdmissionService.today());
        store.sql().update("""
                INSERT INTO student_subject_choices(student_id,academic_year_id,combination_id) VALUES (?,?,?)
                """, id, year, combo);
        if (a.guardianEmail() != null || a.guardianPhone() != null) {
            String normPhone = vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.normalize(a.guardianPhone());
            store.sql().update("""
                    INSERT INTO student_family_members(student_id,relation,full_name,phone,email,is_primary_contact)
                    VALUES (?,'GUARDIAN','Người liên hệ tuyển sinh',?,?,true)
                    """, id, normPhone != null ? normPhone : a.guardianPhone(), a.guardianEmail());
            if (vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.isValid(normPhone)) {
                accountOnboarding.ensureParentAccountAndLink(
                        id, "GUARDIAN", "Người liên hệ tuyển sinh", normPhone, a.guardianEmail(), null, !c.demo());
            }
        }
        return id;
    }

    private void invite(Application a, long id, String code) {
        String token = AdmissionService.newCode() + AdmissionService.newCode();
        store.sql().update("""
                INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES (?,?,now()+interval '7 days')
                """, id, PublicRateLimiter.digest(token));
        String base = publicBase.replaceFirst("/+$", "");
        String normPhone = vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.normalize(a.guardianPhone());
        String parentHint = vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.isValid(normPhone)
                ? "\nTài khoản phụ huynh (đã tạo sẵn và tự liên kết theo SĐT hồ sơ): " + normPhone
                : "\nPhụ huynh chưa có SĐT hợp lệ có thể đăng ký tại " + base + "/dang-ky-phu-huynh bằng SĐT, mã học sinh " + code + " và ngày sinh của con.";
        mail.enqueue(a.guardianEmail(), "Tiếp nhận học sinh lớp 10 — lớp " + a.className(),
                "Mã học sinh: " + code + "\nLớp: " + a.className()
                        + "\nTài khoản học sinh (Mã HS): " + code
                        + "\nĐặt mật khẩu lần đầu trong 7 ngày: " + base + "/dat-lai-mat-khau?token=" + token
                        + parentHint, Duration.ofDays(7));
    }

    List<PublishedClass> published(long id) {
        var c = store.campaign(id, false);
        if (!"COMPLETED".equals(c.status())) throw conflict("NOT_PUBLISHED", "Đợt tuyển sinh chưa công bố lớp.");
        return store.classes(id).stream().map(cls -> roster(id, cls)).toList();
    }

    List<PublishedClass> ownClasses(UserPrincipal actor) {
        if (!access.role(actor, "gv_chunhiem")) throw forbidden("Chỉ giáo viên chủ nhiệm được xem lớp đã công bố.");
        var ids = store.sql().queryForList("""
                SELECT DISTINCT p.campaign_id FROM admission_placement_classes p JOIN classes c ON c.id=p.published_class_id
                JOIN admission_campaigns a ON a.id=p.campaign_id WHERE c.homeroom_teacher_id=? AND a.status='COMPLETED'
                """, Long.class, actor.getId());
        return ids.stream().flatMap(id -> store.classes(id).stream().filter(c -> c.publishedId() != null
                && access.homeroom(actor, c.publishedId())).map(c -> roster(id, c))).toList();
    }

    private PublishedClass roster(long campaign, ClassRow cls) {
        var students = store.sql().query("""
                SELECT s.id,s.student_code,u.full_name FROM admission_applications a
                JOIN students s ON s.id=a.student_id JOIN users u ON u.id=s.id
                WHERE a.campaign_id=? AND a.class_name=? ORDER BY s.first_name,s.last_name,s.student_code
                """, (rs, n) -> new PublishedStudent(rs.getLong(1), rs.getString(2), rs.getString(3)), campaign, cls.name());
        return new PublishedClass(cls.publishedId(), campaign, cls.name(), cls.combination(), cls.teacherId(), students);
    }

    private static String fit(String value, int length) {
        return value.length() <= length ? value : value.substring(0, length);
    }

    private static String code(CampaignRow c, Application a) {
        return String.format("%s%d%012d", c.demo() ? "M10D" : "HS", c.intakeYear(), a.id());
    }
}
