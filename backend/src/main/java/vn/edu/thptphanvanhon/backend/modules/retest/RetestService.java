package vn.edu.thptphanvanhon.backend.modules.retest;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradingRules;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.*;
import static vn.edu.thptphanvanhon.backend.modules.retest.RetestDtos.*;
import static vn.edu.thptphanvanhon.backend.modules.retest.RetestStore.error;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
class RetestService {
    private static final String UNMET = "CHUA_DAT";
    private final RetestStore store;
    private final AcademicAccess access;
    private final GradingRules grading;

    List<Case> cases(long year, Long cls, String status, UserPrincipal actor) {
        store.year(year);
        if (!access.schoolReader(actor) && !access.role(actor,"gv_chunhiem")) AcademicAccess.denied();
        if (cls != null && !access.schoolReader(actor) && !access.homeroom(actor,cls)) AcademicAccess.denied();
        return store.cases(year,cls,status).stream().filter(k -> access.schoolReader(actor)
                || access.homeroom(actor,k.classId())).toList();
    }

    Case detail(long year,long pupil,UserPrincipal actor) {
        var k = store.one(year,pupil,false);
        requireRead(k,actor);
        return store.details(year,k);
    }

    List<Schedule> schedule(long year,Long cls,UserPrincipal actor) {
        store.year(year);
        if (!access.schoolReader(actor) && !access.role(actor,"gv_chunhiem","gv_bomon","teacher")) AcademicAccess.denied();
        return store.schedule(year,cls).stream().filter(r -> access.schoolReader(actor) || access.homeroom(actor,r.classId())
                || teaches(actor,year,r.classId(),r.subjectId())).toList();
    }

    List<Revision> revisions(long year,long pupil,UserPrincipal actor) {
        requireRead(store.one(year,pupil,false),actor);
        return store.revisions(year,pupil);
    }

    @Transactional
    Counts generate(long year,UserPrincipal actor) {
        access.manage(actor);
        var y = writable(year);
        if (today().isBefore(y.ends())) throw error(HttpStatus.CONFLICT,"YEAR_NOT_ENDED","Năm học chưa kết thúc.");
        var rules = grading.activeOn(y.ends()).promotion();
        int created = store.sql().update("""
                INSERT INTO retest_cases(academic_year_id,student_id,class_id,original_learning,original_conduct,
                    original_promotion,absence_sessions,requires_training)
                SELECT r.academic_year_id,r.student_id,r.class_id,r.learning_result,r.conduct_result,r.promotion_status,
                  r.excused_absences+r.unexcused_absences,r.conduct_result='CHUA_DAT'
                FROM student_year_results r JOIN enrollments e ON e.academic_year_id=r.academic_year_id
                     AND e.student_id=r.student_id AND e.class_id=r.class_id
                WHERE r.academic_year_id=? AND r.locked_at IS NOT NULL
                  AND e.status IN ('STUDYING','GRADUATED') AND r.promotion_status IN ('KIEM_TRA_LAI','REN_LUYEN_HE')
                  AND (r.learning_result='CHUA_DAT' OR r.conduct_result='CHUA_DAT')
                  AND r.excused_absences+r.unexcused_absences<=?
                ON CONFLICT DO NOTHING
                """,year,rules.maxAbsences());
        store.sql().update("""
                INSERT INTO retest_subjects(academic_year_id,student_id,subject_id,original_score,original_comment)
                SELECT a.academic_year_id,a.student_id,a.subject_id,a.avg_score,a.comment_value
                FROM subject_year_results a JOIN retest_cases k USING(academic_year_id,student_id)
                WHERE a.academic_year_id=? AND k.status='PENDING' AND k.original_learning='CHUA_DAT'
                    AND a.is_complete AND a.subject_id<>'CHUYEN_DE' AND (a.avg_score<5 OR a.comment_value='CHUA_DAT')
                ON CONFLICT DO NOTHING
                """,year);
        int total = store.sql().queryForObject("SELECT count(*)::int FROM retest_cases WHERE academic_year_id=?",Integer.class,year);
        return new Counts(created,total-created);
    }

    @Transactional
    Case setSchedule(long year,long pupil,String subjectId,ScheduleInput input,UserPrincipal actor) {
        access.manage(actor);
        var y = writable(year);
        var k = editable(year,pupil,input.version());
        var subject = store.subject(year,pupil,subjectId);
        if (subject.score()!=null || subject.commentResult()!=null) {
            throw error(HttpStatus.CONFLICT,"SUBJECT_ALREADY_EVALUATED","Môn đã có kết quả, không thể đổi lịch.");
        }
        String location = text(input.location(),160,true);
        if (input.startsAt()==null || !input.startsAt().atZoneSameInstant(ExcelStyleKit.VN_ZONE).toLocalDate().isAfter(y.ends())
                || input.startsAt().atZoneSameInstant(ExcelStyleKit.VN_ZONE).toLocalDate().isAfter(y.ends().plusMonths(5))) {
            throw error(HttpStatus.BAD_REQUEST,"INVALID_RETEST_DATE","Lịch kiểm tra lại phải nằm sau khi kết thúc năm học.");
        }
        store.sql().update("""
                UPDATE retest_subjects SET starts_at=?,location=?
                WHERE academic_year_id=? AND student_id=? AND subject_id=?
                """,input.startsAt(),location,year,pupil,subjectId);
        return bump(year,k);
    }

    @Transactional
    Case setTraining(long year,long pupil,TrainingInput input,UserPrincipal actor) {
        writable(year);
        var k = store.one(year,pupil,true);
        if (!access.global(actor,"principal") && !access.homeroom(actor,k.classId())) AcademicAccess.denied();
        checkEditable(k,input.version());
        if (!k.training().required()) throw error(HttpStatus.CONFLICT,"SUMMER_TRAINING_NOT_REQUIRED","Hồ sơ không thuộc diện rèn luyện hè.");
        if (!List.of("DAT","CHUA_DAT").contains(Objects.toString(input.result(),""))
                || "DAT".equals(input.result()) && !input.guardianConfirmed()) {
            throw error(HttpStatus.BAD_REQUEST,"INVALID_TRAINING_RESULT",
                    "Mức Đạt cần có xác nhận của cha mẹ học sinh về quá trình rèn luyện.");
        }
        if (UNMET.equals(input.result()) && store.subjects(year,pupil).stream()
                .anyMatch(s -> s.score()!=null || s.commentResult()!=null)) {
            throw error(HttpStatus.CONFLICT,"RETEST_RESULTS_PRESENT","Đã có điểm kiểm tra lại sau khi rèn luyện đạt.");
        }
        store.sql().update("""
                UPDATE retest_cases SET training_result=?,training_notes=?,guardian_confirmed=?,training_by=?,training_at=now()
                WHERE academic_year_id=? AND student_id=?
                """,input.result(),text(input.notes(),1000,true),input.guardianConfirmed(),actor.getId(),year,pupil);
        return bump(year,k);
    }

    @Transactional
    Case setResult(long year,long pupil,String subjectId,ResultInput input,UserPrincipal actor) {
        writable(year);
        var k = store.one(year,pupil,true);
        if (!access.global(actor,"principal") && !teaches(actor,year,k.classId(),subjectId)) AcademicAccess.denied();
        checkEditable(k,input.version());
        var s = store.subject(year,pupil,subjectId);
        boolean scoreMode = "SCORE".equals(s.evaluationMode());
        if (scoreMode && (!score(input.score()) || input.commentResult()!=null)
                || !scoreMode && (input.score()!=null || !List.of("DAT","CHUA_DAT").contains(Objects.toString(input.commentResult(),"")))) {
            throw error(HttpStatus.BAD_REQUEST,"INVALID_RETEST_RESULT","Điểm hoặc mức nhận xét không đúng chế độ đánh giá của môn.");
        }
        if (k.training().required() && !"DAT".equals(k.training().result())) {
            throw error(HttpStatus.CONFLICT,"TRAINING_NOT_PASSED","Học sinh cần rèn luyện đạt trước khi được đánh giá lại môn.");
        }
        if (s.startsAt()==null || s.startsAt().isAfter(OffsetDateTime.now())) {
            throw error(HttpStatus.CONFLICT,"RETEST_NOT_HELD","Cần lịch kiểm tra lại đã diễn ra trước khi nhập kết quả.");
        }
        store.sql().update("""
                UPDATE retest_subjects SET score=?,comment_result=?,notes=?,evaluated_by=?,evaluated_at=now()
                WHERE academic_year_id=? AND student_id=? AND subject_id=?
                """,input.score(),input.commentResult(),text(input.notes(),1000,false),actor.getId(),year,pupil,subjectId);
        return bump(year,k);
    }

    Preview preview(long year,long pupil,Long version,UserPrincipal actor) {
        access.manage(actor);
        var y = store.year(year);
        var k = store.details(year,store.one(year,pupil,false));
        checkEditable(k,version);
        return evaluate(y,k,false).preview();
    }

    @Transactional
    Case finalizeReview(long year,long pupil,FinalizeInput input,UserPrincipal actor) {
        if (!access.global(actor,"principal")) AcademicAccess.denied();
        var y = writable(year);
        var k = store.details(year,store.one(year,pupil,true));
        if ("FINALIZED".equals(k.status()) && input.version()!=null
                && (k.version()==input.version() || k.version()==input.version()+1)) return k;
        checkEditable(k,input.version());
        String reason = text(input.reason(),1000,true);
        var calculation = evaluate(y,k,true);
        var preview = calculation.preview();
        if (!preview.canFinalize()) throw error(HttpStatus.CONFLICT,"RETEST_REVIEW_BLOCKED",String.join(" ",preview.blockers()));

        String before = store.snapshot(year,pupil);
        for (var s : k.subjects()) {
            if (s.score()==null && s.commentResult()==null) continue;
            store.sql().update("""
                    UPDATE subject_year_results SET avg_score=?,comment_value=?
                    WHERE academic_year_id=? AND student_id=? AND subject_id=?
                    """,s.score(),s.commentResult(),year,pupil,s.subjectId());
        }
        store.sql().update("""
                UPDATE student_year_results SET learning_result=?,conduct_result=?,promotion_status=?,title=?
                WHERE academic_year_id=? AND student_id=?
                """,preview.learningResult(),preview.conductResult(),preview.outcome(),calculation.award(),year,pupil);
        int revision = store.sql().queryForObject("""
                SELECT coalesce(max(revision),0)+1 FROM transcript_signoffs WHERE academic_year_id=? AND student_id=?
                """,Integer.class,year,pupil);
        store.sql().update("""
                INSERT INTO transcript_signoffs(student_id,academic_year_id,revision) VALUES (?,?,?)
                """,pupil,year,revision);
        store.sql().update("""
                INSERT INTO retest_revisions(academic_year_id,student_id,revision,case_version,before_snapshot,
                    after_snapshot,outcome,reason,reviewed_by)
                VALUES (?,?,?,?,CAST(? AS jsonb),CAST(? AS jsonb),?,?,?)
                """,year,pupil,revision,k.version(),before,store.snapshot(year,pupil),preview.outcome(),reason,actor.getId());
        store.sql().update("""
                UPDATE retest_cases SET status='FINALIZED',version=version+1 WHERE academic_year_id=? AND student_id=?
                """,year,pupil);
        return store.details(year,store.one(year,pupil,false));
    }

    private record Calculation(Preview preview,String award) {}

    private Calculation evaluate(RetestStore.Year year,Case k,boolean locking) {
        var blockers = new ArrayList<String>();
        if (year.closed()) blockers.add("Năm học đã đóng.");
        if (k.training().required() && k.training().result()==null) blockers.add("Chưa đánh giá rèn luyện hè.");
        var annual = store.annual(year.id(),k.studentId(),locking);
        if (annual==null || !annual.locked() || annual.classId()!=k.classId()
                || annual.excused()==null || annual.unexcused()==null
                || annual.excused()+annual.unexcused()!=k.absenceSessions()
                || !Objects.equals(annual.learning(),k.originalLearningResult())
                || !Objects.equals(annual.conduct(),k.originalConductResult())
                || !Objects.equals(annual.promotion(),k.originalPromotionStatus())) {
            blockers.add("Tổng kết gốc chưa khóa hoặc đã thay đổi kể từ lúc lập hồ sơ.");
        }
        var scores = store.annualSubjects(year.id(),k.studentId(),locking).stream()
                .collect(Collectors.toMap(RetestStore.AnnualSubject::subjectId,RetestStore.AnnualSubject::result,
                        (first,second) -> first,java.util.LinkedHashMap::new));
        for (var sub : k.subjects()) {
            var old = scores.get(sub.subjectId());
            if (old==null || !old.complete() || !sameScore(sub.originalScore(),old.average())
                    || !Objects.equals(sub.originalComment(),name(old.comment()))) {
                blockers.add("Kết quả cả năm của môn "+sub.subjectName()+" đã thay đổi.");
                continue;
            }
            if (sub.score()!=null || sub.commentResult()!=null) {
                scores.put(sub.subjectId(),new Result(sub.score(),sub.commentResult()==null ? null
                        : Comment.valueOf(sub.commentResult()),true));
            }
        }
        Level conduct = Level.valueOf(k.originalConductResult());
        if ("DAT".equals(k.training().result())) conduct=Level.DAT;
        var rules = grading.activeOn(year.ends());
        var list = List.copyOf(scores.values());
        Level learning = Tt22Calculator.learning(list,rules.learning());
        if (learning==null) blockers.add("Dữ liệu kết quả môn chưa đủ để xét lại.");
        String result = learning==null ? null : Tt22Calculator.promotion(learning,conduct,k.absenceSessions(),rules.promotion())
                == Promotion.LEN_LOP ? "LEN_LOP" : "O_LAI";
        var award = Tt22Calculator.award(learning,conduct,list,rules.awards());
        return new Calculation(new Preview(k.version(),blockers.isEmpty(),blockers,name(learning),name(conduct),
                k.absenceSessions(),result),name(award));
    }

    private RetestStore.Year writable(long year) {
        store.sql().query("SELECT pg_advisory_xact_lock(96125010)",r -> null);
        var y = store.year(year);
        if (y.closed()) throw error(HttpStatus.CONFLICT,"YEAR_CLOSED","Năm học đã kết chuyển và chỉ đọc.");
        return y;
    }

    private Case editable(long year,long pupil,Long version) {
        var k=store.one(year,pupil,true);
        checkEditable(k,version);
        return k;
    }

    private static void checkEditable(Case k,Long version) {
        if (version==null || version!=k.version()) {
            throw error(HttpStatus.CONFLICT,"STALE_VERSION","Hồ sơ đã thay đổi. Tải lại để tiếp tục.");
        }
        if (!"PENDING".equals(k.status())) throw error(HttpStatus.CONFLICT,"RETEST_FINALIZED","Hồ sơ đã được xét lại.");
    }

    private Case bump(long year,Case k) {
        store.sql().update("""
                UPDATE retest_cases SET version=version+1 WHERE academic_year_id=? AND student_id=?
                """,year,k.studentId());
        return store.details(year,store.one(year,k.studentId(),false));
    }

    private void requireRead(Case k,UserPrincipal actor) {
        if (!access.schoolReader(actor) && !access.homeroom(actor,k.classId())
                && !access.personalStudents(actor).contains(k.studentId())) AcademicAccess.denied();
    }

    private boolean teaches(UserPrincipal actor,long year,long cls,String subject) {
        if (!access.role(actor,"teacher","gv_bomon")) return false;
        return store.sql().queryForList("SELECT id FROM terms WHERE academic_year_id=?",Long.class,year)
                .stream().anyMatch(term -> access.teaches(actor,cls,subject,term));
    }

    private static boolean score(BigDecimal v) {
        return v!=null && v.signum()>=0 && v.compareTo(BigDecimal.TEN)<=0 && v.stripTrailingZeros().scale()<=1;
    }

    private static boolean sameScore(BigDecimal a,BigDecimal b) { return a==null || b==null ? a==b : a.compareTo(b)==0; }
    private static String name(Enum<?> v) { return v==null ? null : v.name(); }
    private static LocalDate today() { return LocalDate.now(ExcelStyleKit.VN_ZONE); }
    private static String text(String raw,int max,boolean mandatory) {
        String v = raw==null || raw.isBlank() ? null : raw.strip();
        if (v==null ? mandatory : v.length()>max) {
            throw error(HttpStatus.BAD_REQUEST,"INVALID_TEXT","Thiếu nội dung hoặc nội dung vượt quá độ dài cho phép.");
        }
        return v;
    }
}
