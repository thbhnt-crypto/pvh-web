package vn.edu.thptphanvanhon.backend.modules.admission;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.core.error.AppException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.*;

@Repository
@RequiredArgsConstructor
class AdmissionStore {
    private final JdbcTemplate jdbc;

    JdbcTemplate sql() { return jdbc; }

    record CampaignRow(long id, Long yearId, int intakeYear, int quota, int plannedClasses,
                       LocalDate enrollmentDeadline, LocalDate choiceDeadline, boolean demo, String status,
                       long version, boolean diversify, String choicePriority, String seedKey) {}
    record ApplicationRow(Application application, String identityNumber, boolean invited, String issue) {}
    record ClassRow(String name, String combination, Long teacherId, Long publishedId) {}

    private static final RowMapper<CampaignRow> CAMPAIGN = (rs, n) -> new CampaignRow(rs.getLong("id"),
            rs.getObject("academic_year_id", Long.class), rs.getInt("intake_year"), rs.getInt("quota"),
            rs.getInt("planned_classes"), rs.getObject("enrollment_deadline", LocalDate.class),
            rs.getObject("choice_deadline", LocalDate.class), rs.getBoolean("demo"), rs.getString("status"),
            rs.getLong("placement_version"), rs.getBoolean("diversify_feeder_schools"), rs.getString("choice_priority"), rs.getString("seed_key"));

    private static final RowMapper<ApplicationRow> APPLICATION = (rs, rowNumber) -> {
        String status = rs.getString("status");
        var checklist = new Checklist(rs.getBoolean("transcript"), rs.getBoolean("birth_certificate"),
                rs.getBoolean("graduation_certificate"), rs.getBoolean("photo"));
        var result = new Application(rs.getLong("id"), rs.getString("application_code"), rs.getString("exam_number"),
                rs.getString("full_name"), rs.getObject("birth_date", LocalDate.class), rs.getString("gender"),
                rs.getString("ethnicity"), rs.getString("middle_school"), rs.getBigDecimal("math_score"),
                rs.getBigDecimal("literature_score"), rs.getBigDecimal("language_score"), rs.getBigDecimal("total_score"),
                rs.getInt("winning_preference"), rs.getString("guardian_phone"), rs.getString("guardian_email"),
                status, label(status), rs.getString("reason"), checklist, rs.getObject("confirmed_at", OffsetDateTime.class),
                rs.getString("first_choice"), rs.getString("second_choice"), rs.getString("specialization_code"),
                rs.getString("assigned_combination"), rs.getString("class_name"), rs.getObject("student_id", Long.class),
                rs.getString("fixed_class_name"), rs.getString("together_group"), rs.getString("placement_notes"));
        return new ApplicationRow(result, rs.getString("identity_number"), rs.getBoolean("guardian_invited"),
                rs.getString("placement_issue"));
    };

    CampaignRow campaign(long id, boolean lock) {
        return jdbc.query("SELECT * FROM admission_campaigns WHERE id=?" + (lock ? " FOR UPDATE" : ""), CAMPAIGN, id)
                .stream().findFirst().orElseThrow(() -> missing("CAMPAIGN_NOT_FOUND", "Không tìm thấy đợt tuyển sinh."));
    }

    List<CampaignRow> campaigns() {
        return jdbc.query("SELECT * FROM admission_campaigns ORDER BY intake_year DESC,id DESC", CAMPAIGN);
    }

    Campaign campaignDto(CampaignRow row) {
        Map<String, Integer> counts = new java.util.LinkedHashMap<>();
        for (String status : List.of("TRUNG_TUYEN", "DA_NHAP_HOC", "KHONG_NHAP_HOC")) counts.put(status, 0);
        jdbc.query("""
                SELECT status,count(*) AS total FROM admission_applications WHERE campaign_id=? GROUP BY status
                """, (org.springframework.jdbc.core.RowCallbackHandler) rs ->
                counts.put(rs.getString("status"), rs.getInt("total")), row.id());
        return new Campaign(row.id(), row.yearId(), row.intakeYear(), row.quota(), row.plannedClasses(),
                row.enrollmentDeadline(), row.choiceDeadline(), row.demo(), row.status(), label(row.status()),
                offers(row.id()), counts, row.diversify(), row.choicePriority());
    }

    List<Offer> offers(long id) {
        return jdbc.query("""
                SELECT o.*, greatest(0,o.quota-count(a.id)) AS remaining
                FROM admission_offers o LEFT JOIN admission_applications a
                  ON a.campaign_id=o.campaign_id AND a.status='DA_NHAP_HOC'
                  AND coalesce(a.assigned_combination,a.first_choice)=o.combination_code
                WHERE o.campaign_id=? GROUP BY o.campaign_id,o.combination_code ORDER BY o.combination_code
                """, (rs, n) -> new Offer(rs.getString("combination_code"), rs.getInt("quota"),
                Arrays.asList((String[]) rs.getArray("specialization_codes").getArray()), rs.getInt("remaining")), id);
    }

    List<ApplicationRow> applications(long id) {
        return jdbc.query("""
                SELECT * FROM admission_applications WHERE campaign_id=? ORDER BY application_code
                """, APPLICATION, id);
    }

    ApplicationRow application(long campaignId, long id) {
        return jdbc.query("SELECT * FROM admission_applications WHERE campaign_id=? AND id=?", APPLICATION, campaignId, id)
                .stream().findFirst().orElseThrow(() -> missing("APPLICATION_NOT_FOUND", "Không tìm thấy hồ sơ."));
    }

    List<ClassRow> classes(long id) {
        return jdbc.query("""
                SELECT * FROM admission_placement_classes WHERE campaign_id=? ORDER BY length(class_name),class_name
                """, (rs, n) -> new ClassRow(rs.getString("class_name"), rs.getString("combination_code"),
                rs.getObject("teacher_id", Long.class), rs.getObject("published_class_id", Long.class)), id);
    }

    List<SyncLog> logs(long id) {
        return jdbc.query("""
                SELECT * FROM admission_sync_logs WHERE campaign_id=? ORDER BY id DESC LIMIT 100
                """, (rs, n) -> new SyncLog(rs.getLong("id"), rs.getString("source"), rs.getString("status"),
                rs.getInt("inserted"), rs.getInt("duplicates"), rs.getString("message"),
                rs.getObject("created_at", OffsetDateTime.class)), id);
    }

    void log(long campaignId, String source, String status, int inserted, int duplicates, String message) {
        jdbc.update("""
                INSERT INTO admission_sync_logs(campaign_id,source,status,inserted,duplicates,message)
                VALUES (?,?,?,?,?,?)
                """, campaignId, source, status, inserted, duplicates, message);
    }

    static AppException invalid(String code, String msg) { return new AppException(HttpStatus.BAD_REQUEST, code, msg); }
    static AppException conflict(String code, String msg) { return new AppException(HttpStatus.CONFLICT, code, msg); }
    static AppException missing(String code, String msg) { return new AppException(HttpStatus.NOT_FOUND, code, msg); }
    static AppException forbidden(String msg) { return new AppException(HttpStatus.FORBIDDEN, "ADMISSION_FORBIDDEN", msg); }

    static String upper(String value) {
        return value == null || value.isBlank() ? null : value.strip().toUpperCase(Locale.ROOT);
    }
}
