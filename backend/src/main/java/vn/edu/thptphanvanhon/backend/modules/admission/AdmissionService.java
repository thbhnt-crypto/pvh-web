package vn.edu.thptphanvanhon.backend.modules.admission;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MailQueue;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.*;
import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionStore.*;
import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionWorkbook.clean;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class AdmissionService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final AdmissionStore store;
    private final MailQueue mail;

    static LocalDate today() { return LocalDate.now(ExcelStyleKit.VN_ZONE); }

    static String newCode() {
        byte[] bytes = new byte[18];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    List<Campaign> campaigns() { return store.campaigns().stream().map(store::campaignDto).toList(); }

    Campaign campaign(long id) { return store.campaignDto(store.campaign(id, false)); }

    List<Application> applications(long id, String status) {
        store.campaign(id, false);
        return store.applications(id).stream().map(ApplicationRow::application)
                .filter(a -> status == null || status.equals(a.status())).toList();
    }

    @Transactional
    Campaign create(CampaignInput input, long actor) {
        var offers = input.offers();
        if (input.intakeYear() < 2000 || input.intakeYear() > 2100 || input.quota() < 1 || input.quota() > 10000
                || input.plannedClasses() < 1 || input.plannedClasses() > 100 || offers == null || offers.isEmpty()
                || offers.size() > input.plannedClasses() || input.enrollmentDeadline() == null
                || input.choiceDeadline() == null || input.choiceDeadline().isBefore(input.enrollmentDeadline())) {
            throw invalid("INVALID_CAMPAIGN", "Kiểm tra lại năm, chỉ tiêu, số lớp, tổ hợp và thời hạn của đợt tuyển sinh.");
        }
        var distinct = new HashSet<String>();
        long offered = 0;
        for (OfferInput offer : offers) {
            if (offer == null || !validCode(upper(offer.combinationCode()), 24)
                    || !distinct.add(upper(offer.combinationCode())) || offer.quota() < 1
                    || offer.quota() > input.quota()) {
                throw invalid("INVALID_OFFER", "Tổ hợp hoặc chỉ tiêu không hợp lệ hay bị lặp.");
            }
            var specialties = offer.specializationCodes();
            if (specialties != null && (specialties.size() > 30 || specialties.stream().anyMatch(s -> !validCode(upper(s), 32))
                    || specialties.stream().map(AdmissionStore::upper).distinct().count() != specialties.size())) {
                throw invalid("INVALID_OFFER", "Mã chuyên đề trùng hoặc không hợp lệ.");
            }
            offered += offer.quota();
        }
        if (offered != input.quota()) {
            throw invalid("INVALID_OFFER", "Tổng chỉ tiêu các tổ hợp phải bằng chỉ tiêu của đợt.");
        }
        if (input.academicYearId() != null && !Boolean.TRUE.equals(store.sql().queryForObject("""
                SELECT EXISTS(SELECT FROM academic_years y WHERE y.id=? AND extract(year FROM y.start_date)=?
                    AND NOT EXISTS(SELECT FROM year_rollover_closed_years c WHERE c.academic_year_id=y.id))
                """, Boolean.class, input.academicYearId(), input.intakeYear()))) {
            throw invalid("INVALID_YEAR", "Năm học đang đóng hoặc không khớp năm tuyển.");
        }
        String priority = java.util.Objects.requireNonNullElse(upper(input.choicePriority()), "SCORE_APP_CODE");
        if (!List.of("SCORE_APP_CODE", "SCORE_EXAM_NUMBER").contains(priority)) {
            throw invalid("INVALID_CHOICE_PRIORITY", "Quy tắc ưu tiên tổ hợp không hợp lệ.");
        }
        long id;
        try {
            id = store.sql().queryForObject("""
                    INSERT INTO admission_campaigns(academic_year_id,intake_year,quota,planned_classes,enrollment_deadline,
                        choice_deadline,demo,diversify_feeder_schools,choice_priority,created_by)
                    VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING id
                    """, Long.class, input.academicYearId(), input.intakeYear(), input.quota(), input.plannedClasses(),
                    input.enrollmentDeadline(), input.choiceDeadline(), input.demo(), input.diversifyFeederSchools(), priority, actor);
        } catch (DuplicateKeyException ex) {
            throw conflict("CAMPAIGN_EXISTS", "Năm này đã có đợt tuyển sinh chính thức.");
        }
        for (var offer : offers) {
            String[] codes = (offer.specializationCodes() == null ? List.<String>of() : offer.specializationCodes())
                    .stream().map(AdmissionStore::upper).toArray(String[]::new);
            store.sql().update(connection -> {
                var statement = connection.prepareStatement("""
                        INSERT INTO admission_offers(campaign_id,combination_code,quota,specialization_codes) VALUES (?,?,?,?)
                        """);
                statement.setLong(1, id);
                statement.setString(2, upper(offer.combinationCode()));
                statement.setInt(3, offer.quota());
                statement.setArray(4, connection.createArrayOf("text", codes));
                return statement;
            });
        }
        return campaign(id);
    }

    @Transactional
    Map<String, Boolean> delete(long id) {
        var c = store.campaign(id, true);
        if (!c.demo() || "COMPLETED".equals(c.status()) || c.seedKey() != null && !"M10-2027".equals(c.seedKey())) {
            throw conflict("CAMPAIGN_NOT_DELETABLE", "Chỉ xóa được đợt mô phỏng chưa hoàn tất.");
        }
        clearPlacement(id);
        store.sql().update("DELETE FROM admission_campaigns WHERE id=?", id);
        return Map.of("deleted", true);
    }

    @Transactional
    Application enrollment(long id, long applicationId, EnrollmentInput input) {
        var c = store.campaign(id, true);
        editable(c);
        var a = store.application(id, applicationId).application();
        String state = input.status();
        String reason = clean(input.reason());
        if (state == null || !List.of("TRUNG_TUYEN", "DA_NHAP_HOC", "KHONG_NHAP_HOC").contains(state)
                || reason != null && reason.length() > 500 || "KHONG_NHAP_HOC".equals(state) && reason == null) {
            throw invalid("INVALID_ENROLLMENT", "Trạng thái hoặc lý do nhập học không hợp lệ.");
        }
        Checklist check = input.checklist() == null ? a.checklist() : input.checklist();
        if ("DA_NHAP_HOC".equals(state) && !check.complete()) {
            throw conflict("INCOMPLETE_PAPERWORK", "Cần nhận đủ giấy tờ trước khi xác nhận đã nhập học.");
        }
        invalidate(c);
        store.sql().update("""
                UPDATE admission_applications SET status=?,reason=?,transcript=?,birth_certificate=?,graduation_certificate=?,
                    photo=?, confirmed_at=CASE WHEN ?='KHONG_NHAP_HOC' THEN confirmed_at ELSE coalesce(confirmed_at,now()) END
                WHERE id=? AND campaign_id=?
                """, state, reason, check.transcript(), check.birthCertificate(), check.graduationCertificate(), check.photo(),
                state, applicationId, id);
        return store.application(id, applicationId).application();
    }

    @Transactional
    Map<String, Integer> closeEnrollment(long id) {
        var c = store.campaign(id, true);
        editable(c);
        if (!today().isAfter(c.enrollmentDeadline())) {
            throw conflict("DEADLINE_NOT_PASSED", "Chưa qua hạn xác nhận nhập học.");
        }
        int updated = store.sql().update("""
                UPDATE admission_applications SET status='KHONG_NHAP_HOC',reason='Quá hạn chưa xác nhận'
                WHERE campaign_id=? AND status='TRUNG_TUYEN' AND confirmed_at IS NULL
                """, id);
        if (updated > 0) invalidate(c);
        return Map.of("updated", updated);
    }

    @Transactional
    Application setChoices(long id, long applicationId, Choices input) {
        var c = store.campaign(id, true);
        editable(c);
        var a = store.application(id, applicationId).application();
        updateChoices(c, a, input);
        return store.application(id, applicationId).application();
    }

    private void updateChoices(CampaignRow c, Application a, Choices input) {
        if (!"DA_NHAP_HOC".equals(a.status()) && a.confirmedAt() == null || "KHONG_NHAP_HOC".equals(a.status())) {
            throw conflict("NOT_ENROLLED", "Cần xác nhận nhập học trước khi chọn tổ hợp.");
        }
        String first = upper(input.firstChoice());
        String second = upper(input.secondChoice());
        String spec = upper(input.specializationCode());
        var offers = store.offers(c.id());
        var selected = offers.stream().filter(o -> o.combinationCode().equals(first)).findFirst();
        if (selected.isEmpty() || first.equals(second)
                || second != null && offers.stream().noneMatch(o -> o.combinationCode().equals(second))
                || spec != null && !selected.orElseThrow().specializationCodes().contains(spec)) {
            throw invalid("INVALID_CHOICE", "Kiểm tra nguyện vọng và mã chuyên đề của tổ hợp ưu tiên.");
        }
        invalidate(c);
        store.sql().update("""
                UPDATE admission_applications SET first_choice=?,second_choice=?,specialization_code=? WHERE id=?
                """, first, second, spec, a.id());
    }

    @Transactional
    Application constraints(long id, long applicationId, Constraints input) {
        var c = store.campaign(id, true);
        editable(c);
        store.application(id, applicationId);
        String fixed = upper(input.fixedClassName());
        String group = clean(input.togetherGroup());
        String notes = clean(input.notes());
        if (fixed != null && !fixed.matches("10A[1-9][0-9]{0,2}") || group != null && group.length() > 32
                || notes != null && notes.length() > 500) {
            throw invalid("INVALID_CONSTRAINTS", "Ràng buộc lớp hoặc nhóm không hợp lệ.");
        }
        invalidate(c);
        store.sql().update("""
                UPDATE admission_applications SET fixed_class_name=?,together_group=?,placement_notes=? WHERE id=?
                """, fixed, group, notes, applicationId);
        return store.application(id, applicationId).application();
    }

    @Transactional
    Map<String, Integer> notifyLookup(long id) {
        var c = store.campaign(id, true);
        editable(c);
        if (today().isAfter(c.enrollmentDeadline())) throw conflict("ENROLLMENT_EXPIRED", "Đã quá hạn xác nhận nhập học.");
        trackDemoDeliveries(c);
        int queued = 0;
        for (var row : store.applications(id)) {
            var a = row.application();
            if (!"TRUNG_TUYEN".equals(a.status()) || !deliverable(a.guardianEmail())) continue;
            String code = newCode();
            int marked = store.sql().update("""
                    UPDATE admission_applications SET lookup_hash=?,lookup_queued_at=now()
                    WHERE id=? AND lookup_queued_at IS NULL
                    """, PublicRateLimiter.digest(code), a.id());
            if (marked == 0) continue;
            mail.enqueue(a.guardianEmail(), "Mã xác nhận nhập học lớp 10", "Mã tra cứu của gia đình: " + code
                    + "\nHạn xác nhận: " + c.enrollmentDeadline() + ". Hãy nhập mã trên cổng tuyển sinh của trường.",
                    Duration.between(java.time.Instant.now(), c.enrollmentDeadline().plusDays(1)
                            .atStartOfDay(ExcelStyleKit.VN_ZONE).toInstant()));
            queued++;
        }
        return Map.of("queued", queued);
    }

    enum PublicAction { LOOKUP, CONFIRM, CHOICES }

    @Transactional
    PublicStatus publicAction(long id, long applicationId, String hashedCode, Lookup input, PublicAction action) {
        var c = store.campaign(id, true);
        var a = store.application(id, applicationId).application();
        if (!Boolean.TRUE.equals(store.sql().queryForObject("""
                SELECT EXISTS(SELECT FROM admission_applications WHERE id=? AND lookup_hash=?)
                """, Boolean.class, applicationId, hashedCode))) {
            throw missing("LOOKUP_NOT_FOUND", "Không tìm thấy mã tra cứu.");
        }
        boolean open = "OPEN".equals(c.status()) || "PLACEMENT".equals(c.status());
        boolean active = !"KHONG_NHAP_HOC".equals(a.status());
        boolean enrollmentOpen = open && active && !today().isAfter(c.enrollmentDeadline());
        boolean choiceOpen = open && active && !today().isAfter(c.choiceDeadline());
        if (action == PublicAction.CONFIRM && a.confirmedAt() == null) {
            if (!enrollmentOpen) throw conflict("ENROLLMENT_EXPIRED", "Đợt đã hết thời hạn xác nhận nhập học.");
            store.sql().update("UPDATE admission_applications SET confirmed_at=now() WHERE id=?", a.id());
        }
        if (action == PublicAction.CHOICES) {
            if (!choiceOpen) throw conflict("CHOICE_EXPIRED", "Đợt đã hết thời hạn chọn tổ hợp.");
            updateChoices(c, a, input.choices());
        }
        boolean confirmed = a.confirmedAt() != null || action == PublicAction.CONFIRM;
        return new PublicStatus(a.status(), a.statusLabel(), confirmed, enrollmentOpen && !confirmed,
                choiceOpen && confirmed, c.enrollmentDeadline(), c.choiceDeadline(), store.offers(id));
    }

    void invalidate(CampaignRow c) {
        if (!"PLACEMENT".equals(c.status())) return;
        clearPlacement(c.id());
        store.sql().update("UPDATE admission_campaigns SET status='OPEN',placement_version=placement_version+1 WHERE id=?", c.id());
    }

    void clearPlacement(long id) {
        store.sql().update("""
                UPDATE admission_applications SET class_name=NULL,assigned_combination=NULL,placement_issue=NULL
                WHERE campaign_id=? AND (class_name IS NOT NULL OR assigned_combination IS NOT NULL OR placement_issue IS NOT NULL)
                """, id);
        store.sql().update("DELETE FROM admission_placement_classes WHERE campaign_id=?", id);
    }

    static void editable(CampaignRow c) {
        if (!List.of("OPEN", "PLACEMENT").contains(c.status())) {
            throw conflict("CAMPAIGN_LOCKED", "Đợt tuyển sinh đã được duyệt hoặc hoàn tất.");
        }
    }

    static boolean validCode(String value, int length) {
        return value != null && value.length() <= length && value.matches("[A-Z0-9][A-Z0-9_-]*");
    }

    void trackDemoDeliveries(CampaignRow campaign) {
        if ("M10-2027".equals(campaign.seedKey())) {
            store.sql().queryForObject("SELECT set_config('app.admission_seed_campaign', ?, true)", String.class,
                    Long.toString(campaign.id()));
        }
    }

    static boolean deliverable(String email) { return email != null && !email.endsWith(".invalid"); }
}
