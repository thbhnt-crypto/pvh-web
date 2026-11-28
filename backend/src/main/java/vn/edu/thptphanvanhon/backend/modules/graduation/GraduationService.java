package vn.edu.thptphanvanhon.backend.modules.graduation;

import lombok.RequiredArgsConstructor;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import static vn.edu.thptphanvanhon.backend.modules.graduation.GraduationDtos.*;
import static vn.edu.thptphanvanhon.backend.modules.graduation.GraduationStore.*;
import static vn.edu.thptphanvanhon.backend.modules.graduation.GraduationRules.REQUIRED;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class GraduationService {
    private static final Set<String> PASSING_LEVELS = Set.of("DAT","KHA","TOT");
    private static final Set<String> CANDIDATE_STATES = Set.of("NOT_REGISTERED","REGISTERED","VERIFIED","RESULT_RECORDED","DECIDED");

    private final GraduationStore store;
    private final AcademicAccess access;

    List<Exam> exams(Long year, UserPrincipal actor) {
        access.manage(actor);
        return store.exams(year).stream().map(ExamRow::dto).toList();
    }

    List<MyRegistration> mine(UserPrincipal actor) {
        if (!access.role(actor,"student")) AcademicAccess.denied();
        return store.studentExams(actor.getId()).stream()
                .map(e -> new MyRegistration(e.dto(),dto(e,store.one(e.id(),actor.getId(),false)))).toList();
    }

    @Transactional
    Exam create(ExamInput input, UserPrincipal actor) {
        requireBoard(actor);
        String name = text(input.name(),100);
        if (input.yearId()==null || input.registrationOpens()==null || input.registrationCloses()==null
                || input.examDate()==null || input.registrationOpens().isAfter(input.registrationCloses())
                || !input.registrationCloses().isBefore(input.examDate())
                || input.technologyTrack()!=null && !Set.of("CONG_NGHE_CN","CONG_NGHE_NN").contains(input.technologyTrack())) {
            throw invalid("INVALID_EXAM","Kiểm tra thời hạn đăng ký, ngày thi và định hướng môn Công nghệ.");
        }
        lockYearOperations();
        var year = store.sql().query("""
                SELECT y.start_date,y.end_date,EXISTS(SELECT FROM year_rollover_closed_years z WHERE z.academic_year_id=y.id)
                FROM academic_years y WHERE y.id=? FOR SHARE OF y
                """,(r,n) -> new AcademicCalendar(r.getObject(1,LocalDate.class),r.getObject(2,LocalDate.class),r.getBoolean(3)),
                input.yearId()).stream().findFirst().orElseThrow(() ->
                error(HttpStatus.NOT_FOUND,"YEAR_NOT_FOUND","Không tìm thấy năm học."));
        if (year.closed()) throw closed();
        if (input.registrationOpens().isBefore(year.start()) || input.examDate().getYear()!=year.end().getYear()) {
            throw invalid("INVALID_EXAM_DATE","Thời hạn và ngày thi phải thuộc khóa lớp 12 của năm học.");
        }
        var inserted = store.sql().query("""
                INSERT INTO graduation_exams(academic_year_id,name,registration_opens,registration_closes,exam_date,
                    technology_track,created_by) VALUES (?,?,?,?,?,?,?)
                ON CONFLICT(academic_year_id) DO NOTHING RETURNING id
                """,(r,n) -> r.getLong(1),input.yearId(),name,input.registrationOpens(),input.registrationCloses(),
                input.examDate(),input.technologyTrack(),actor.getId());
        if (inserted.isEmpty()) throw conflict("EXAM_ALREADY_EXISTS","Năm học đã có kỳ thi tốt nghiệp.");
        return store.exam(inserted.getFirst()).dto();
    }

    private record AcademicCalendar(LocalDate start,LocalDate end,boolean closed) {}

    @Transactional
    Counts generate(long id, UserPrincipal actor) {
        access.manage(actor);
        var exam = writable(id);
        int created = store.sql().update("""
                INSERT INTO graduation_candidates(exam_id,academic_year_id,student_id,class_id)
                SELECT ?,e.academic_year_id,e.student_id,e.class_id FROM enrollments e JOIN classes c ON c.id=e.class_id
                WHERE e.academic_year_id=? AND c.grade_level=12 AND e.status IN ('STUDYING','GRADUATED')
                ON CONFLICT(exam_id,student_id) DO NOTHING
                """,id,exam.year());
        int total = store.sql().queryForObject("""
                SELECT count(*)::int FROM graduation_candidates g JOIN enrollments e ON e.academic_year_id=g.academic_year_id
                    AND e.student_id=g.student_id
                JOIN classes c ON c.id=e.class_id AND c.grade_level=12
                WHERE g.exam_id=? AND e.status IN ('STUDYING','GRADUATED')
                """,Integer.class,id);
        return new Counts(created,total-created);
    }

    List<Candidate> candidates(long id, Long cls, String status, UserPrincipal actor) {
        var exam = store.exam(id);
        if (!access.schoolReader(actor) && !access.role(actor,"gv_chunhiem")) AcademicAccess.denied();
        if (cls!=null && !access.schoolReader(actor) && !access.homeroom(actor,cls)) AcademicAccess.denied();
        if (status!=null && !CANDIDATE_STATES.contains(status)) {
            throw invalid("INVALID_CANDIDATE_STATE","Trạng thái hồ sơ không hợp lệ.");
        }
        return store.candidates(id,cls,status).stream().filter(c -> access.schoolReader(actor)
                || access.homeroom(actor,c.classId())).map(c -> dto(exam,c)).toList();
    }

    Candidate detail(long id,long student,UserPrincipal actor) {
        var exam = store.exam(id);
        var c = store.one(id,student,false);
        if (!access.schoolReader(actor) && !isStudent(actor,student) && !access.homeroom(actor,c.classId())) {
            AcademicAccess.denied();
        }
        return dto(exam,c);
    }

    @Transactional
    Candidate register(long id,long student,RegisterInput input,UserPrincipal actor) {
        if (!access.schoolReader(actor) && !isStudent(actor,student)) AcademicAccess.denied();
        var exam = writable(id);
        var c = store.one(id,student,true);
        version(c,input.version());
        var today = today();
        if (today.isBefore(exam.opens()) || today.isAfter(exam.closes())) {
            throw conflict("REGISTRATION_CLOSED","Kỳ thi chưa mở hoặc đã hết hạn đăng ký.");
        }
        if (!Set.of("NOT_REGISTERED","REGISTERED").contains(c.status())) {
            throw conflict("REGISTRATION_LOCKED","Hồ sơ đã xác nhận, cần giáo vụ xử lý trước khi đổi môn.");
        }
        if (!GraduationRules.validElectives(input.electiveSubjects(),offered(exam,c))) {
            throw invalid("INVALID_ELECTIVES","Chọn hai môn tự chọn khác nhau thuộc danh mục được phép, tối đa một ngoại ngữ.");
        }
        store.sql().update("""
                UPDATE graduation_candidates SET elective_first=?,elective_second=?,status='REGISTERED',version=version+1
                WHERE exam_id=? AND student_id=?
                """,input.electiveSubjects().getFirst(),input.electiveSubjects().getLast(),id,student);
        return dto(exam,store.one(id,student,false));
    }

    @Transactional
    Candidate verify(long id,long student,VerifyInput input,UserPrincipal actor) {
        access.manage(actor);
        var exam = writable(id);
        var c = store.one(id,student,true);
        version(c,input.version());
        if (!Set.of("REGISTERED","VERIFIED").contains(c.status()) || !today().isBefore(exam.examDate())) {
            throw conflict("VERIFICATION_LOCKED","Chỉ xác nhận hồ sơ đã đăng ký trước ngày thi.");
        }
        if (!GraduationRules.validElectives(c.electives(),offered(exam,c))) {
            throw conflict("INVALID_ELECTIVES","Môn đã đăng ký không còn khớp chương trình lớp 12.");
        }
        var docs = input.documents();
        if (docs==null || !docs.application() || !docs.photo() || !docs.identity()
                || c.identity()==null || c.identity().isBlank()) {
            throw invalid("INCOMPLETE_DOCUMENTS","Cần phiếu đăng ký, ảnh và thông tin định danh đã đối chiếu.");
        }
        BigDecimal priority = Objects.requireNonNullElse(input.priorityPoints(), BigDecimal.ZERO);
        BigDecimal incentive = Objects.requireNonNullElse(input.incentivePoints(),BigDecimal.ZERO);
        if (!GraduationRules.priority(priority) || !GraduationRules.incentive(incentive)
                || (priority.signum()>0 || incentive.signum()>0) && !docs.awardsEvidence()) {
            throw invalid("INVALID_ADDITIONAL_POINTS","Điểm ưu tiên, khuyến khích phải đúng mức quy định và có minh chứng.");
        }
        store.sql().update("""
                UPDATE graduation_candidates SET has_application=?,has_photo=?,identity_verified=?,awards_evidence=?,
                    priority_points=?,incentive_points=?,verified_at=now(),reviewed_by=?,status='VERIFIED',version=version+1
                WHERE exam_id=? AND student_id=?
                """,docs.application(),docs.photo(),docs.identity(),docs.awardsEvidence(),priority,incentive,actor.getId(),id,student);
        return dto(exam,store.one(id,student,false));
    }

    ResponseEntity<byte[]> export(long id,UserPrincipal actor) {
        access.manage(actor);
        var exam = store.exam(id);
        try (var workbook = new XSSFWorkbook()) {
            var styles = ExcelStyleKit.createStyles(workbook);
            var sheet = workbook.createSheet("Danh sách dự thi");
            var headers = List.of("Lớp","Mã học sinh","Họ và tên","Ngày sinh","Định danh","Môn bắt buộc 1",
                    "Môn bắt buộc 2","Môn tự chọn 1","Môn tự chọn 2","Nhãn dữ liệu");
            var header = sheet.createRow(0);
            for (int i=0;i<headers.size();i++) {
                ExcelStyleKit.setText(header,i,headers.get(i),styles.tableHeader());
                sheet.setColumnWidth(i,(i==2 ? 34 : 22)*256);
            }
            sheet.createFreezePane(0,1);
            int rowIndex=1;
            for (var c : store.candidates(id,null,null)) {
                if (!Set.of("VERIFIED","RESULT_RECORDED","DECIDED").contains(c.status())
                        || !eligibility(exam,c).eligible() || !GraduationRules.validElectives(c.electives(),offered(exam,c))) continue;
                var values = List.of(c.className(),c.studentCode(),c.fullName(),c.birth().toString(),
                        Objects.toString(c.identity(),""),"Toán","Ngữ văn",GraduationRules.OPTIONS.get(c.electives().getFirst()),
                        GraduationRules.OPTIONS.get(c.electives().getLast()),exam.demo() ? "Mô phỏng" : "");
                var row=sheet.createRow(rowIndex++);
                for(int i=0;i<values.size();i++) ExcelStyleKit.setText(row,i,values.get(i),styles.leftText());
            }
            return ExcelStyleKit.toXlsxResponse(workbook,"danh-sach-du-thi-tot-nghiep-"+exam.examDate().getYear());
        } catch (IOException e) {
            throw error(HttpStatus.INTERNAL_SERVER_ERROR,"EXCEL_EXPORT_FAILED","Không thể xuất danh sách dự thi.");
        }
    }

    @Transactional
    Candidate result(long id,long student,ResultInput input,UserPrincipal actor) {
        access.manage(actor);
        var exam = writable(id);
        var c = store.one(id,student,true);
        version(c,input.version());
        if (today().isBefore(exam.examDate()) || !Set.of("VERIFIED","RESULT_RECORDED").contains(c.status())) {
            throw conflict("RESULT_NOT_EDITABLE","Chỉ nhập điểm sau khi hồ sơ đã xác nhận và kỳ thi đã đến ngày tổ chức.");
        }
        var eligibility = eligibility(exam,c);
        if (!eligibility.eligible()) {
            throw conflict("CANDIDATE_INELIGIBLE","Học sinh chưa đủ điều kiện học vụ để nhập kết quả thi.");
        }
        if (!GraduationRules.validElectives(c.electives(),offered(exam,c))) {
            throw conflict("INVALID_ELECTIVES","Môn đã đăng ký không còn khớp chương trình lớp 12.");
        }
        String examNumber=text(input.examNumber(),32);
        if (!examNumber.matches("[A-Za-z0-9_-]+")) {
            throw invalid("INVALID_EXAM_NUMBER","Số báo danh chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.");
        }
        examNumber=examNumber.toUpperCase(java.util.Locale.ROOT);
        Set<String> expected = new HashSet<>(REQUIRED);
        expected.addAll(c.electives());
        var scores = validateScores(input.scores(),expected,input.absent(),input.cancelled());
        GraduationRules.Calculation computed = input.absent() || input.cancelled() ? null
                : GraduationRules.calculate(scores,eligibility.yearAverages(),c.priority(),c.incentive());
        try {
            store.sql().update("""
                    UPDATE graduation_candidates SET exam_number=?,exam_scores=CAST(? AS jsonb),absent=?,cancelled=?,
                        exam_average=?,school_average=?,graduation_score=?,recommended_graduated=?,result_at=now(),
                        reviewed_by=?,status='RESULT_RECORDED',version=version+1 WHERE exam_id=? AND student_id=?
                    """,examNumber,store.scoresJson(scores),input.absent(),input.cancelled(),
                    computed==null ? null : computed.examAverage(),computed==null ? null : computed.schoolAverage(),
                    computed==null ? null : computed.graduationScore(),computed!=null && computed.pass(),actor.getId(),id,student);
        } catch (DuplicateKeyException duplicate) {
            throw conflict("DUPLICATE_EXAM_NUMBER","Số báo danh đã thuộc hồ sơ khác của kỳ thi.");
        }
        return dto(exam,store.one(id,student,false));
    }

    private static List<Score> validateScores(List<Score> scores,Set<String> expected,boolean absent,boolean cancelled) {
        if (absent && cancelled) throw invalid("INVALID_RESULT","Hồ sơ vắng thi và hồ sơ hủy kết quả phải được phân biệt.");
        var submitted = scores==null ? List.<Score>of() : scores;
        Set<String> seen=new HashSet<>();
        if (submitted.size()>expected.size() || !absent && !cancelled && submitted.size()!=expected.size()) {
            throw invalid("INVALID_EXAM_SCORES","Cần điểm của các môn thi đã đăng ký.");
        }
        for (var row : submitted) {
            if (row==null || !expected.contains(row.subjectId()) || !seen.add(row.subjectId())
                    || row.score()==null || row.score().signum()<0 || row.score().compareTo(BigDecimal.TEN)>0
                    || row.score().stripTrailingZeros().scale()>2) {
                throw invalid("INVALID_EXAM_SCORES","Môn thi hoặc điểm thi không hợp lệ.");
            }
        }
        return submitted.stream().sorted(Comparator.comparing(Score::subjectId)).toList();
    }

    @Transactional
    int decide(long id,Decisions input,UserPrincipal actor) {
        requireBoard(actor);
        var exam = writable(id);
        String reference = text(input.decisionReference(),120);
        if (input.decisionDate()==null || input.decisionDate().isBefore(exam.examDate())
                || input.decisionDate().isAfter(today()) || input.candidates()==null || input.candidates().isEmpty()
                || input.candidates().size()>1000) {
            throw invalid("INVALID_GRADUATION_DECISION","Kiểm tra ngày quyết định và danh sách học sinh.");
        }
        var seen = new HashSet<Long>();
        int recorded = 0;
        for (var item : input.candidates()) {
            if (item==null || item.studentId()<=0 || item.graduated()==null || !seen.add(item.studentId())) {
                throw invalid("INVALID_GRADUATION_DECISION","Danh sách quyết định có học sinh bị trùng hoặc thiếu kết luận.");
            }
            var c = store.one(id,item.studentId(),true);
            if (sameDecision(c,item,reference,input.decisionDate())) {
                recorded++;
                continue;
            }
            version(c,item.version());
            if (!"RESULT_RECORDED".equals(c.status()) || c.result()==null) {
                throw conflict("DECISION_NOT_EDITABLE","Chỉ ghi nhận quyết định cho hồ sơ đã có kết quả thi.");
            }
            var eligibility = eligibility(exam,c);
            if (!eligibility.eligible()) {
                throw conflict("CANDIDATE_INELIGIBLE","Học vụ đã thay đổi. Kiểm tra điều kiện dự thi trước khi ghi nhận.");
            }
            if (!c.result().absent() && !c.result().cancelled()) {
                var recalculated = GraduationRules.calculate(c.result().scores(),eligibility.yearAverages(),c.priority(),c.incentive());
                if (recalculated.graduationScore().compareTo(c.result().graduationScore())!=0
                        || recalculated.pass()!=Boolean.TRUE.equals(c.result().recommendedGraduated())) {
                    throw conflict("STALE_EXAM_RESULT","Học bạ đã thay đổi. Tính lại kết quả trước khi ghi nhận quyết định.");
                }
            }
            if (!item.graduated().equals(c.result().recommendedGraduated())) {
                throw conflict("DECISION_RESULT_MISMATCH","Quyết định không khớp kết quả của luồng dự thi thông thường.");
            }
            var referenceMatches = store.sql().query("""
                    INSERT INTO year_rollover_graduations(academic_year_id,student_id,graduated,decision_reference,recorded_by)
                    VALUES (?,?,?,?,?)
                    ON CONFLICT(academic_year_id,student_id) DO UPDATE SET decision_reference=excluded.decision_reference
                    WHERE year_rollover_graduations.graduated=excluded.graduated
                      AND year_rollover_graduations.decision_reference=excluded.decision_reference
                    RETURNING student_id
                    """,(r,n) -> r.getLong(1),exam.year(),c.studentId(),item.graduated(),reference,actor.getId());
            if (referenceMatches.isEmpty()) throw conflict("ROLLOVER_DECISION_CONFLICT","Đã có quyết định khác trong dữ liệu kết chuyển.");
            store.sql().update("""
                    UPDATE graduation_candidates SET decision_reference=?,decision_date=?,decided_at=now(),reviewed_by=?,
                        status='DECIDED',version=version+1 WHERE exam_id=? AND student_id=?
                    """,reference,input.decisionDate(),actor.getId(),id,c.studentId());
            recorded++;
        }
        return recorded;
    }

    private static boolean sameDecision(CandidateRow c,DecisionInput item,String reference,LocalDate date) {
        return c.decision()!=null && c.decision().graduated()==item.graduated()
                && c.decision().decisionReference().equals(reference) && c.decision().decisionDate().equals(date)
                && item.version()!=null && (item.version()==c.version() || item.version()==c.version()-1);
    }

    String certificate(long id,long student,UserPrincipal actor) {
        if (!access.schoolReader(actor) && !isStudent(actor,student)) AcademicAccess.denied();
        var exam = store.exam(id);
        var c = store.one(id,student,false);
        if (c.decision()==null || !c.decision().graduated()) {
            throw conflict("CERTIFICATE_NOT_AVAILABLE","Chưa có quyết định công nhận tốt nghiệp cho học sinh.");
        }
        return """
                <!doctype html>
                <html lang="vi">
                <head>
                  <meta charset="utf-8">
                  <title>Giấy chứng nhận tốt nghiệp THPT tạm thời</title>
                  <style>
                    body { font-family: "Times New Roman", serif; line-height: 1.5; margin: 2cm auto; max-width: 17cm; }
                    header, h1, .notice { text-align: center; }
                    header p { margin: 0; }
                    h1 { font-size: 21pt; }
                    footer { margin-top: 2em; text-align: right; }
                    @page { size: A4; margin: 2cm; }
                    @media print { body { margin: 0; } }
                  </style>
                </head>
                <body>
                  <header>
                    <p>TRƯỜNG THPT PHAN VĂN HỚN</p>
                    <p>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                    <p>Độc lập – Tự do – Hạnh phúc</p>
                  </header>
                  <p class="notice"><strong>%s</strong></p>
                  <h1>Giấy chứng nhận tốt nghiệp THPT tạm thời</h1>
                  <p>Họ và tên học sinh <strong>%s</strong></p>
                  <p>Ngày sinh %s · Mã học sinh %s · Lớp %s</p>
                  <p>Đã được công nhận tốt nghiệp THPT trong kỳ thi %s.</p>
                  <p>Căn cứ quyết định số %s ngày %s.</p>
                  <footer><strong>Hiệu trưởng</strong><br>Phần xác nhận của cơ sở giáo dục</footer>
                </body>
                </html>
                """.formatted(exam.demo() ? "BẢN MÔ PHỎNG — KHÔNG CÓ GIÁ TRỊ PHÁP LÝ" : "BẢN IN CHỜ XÁC NHẬN",
                html(c.fullName()),c.birth(),html(c.studentCode()),html(c.className()),html(exam.name()),
                html(c.decision().decisionReference()),c.decision().decisionDate());
    }

    private Candidate dto(ExamRow exam,CandidateRow c) {
        return new Candidate(c.studentId(),c.studentCode(),c.fullName(),c.classId(),c.className(),c.status(),
                GraduationRules.label(c.status()),c.version(),c.electives(),REQUIRED,offered(exam,c),c.documents(),
                c.priority(),c.incentive(),eligibility(exam,c),c.result(),c.decision());
    }

    private List<ExamSubject> offered(ExamRow exam,CandidateRow c) {
        return GraduationRules.electives(store.taught(exam,c),exam.technologyTrack());
    }

    private Eligibility eligibility(ExamRow exam,CandidateRow c) {
        var rows = store.academics(exam,c.studentId());
        var senior = rows.stream().filter(y -> y.grade()==12).findFirst().orElse(null);
        var blockers = new ArrayList<String>();
        boolean pending=false;
        for (int grade=10;grade<=12;grade++) {
            int gradeLevel=grade;
            var y=rows.stream().filter(r -> r.grade()==gradeLevel).findFirst().orElse(null);
            if (y==null || !y.locked() || !y.signed() || y.average()==null) {
                blockers.add("Thiếu học bạ đã chốt và ký của lớp "+gradeLevel+".");
                pending=true;
            } else if (gradeLevel<12 && !"LEN_LOP".equals(y.promotion())) {
                blockers.add("Kết quả học bạ lớp "+gradeLevel+" chưa đạt điều kiện lên lớp.");
            }
        }
        if (senior==null || !senior.locked() || senior.learning()==null || senior.conduct()==null
                || senior.absences()==null || senior.promotion()==null) {
            blockers.add("Chưa đủ tổng kết học tập, rèn luyện và chuyên cần lớp 12.");
            pending=true;
        } else {
            if (!PASSING_LEVELS.contains(senior.learning()) || !PASSING_LEVELS.contains(senior.conduct())
                    || !"LEN_LOP".equals(senior.promotion())) {
                blockers.add("Chưa đủ điều kiện hoàn thành chương trình giáo dục phổ thông.");
            }
            if (senior.absences()>45) blockers.add("Nghỉ học quá 45 buổi trong năm lớp 12.");
        }
        var averages=rows.stream().map(y -> new YearAverage(y.grade(),y.average(),y.signed(),y.source(),
                switch (y.source()) {
                    case "DEMO_ARCHIVE" -> "Minh họa — dữ liệu trước năm seed";
                    case "RETEST_REVISION" -> "Học bạ sau xét lại";
                    default -> "Học bạ";
                })).toList();
        return new Eligibility(blockers.isEmpty(),pending,List.copyOf(blockers),senior==null ? null : senior.learning(),
                senior==null ? null : senior.conduct(),senior==null ? null : senior.absences(),averages);
    }

    private ExamRow writable(long id) {
        lockYearOperations();
        var exam=store.exam(id);
        if (exam.closed()) throw closed();
        return exam;
    }

    private void lockYearOperations() {
        store.sql().query("SELECT pg_advisory_xact_lock(96125010)",r -> null);
    }

    private void requireBoard(UserPrincipal actor) {
        if (!access.global(actor,"principal")) AcademicAccess.denied();
    }

    private boolean isStudent(UserPrincipal actor,long student) {
        return Objects.equals(actor.getId(),student) && access.role(actor,"student");
    }

    private static void version(CandidateRow c,Long supplied) {
        if (supplied==null || supplied!=c.version()) {
            throw conflict("STALE_VERSION","Hồ sơ đã thay đổi. Tải lại để tiếp tục.");
        }
    }

    private static String text(String value,int maxLength) {
        if (value==null || value.isBlank() || value.strip().length()>maxLength) {
            throw invalid("INVALID_TEXT","Nội dung bắt buộc bị thiếu hoặc vượt quá độ dài cho phép.");
        }
        return value.strip();
    }

    private static LocalDate today() { return LocalDate.now(ExcelStyleKit.VN_ZONE); }
    private static String html(String value) { return HtmlUtils.htmlEscape(value); }
    private static AppException invalid(String code,String message) {
        return error(HttpStatus.BAD_REQUEST,code,message);
    }
    private static AppException conflict(String code,String message) {
        return error(HttpStatus.CONFLICT,code,message);
    }
    private static AppException closed() {
        return conflict("YEAR_CLOSED","Năm học đã kết chuyển và chỉ đọc.");
    }
}
