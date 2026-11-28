package vn.edu.thptphanvanhon.backend.modules.rollover;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;

import static vn.edu.thptphanvanhon.backend.modules.rollover.RolloverDtos.*;
import static vn.edu.thptphanvanhon.backend.modules.rollover.RolloverStore.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class RolloverService {
    private static final int CLASS_CAP = 45;
    private final RolloverStore store;
    private final ObjectMapper json;

    private enum Outcome { PROMOTED, RETAINED, GRADUATED }

    private static final class TargetClass {
        final String name;
        final int grade;
        final Pupil template;
        final List<Pupil> promoted = new ArrayList<>();
        final List<Pupil> retained = new ArrayList<>();

        TargetClass(String name, int grade, Pupil template) {
            this.name = name;
            this.grade = grade;
            this.template = template;
        }

        int size() { return promoted.size() + retained.size(); }
        ClassPreview preview() {
            return new ClassPreview(name, grade, template.combination(), promoted.size(), retained.size(), template.teacher());
        }
    }

    private record Plan(Year year, Preview preview, List<TargetClass> classes, List<Pupil> graduates,
                        List<Assignment> assignments) {}
    private record GraduateBefore(long studentId, long enrollmentId, long studentVersion, String studentStatus) {}
    private record GrantBefore(long userId, String scopeId, String roleId, boolean inserted) {}
    private record Snapshot(String targetFingerprint, Long currentTermId, List<GraduateBefore> graduates,
                            List<GrantBefore> grants, Year targetYear) {}

    List<Run> runs(Long sourceId) { return store.runs(sourceId); }

    Run run(long id) { return store.run(id); }

    @Transactional(isolation = Isolation.REPEATABLE_READ, readOnly = true)
    Preview preview(Request request) { return plan(request).preview(); }

    private Plan plan(Request input) {
        var year = store.year(input.sourceYearId());
        validateDates(year, input);
        var pupils = store.pupils(year.id());
        var assignments = store.assignments(year.id());
        var blockers = new ArrayList<Blocker>();
        if (!year.current() || year.closed()) add(blockers, "SOURCE_NOT_CURRENT", "Năm nguồn đã đóng hoặc không phải năm hiện tại.", 1);
        if (year.ends().isAfter(LocalDate.now(ExcelStyleKit.VN_ZONE))) {
            add(blockers, "YEAR_NOT_ENDED", "Năm học nguồn chưa kết thúc.", 1);
        }
        if (Boolean.TRUE.equals(store.sql().queryForObject("SELECT EXISTS(SELECT FROM academic_years WHERE name=?)",
                Boolean.class, input.targetYearName().strip()))) {
            add(blockers, "TARGET_EXISTS", "Tên năm học đích đã được sử dụng.", 1);
        }
        Integer terms = store.sql().queryForObject("SELECT count(*)::int FROM terms WHERE academic_year_id=?", Integer.class, year.id());
        if (!Integer.valueOf(2).equals(terms)) add(blockers, "MISSING_TERMS", "Năm học nguồn cần đủ hai học kỳ.", 1);
        if (pupils.isEmpty()) add(blockers, "EMPTY_YEAR", "Năm học nguồn không có học sinh đang ghi danh.", 1);
        add(blockers, "UNLOCKED_GRADEBOOKS", "Còn sổ điểm thiếu hoặc chưa khóa.", store.unlockedGradebooks(year.id()));
        var assignedClasses = new HashSet<>(assignments.stream().map(Assignment::classId).toList());
        add(blockers, "MISSING_TEACHING_ASSIGNMENTS", "Có lớp chưa có phân công.", pupils.stream()
                .map(Pupil::classId).distinct().filter(id -> !assignedClasses.contains(id)).count());
        add(blockers, "UNFINISHED_RESULTS", "Còn học sinh chưa chốt tổng kết hoặc chưa xét lại sau hè.", pupils.stream()
                .filter(p -> p.resultLockedAt() == null || !("O_LAI".equals(p.promotion()) || "LEN_LOP".equals(p.promotion()))).count());
        add(blockers, "UNSIGNED_TRANSCRIPTS", "Còn học bạ chưa ký ở bản mới nhất.", pupils.stream()
                .filter(p -> p.transcriptSignedAt() == null).count());
        add(blockers, "STUDENT_STATUS_CONFLICT", "Trạng thái hồ sơ và ghi danh đang mâu thuẫn.", pupils.stream()
                .filter(p -> !"STUDYING".equals(p.studentStatus())).count());
        add(blockers, "COMBINATION_CONFLICT", "Hồ sơ chọn tổ hợp khác lớp hiện tại.", pupils.stream()
                .filter(p -> !Objects.equals(p.combination(), p.classCombination())).count());
        add(blockers, "GRADUATION_DECISION_REQUIRED", "Cần quyết định tốt nghiệp hoặc xử lý lớp 12 còn lại.", pupils.stream()
                .filter(p -> p.grade() == 12 && outcome(p) == null).count());

        var targets = new ArrayList<TargetClass>();
        var usedNames = new HashSet<String>();
        var graduates = new ArrayList<Pupil>();
        for (var pupil : pupils) {
            var outcome = outcome(pupil);
            if (outcome == Outcome.PROMOTED) {
                var target = targets.stream().filter(c -> c.template.classId() == pupil.classId() && c.size() < CLASS_CAP)
                        .findFirst().orElseGet(() -> newTarget(targets, usedNames, pupil.grade() + 1, pupil));
                target.promoted.add(pupil);
            } else if (outcome == Outcome.GRADUATED) {
                graduates.add(pupil);
            }
        }
        for (var pupil : pupils) {
            if (outcome(pupil) != Outcome.RETAINED) continue;
            var target = targets.stream().filter(c -> c.grade == pupil.grade() && c.size() < CLASS_CAP
                            && Objects.equals(c.template.combination(), pupil.combination()))
                    .min(Comparator.comparingInt(TargetClass::size).thenComparing(c -> c.name))
                    .orElseGet(() -> newTarget(targets, usedNames, pupil.grade(), pupil));
            target.retained.add(pupil);
        }
        targets.sort(Comparator.comparingInt((TargetClass c) -> c.grade).thenComparing(c -> c.name));
        var counts = new Counts(targets.stream().mapToInt(c -> c.promoted.size()).sum(),
                targets.stream().mapToInt(c -> c.retained.size()).sum(), graduates.size());
        int assignmentCount = targets.stream().mapToInt(c -> (int) assignments.stream()
                .filter(a -> a.classId() == c.template.classId()).count()).sum();
        String sourceFingerprint = store.fingerprint(year.id(), true);
        String token = PublicRateLimiter.digest(serialize(List.of(input.sourceYearId(), input.targetYearName().strip(),
                input.startDate(), input.endDate(), input.terms(), year, sourceFingerprint, pupils, blockers)));
        return new Plan(year, new Preview(token, blockers.isEmpty(), blockers, targets.stream().map(TargetClass::preview).toList(),
                counts, assignmentCount), targets, graduates, assignments);
    }

    private static TargetClass newTarget(List<TargetClass> targets, HashSet<String> names, int grade, Pupil pupil) {
        String source = pupil.className();
        String preferred = source.startsWith(Integer.toString(pupil.grade())) && source.length() > 2
                ? grade + source.substring(2) : grade + "A1";
        String name = preferred;
        int index = 1;
        while (!names.add(name)) name = grade + "A" + index++;
        var target = new TargetClass(name, grade, pupil);
        targets.add(target);
        return target;
    }

    private static Outcome outcome(Pupil p) {
        if ("O_LAI".equals(p.promotion()) && !Boolean.TRUE.equals(p.graduated())) return Outcome.RETAINED;
        if (!"LEN_LOP".equals(p.promotion())) return null;
        if (p.grade() < 12) return Outcome.PROMOTED;
        return Boolean.TRUE.equals(p.graduated()) ? Outcome.GRADUATED : null;
    }

    private static void add(List<Blocker> blockers, String code, String message, long count) {
        if (count > 0) blockers.add(new Blocker(code, message, count));
    }

    private static void validateDates(Year year, Request input) {
        String name = input.targetYearName();
        if (name == null || name.isBlank() || name.strip().length() > 64 || input.startDate() == null
                || input.endDate() == null || !input.startDate().isAfter(year.ends()) || !input.endDate().isAfter(input.startDate())
                || input.startDate().getYear() != year.starts().getYear() + 1 || input.terms() == null
                || input.terms().size() != 2 || input.terms().stream().anyMatch(t -> t == null || t.name() == null
                || t.name().isBlank() || t.name().strip().length() > 64 || t.startDate() == null || t.endDate() == null
                || !t.endDate().isAfter(t.startDate()) || t.startDate().isBefore(input.startDate())
                || t.endDate().isAfter(input.endDate()))
                || !input.terms().get(1).startDate().isAfter(input.terms().getFirst().endDate())) {
            throw error(HttpStatus.BAD_REQUEST, "INVALID_TARGET_YEAR", "Kiểm tra tên năm mới và thời gian hai học kỳ kế tiếp.");
        }
    }

    @Transactional
    Run confirm(Request input, long actor) {
        if (input.previewToken() == null || !input.previewToken().matches("[a-f0-9]{64}")) {
            throw error(HttpStatus.BAD_REQUEST, "PREVIEW_REQUIRED", "Cần chạy thử trước khi xác nhận.");
        }
        store.serialize();
        Run existing = store.confirmed(input.sourceYearId(), input.previewToken());
        if (existing != null) return existing;
        store.stabilizeSchoolState();
        var plan = plan(input);
        if (!plan.preview().previewToken().equals(input.previewToken())) {
            throw error(HttpStatus.CONFLICT, "STALE_PREVIEW", "Dữ liệu đã thay đổi. Chạy thử lại trước khi xác nhận.");
        }
        if (!plan.preview().canConfirm()) {
            throw error(HttpStatus.CONFLICT, "ROLLOVER_BLOCKED", "Còn điều kiện chưa đạt. Xem danh sách trong bản chạy thử.");
        }
        Long formerTerm = store.currentTerm();
        long sourceId = plan.year().id();
        OffsetDateTime now = OffsetDateTime.now(ExcelStyleKit.VN_ZONE);
        OffsetDateTime nextDay = now.toLocalDate().plusDays(1).atStartOfDay(ExcelStyleKit.VN_ZONE).toOffsetDateTime();
        store.sql().update("UPDATE terms SET is_current=false WHERE is_current");
        store.sql().update("UPDATE academic_years SET is_current=false WHERE id=?", sourceId);
        long targetId = store.sql().queryForObject("""
                INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,?,?,true) RETURNING id
                """, Long.class, input.targetYearName().strip(), input.startDate(), input.endDate());
        long[] terms = new long[2];
        for (int index = 0; index < 2; index++) {
            var t = input.terms().get(index);
            terms[index] = store.sql().queryForObject("""
                    INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current)
                    VALUES (?,?,?,?,?,?) RETURNING id
                    """, Long.class, targetId, t.name().strip(), index + 1, t.startDate(), t.endDate(), index == 0);
        }
        var counts = plan.preview().counts();
        long runId = store.sql().queryForObject("""
                INSERT INTO year_rollover_runs(source_year_id,target_year_id,target_year_name,status,preview_token,promoted,
                    retained,graduated,assignment_count,confirmed_by,confirmed_at,undo_deadline)
                VALUES (?,?,?,'CONFIRMED',?,?,?,?,?,?,?,?) RETURNING id
                """, Long.class, sourceId, targetId, input.targetYearName().strip(), input.previewToken(), counts.promoted(),
                counts.retained(), counts.graduated(), plan.preview().assignmentCount(), actor, now, nextDay);

        copyCombinations(sourceId, targetId);
        var grants = new ArrayList<GrantBefore>();
        for (var cls : plan.classes()) {
            var combo = cls.template.combination() == null ? null : store.sql().queryForObject("""
                    SELECT id FROM subject_combinations WHERE academic_year_id=? AND code=?
                    """, Long.class, targetId, cls.template.combination());
            long id = store.sql().queryForObject("""
                    INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,student_count,combination_id,session)
                    VALUES (?,?,?,?,?,?,?) RETURNING id
                    """, Long.class, targetId, cls.name, cls.grade, cls.template.teacher(), cls.size(), combo, cls.template.session());
            for (var p : cls.promoted) enroll(p, targetId, id, combo, input.startDate());
            for (var p : cls.retained) enroll(p, targetId, id, combo, input.startDate());
            for (var a : plan.assignments()) {
                if (a.classId() == cls.template.classId()) {
                    store.sql().update("""
                            INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id)
                            VALUES (?,?,?,?,?)
                            """, targetId, a.termNumber() == null ? null : terms[a.termNumber() - 1], id, a.subject(), a.teacherId());
                }
            }
            if (cls.template.teacher() != null) {
                copyClassGrant(grants, cls.template.teacher(), id, "gv_chunhiem");
            }
            var copiedTeacherGrants = store.sql().query("""
                    SELECT DISTINCT g.user_id,g.role_id FROM user_role_scopes g JOIN teaching_assignments a ON a.teacher_id=g.user_id
                    WHERE a.class_id=? AND g.role_id IN ('teacher','gv_bomon') AND g.scope_type='CLASS' AND g.scope_id=?
                    ORDER BY g.user_id,g.role_id
                    """, (rs, n) -> new TeacherGrant(rs.getLong(1),rs.getString(2)), cls.template.classId(),
                    Long.toString(cls.template.classId()));
            for (var g : copiedTeacherGrants) copyClassGrant(grants, g.userId(), id, g.roleId());
        }
        var graduateStates = new ArrayList<GraduateBefore>();
        for (var p : plan.graduates()) {
            graduateStates.add(new GraduateBefore(p.id(), p.enrollmentId(), p.studentVersion(), p.studentStatus()));
            store.sql().update("UPDATE enrollments SET status='GRADUATED',updated_at=now() WHERE id=?", p.enrollmentId());
            store.sql().update("UPDATE students SET status='GRADUATED',version=version+1,updated_at=now() WHERE id=?", p.id());
            store.sql().update("""
                    INSERT INTO student_status_history(student_id,from_status,to_status,from_class_id,effective_date,
                        decision_no,reason,actor_id) VALUES (?,?,'GRADUATED',?,?,?,?,?)
                    """, p.id(), p.studentStatus(), p.classId(), now.toLocalDate(), "KC-" + runId,
                    "Kết chuyển theo quyết định " + p.graduationReference(), actor);
        }
        store.sql().update("INSERT INTO year_rollover_closed_years(academic_year_id,run_id) VALUES (?,?)", sourceId, runId);
        var snapshot = new Snapshot(store.fingerprint(targetId, false), formerTerm, graduateStates, grants, store.year(targetId));
        store.sql().update("UPDATE year_rollover_runs SET snapshot=CAST(? AS jsonb) WHERE id=?", serialize(snapshot), runId);
        return run(runId);
    }

    private record TeacherGrant(long userId, String roleId) {}

    private void copyClassGrant(List<GrantBefore> grants, long userId, long classId, String roleId) {
        String scope = Long.toString(classId);
        int inserted = store.sql().update("""
                INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,?,'CLASS',?)
                ON CONFLICT DO NOTHING
                """, userId, roleId, scope);
        grants.add(new GrantBefore(userId, scope, roleId, inserted > 0));
        if (inserted > 0) markSecurityVersion(userId);
    }

    private void copyCombinations(long source, long target) {
        store.sql().update("""
                INSERT INTO subject_combinations(code,name,academic_year_id)
                SELECT code,name,? FROM subject_combinations WHERE academic_year_id=?
                """, target, source);
        store.sql().update("""
                INSERT INTO subject_combination_items(combination_id,subject_id)
                SELECT t.id,i.subject_id FROM subject_combinations s
                JOIN subject_combinations t ON t.academic_year_id=? AND t.code=s.code
                JOIN subject_combination_items i ON i.combination_id=s.id WHERE s.academic_year_id=?
                """, target, source);
        store.sql().update("""
                INSERT INTO subject_combination_study_topics(combination_id,subject_id,ordinal)
                SELECT t.id,i.subject_id,i.ordinal FROM subject_combinations s
                JOIN subject_combinations t ON t.academic_year_id=? AND t.code=s.code
                JOIN subject_combination_study_topics i ON i.combination_id=s.id WHERE s.academic_year_id=?
                """, target, source);
    }

    private void enroll(Pupil p, long target, long cls, Long combo, LocalDate date) {
        store.sql().update("""
                INSERT INTO enrollments(student_id,class_id,academic_year_id,enroll_date) VALUES (?,?,?,?)
                """, p.id(), cls, target, date);
        if (combo != null) store.sql().update("""
                INSERT INTO student_subject_choices(student_id,academic_year_id,combination_id) VALUES (?,?,?)
                """, p.id(), target, combo);
    }

    @Transactional
    Run undo(long id, Undo request, long actor) {
        String reason = request.reason();
        if (reason == null || reason.isBlank() || reason.strip().length() > 500) {
            throw error(HttpStatus.BAD_REQUEST, "UNDO_REASON_REQUIRED", "Cần nhập lý do hoàn tác.");
        }
        store.serialize();
        var run = store.run(id);
        if ("UNDONE".equals(run.status())) return run;
        OffsetDateTime now = OffsetDateTime.now(ExcelStyleKit.VN_ZONE);
        if (run.undoDeadline() == null || !now.isBefore(run.undoDeadline()) || run.targetYearId() == null) {
            throw error(HttpStatus.CONFLICT, "UNDO_WINDOW_CLOSED", "Chỉ hoàn tác được trong ngày xác nhận kết chuyển.");
        }
        store.stabilizeSchoolState();
        long target = run.targetYearId();
        store.lockTargetParents(target);
        var snapshot = readSnapshot(id);
        boolean targetYearUnchanged = snapshot.targetYear() == null
                ? store.legacyTargetUnchanged(target, run.targetYearName())
                : Objects.equals(snapshot.targetYear(), store.year(target));
        if (!targetYearUnchanged || !Objects.equals(snapshot.targetFingerprint(), store.fingerprint(target, false))
                || Boolean.TRUE.equals(store.sql().queryForObject("""
                        SELECT year_rollover_has_target_dependencies(?,?)
                        """, Boolean.class, target, id)) || changedGraduates(id, snapshot) || changedGrants(target, snapshot)) {
            throw error(HttpStatus.CONFLICT, "UNDO_TARGET_CHANGED",
                    "Đã phát sinh dữ liệu sau kết chuyển. Hoàn tác có thể làm mất thay đổi.");
        }
        store.sql().update("DELETE FROM year_rollover_closed_years WHERE run_id=?", id);
        for (var g : snapshot.graduates()) {
            store.sql().update("UPDATE enrollments SET status='STUDYING',updated_at=now() WHERE id=?", g.enrollmentId());
            store.sql().update("UPDATE students SET status=?,version=version+1,updated_at=now() WHERE id=?",
                    g.studentStatus(), g.studentId());
        }
        store.sql().update("DELETE FROM student_status_history WHERE decision_no=?", "KC-" + id);
        for (var g : snapshot.grants()) {
            if (!g.inserted()) continue;
            store.sql().update("""
                    DELETE FROM user_role_scopes WHERE user_id=? AND role_id=? AND scope_type='CLASS' AND scope_id=?
                    """, g.userId(), g.roleId(), g.scopeId());
            markSecurityVersion(g.userId());
        }
        store.sql().update("UPDATE year_rollover_runs SET status='UNDONE',undone_by=?,undone_at=?,undo_reason=? WHERE id=?",
                actor, now, reason.strip(), id);
        store.sql().update("DELETE FROM academic_years WHERE id=?", target);
        store.sql().update("UPDATE academic_years SET is_current=true WHERE id=?", run.sourceYearId());
        if (snapshot.currentTermId() != null) {
            store.sql().update("UPDATE terms SET is_current=true WHERE id=?", snapshot.currentTermId());
        }
        return run(id);
    }

    private boolean changedGraduates(long run, Snapshot snapshot) {
        for (var g : snapshot.graduates()) {
            if (!Boolean.TRUE.equals(store.sql().queryForObject("""
                    SELECT EXISTS(SELECT FROM students s JOIN enrollments e ON e.student_id=s.id
                        WHERE s.id=? AND s.status='GRADUATED' AND s.version=? AND e.id=? AND e.status='GRADUATED')
                    """, Boolean.class, g.studentId(), g.studentVersion() + 1, g.enrollmentId()))) return true;
        }
        int history = store.sql().queryForObject("SELECT count(*)::int FROM student_status_history WHERE decision_no=?",
                Integer.class, "KC-" + run);
        return history != snapshot.graduates().size();
    }

    private boolean changedGrants(long target, Snapshot snapshot) {
        var current = store.sql().query("""
                SELECT g.user_id,g.scope_id,g.role_id FROM user_role_scopes g
                JOIN classes c ON c.id::text=g.scope_id WHERE g.scope_type='CLASS' AND c.academic_year_id=?
                """, (r, n) -> r.getLong(1) + "/" + r.getString(2) + "/" + r.getString(3), target);
        var expected = snapshot.grants().stream().map(g -> g.userId() + "/" + g.scopeId() + "/" + g.roleId()).toList();
        return !new HashSet<>(current).equals(new HashSet<>(expected));
    }

    @Transactional
    int recordGraduation(long year, GraduationRequest input, long actor) {
        if (input.decisions() == null || input.decisions().isEmpty() || input.decisions().size() > 3000) {
            throw error(HttpStatus.BAD_REQUEST, "INVALID_DECISION", "Cần từ 1 đến 3.000 quyết định tốt nghiệp.");
        }
        store.serialize();
        var source = store.year(year);
        if (!source.current() || source.closed()) throw error(HttpStatus.CONFLICT, "YEAR_CLOSED", "Năm nguồn đã đóng hoặc không hiện hành.");
        var ids = new HashSet<Long>();
        for (var d : input.decisions()) {
            if (d == null || !ids.add(d.studentId()) || d.graduated() == null || d.decisionReference() == null
                    || d.decisionReference().isBlank() || d.decisionReference().strip().length() > 120) {
                throw error(HttpStatus.BAD_REQUEST, "INVALID_DECISION", "Quyết định hoặc học sinh bị lặp hay không hợp lệ.");
            }
            var finalized = store.sql().query("""
                    SELECT g.student_id,g.graduated,g.decision_reference FROM graduation_candidates c
                    JOIN year_rollover_graduations g ON g.academic_year_id=c.academic_year_id
                        AND g.student_id=c.student_id
                    WHERE c.academic_year_id=? AND c.student_id=? AND c.status='DECIDED'
                    """,(rs,n) -> new Graduation(rs.getLong("student_id"),rs.getBoolean("graduated"),
                            rs.getString("decision_reference")),year,d.studentId());
            if (!finalized.isEmpty()) {
                var recorded = finalized.getFirst();
                if (!recorded.graduated().equals(d.graduated())
                        || !recorded.decisionReference().equals(d.decisionReference().strip())) {
                    throw error(HttpStatus.CONFLICT,"GRADUATION_DECIDED","Hồ sơ đã có quyết định công nhận ở phân hệ tốt nghiệp.");
                }
                continue;
            }
            int applied = store.sql().update("""
                    INSERT INTO year_rollover_graduations(academic_year_id,student_id,graduated,decision_reference,recorded_by)
                    SELECT e.academic_year_id,e.student_id,?,?,? FROM enrollments e JOIN classes c ON c.id=e.class_id
                    WHERE e.academic_year_id=? AND e.student_id=? AND c.grade_level=12 AND e.status='STUDYING'
                    ON CONFLICT(academic_year_id,student_id) DO UPDATE
                    SET graduated=excluded.graduated,decision_reference=excluded.decision_reference,
                        recorded_by=excluded.recorded_by,recorded_at=now()
                    """, d.graduated(), d.decisionReference().strip(), actor, year, d.studentId());
            if (applied == 0) throw error(HttpStatus.BAD_REQUEST, "INVALID_DECISION", "Học sinh chưa ghi danh lớp 12 năm nguồn.");
        }
        return ids.size();
    }

    private void markSecurityVersion(long userId) {
        store.sql().update("UPDATE users SET security_version=security_version+1 WHERE id=?", userId);
    }

    private Snapshot readSnapshot(long run) {
        String raw = store.sql().queryForObject("SELECT snapshot::text FROM year_rollover_runs WHERE id=?", String.class, run);
        try {
            return json.readValue(raw, Snapshot.class);
        } catch (JacksonException ex) {
            throw new IllegalStateException("Không đọc được ảnh chụp kết chuyển.", ex);
        }
    }

    private String serialize(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JacksonException ex) {
            throw new IllegalStateException("Không ghi được ảnh chụp kết chuyển.", ex);
        }
    }
}
