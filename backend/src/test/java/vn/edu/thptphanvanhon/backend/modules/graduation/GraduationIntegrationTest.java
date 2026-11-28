package vn.edu.thptphanvanhon.backend.modules.graduation;

import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
class GraduationIntegrationTest extends AbstractIntegrationTest {
    private static final String EXAM = "/api/v1/graduation/exams/{exam}";
    private static final String CANDIDATE = EXAM + "/candidates/{student}";
    private static final List<String> ELECTIVES = List.of("LY","NHAT");
    private static final List<String> SCORE_SUBJECTS = List.of("TOAN","VAN","ANH","SU","LY","QPAN");
    private static final Map<String,Boolean> PAPERWORK =
            Map.of("application",true,"photo",true,"identity",true,"awardsEvidence",true);

    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void tn01_generatesGrade12CandidatesAndDeterminesEligibilityFromAcademicRecords() throws Exception {
        var school = school();
        var eligible = pupil(school,"Đủ học bạ",school.firstClass(),12,true,true,45);
        var absent = pupil(school,"Nghỉ quá mức",school.firstClass(),12,true,true,46);
        var incomplete = pupil(school,"Chưa ký học bạ",school.firstClass(),12,true,false,0);
        var grade11 = pupil(school,"Học sinh lớp 11",school.lowerClass(),11,true,true,0);

        generate(school).andExpect(jsonPath("$.data.created").value(3));
        generate(school).andExpect(jsonPath("$.data.created").value(0))
                .andExpect(jsonPath("$.data.existing").value(3));
        candidate(school,eligible,school.staff()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.eligibility.eligible").value(true))
                .andExpect(jsonPath("$.data.eligibility.yearAverages[*].gradeLevel",containsInAnyOrder(10,11,12)))
                .andExpect(jsonPath("$.data.eligibility.absenceSessions").value(45));
        candidate(school,absent,school.staff()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.eligibility.eligible").value(false));
        candidate(school,incomplete,school.staff()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.eligibility.eligible").value(false))
                .andExpect(jsonPath("$.data.eligibility.yearAverages[2].signed").value(false));
        candidate(school,grade11,school.staff()).andExpect(status().isNotFound());

        mvc.perform(get(EXAM+"/candidates",school.exam()).with(user(school.homeroom())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(3));
        mvc.perform(get(EXAM+"/candidates",school.exam()).with(user(person("admin","GLOBAL","*","Quản trị"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void tn02_limitsChoicesToDistinctTaughtSubjectsWithForeignLanguageException() throws Exception {
        var school = school();
        var pupil = pupil(school,"Đăng ký môn",school.firstClass(),12,true,true,0);
        var other = pupil(school,"Lớp khác",school.secondClass(),12,true,true,0);
        generate(school);
        candidate(school,pupil,pupil.actor()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.requiredSubjects",containsInAnyOrder("TOAN","VAN")))
                .andExpect(jsonPath("$.data.selectableSubjects[*].code",hasItem("LY")))
                .andExpect(jsonPath("$.data.selectableSubjects[*].code",hasItem("NHAT")))
                .andExpect(jsonPath("$.data.selectableSubjects[*].code",not(hasItem("HOA"))));
        candidate(school,other,school.homeroom()).andExpect(status().isForbidden());
        register(school,pupil,0,ELECTIVES,other.actor()).andExpect(status().isForbidden());
        for (var invalid : List.of(List.of("LY","LY"),List.of("LY","HOA"),List.of("TOAN","LY"),List.of("ANH","NHAT"))) {
            register(school,pupil,0,invalid,pupil.actor()).andExpect(status().isBadRequest());
        }
        register(school,pupil,0,ELECTIVES,pupil.actor()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REGISTERED"))
                .andExpect(jsonPath("$.data.electiveSubjects",containsInAnyOrder("LY","NHAT")));
        register(school,pupil,0,ELECTIVES,pupil.actor()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_VERSION"));
        moveToResults(school);
        register(school,pupil,1,List.of("SU","ANH"),pupil.actor()).andExpect(status().isConflict());
    }

    @Test
    void tn03_verifiesPaperworkSeparatelyAndExportsOnlyEligibleVerifiedCandidates() throws Exception {
        var school = school();
        var ready = pupil(school,"Được xuất",school.firstClass(),12,true,true,0);
        var missing = pupil(school,"Thiếu học bạ",school.firstClass(),12,false,false,0);
        var unverified = pupil(school,"Chưa xác nhận",school.firstClass(),12,true,true,0);
        generate(school);
        register(school,ready,0,ELECTIVES,ready.actor()).andExpect(status().isOk());
        register(school,missing,0,ELECTIVES,missing.actor()).andExpect(status().isOk());
        register(school,unverified,0,ELECTIVES,unverified.actor()).andExpect(status().isOk());
        verify(school,ready,1,BigDecimal.ZERO,BigDecimal.ZERO,ready.actor()).andExpect(status().isForbidden());
        send(post(CANDIDATE+"/verify",school.exam(),ready.id()),school.staff(),
                Map.of("version",1,"documents",Map.of("application",true,"photo",false,"identity",true,"awardsEvidence",false)))
                .andExpect(status().isBadRequest());
        verify(school,ready,1,BigDecimal.ZERO,BigDecimal.ZERO,school.staff()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("VERIFIED"));
        verify(school,missing,1,BigDecimal.ZERO,BigDecimal.ZERO,school.staff()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("VERIFIED"))
                .andExpect(jsonPath("$.data.eligibility.eligible").value(false));

        var response = mvc.perform(get(EXAM+"/export.xlsx",school.exam()).with(user(school.staff())))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andReturn().getResponse();
        try (var workbook = WorkbookFactory.create(new ByteArrayInputStream(response.getContentAsByteArray()))) {
            var values = new ArrayList<String>();
            var formatter = new DataFormatter();
            for (var sheet : workbook) for (var row : sheet) for (var cell : row) values.add(formatter.formatCellValue(cell));
            assertThat(values).contains(ready.code(),ready.identity(),"Được xuất");
            assertThat(values).doesNotContain(missing.code(),unverified.code(),"Thiếu học bạ","Chưa xác nhận");
        }
        mvc.perform(get(EXAM+"/export.xlsx",school.exam()).with(user(ready.actor()))).andExpect(status().isForbidden());
    }

    @Test
    void tn04_calculatesWeightedGraduationAndPersistsExplicitRolloverDecision() throws Exception {
        var school = school();
        var pass = pupil(school,"Đạt kỳ thi",school.firstClass(),12,true,true,0);
        var belowThreshold = pupil(school,"Bài thi điểm liệt",school.firstClass(),12,true,true,0);
        generate(school);

        registerAndVerify(school,pass,new BigDecimal("0.25"),BigDecimal.ONE);
        registerAndVerify(school,belowThreshold,BigDecimal.ZERO,BigDecimal.ZERO);
        examResult(school,pass,2,"TN1101",8,7,9,6).andExpect(status().isConflict());
        moveToResults(school);
        send(put(CANDIDATE+"/result",school.exam(),pass.id()),school.staff(),
                Map.of("version",2,"examNumber","TN1101","scores",List.of(Map.of("subjectId","TOAN","score",8))))
                .andExpect(status().isBadRequest());
        examResult(school,pass,2,"TN1101",8,7,9,6).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.result.examAverage").value(7.5))
                .andExpect(jsonPath("$.data.result.schoolAverage").value(7.33))
                .andExpect(jsonPath("$.data.result.graduationScore").value(7.79))
                .andExpect(jsonPath("$.data.result.recommendedGraduated").value(true));
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM year_rollover_graduations WHERE academic_year_id=? AND student_id=?
                """,Long.class,school.year(),pass.id())).isZero();

        examResult(school,belowThreshold,2,"TN1102",9,9,9,1).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.result.recommendedGraduated").value(false));
        List<Map<String,Object>> entries = List.of(Map.of("studentId",pass.id(),"version",3,"graduated",true),
                Map.of("studentId",belowThreshold.id(),"version",3,"graduated",false));
        decide(school,entries,school.staff()).andExpect(status().isForbidden());
        decide(school,entries,school.leader()).andExpect(status().isOk()).andExpect(jsonPath("$.data.recorded").value(2));
        assertThat(sharedDecision(school,pass)).isTrue();
        assertThat(sharedDecision(school,belowThreshold)).isFalse();
        assertThat(jdbc.queryForObject("SELECT status FROM students WHERE id=?",String.class,pass.id())).isEqualTo("STUDYING");

        LocalDate nextYearStart = school.today();
        var terms = List.of(
                Map.of("name","Học kỳ 1","startDate",nextYearStart,"endDate",nextYearStart.plusMonths(4)),
                Map.of("name","Học kỳ 2","startDate",nextYearStart.plusMonths(4).plusDays(1),"endDate",nextYearStart.plusMonths(9)));
        send(post("/api/v1/rollover/preview"),school.leader(),
                Map.of("sourceYearId",school.year(),"targetYearName","Năm kiểm thử sau kỳ thi",
                        "startDate",nextYearStart,"endDate",nextYearStart.plusMonths(9),"terms",terms))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.counts.graduated").value(1));
    }

    @Test
    void tn05_certificateRequiresRecognitionAndIsVisibleOnlyToAuthorizedUsers() throws Exception {
        var school = school();
        var pass = pupil(school,"Học sinh <script>mẫu</script>",school.firstClass(),12,true,true,0);
        var fail = pupil(school,"Chưa tốt nghiệp",school.firstClass(),12,true,true,0);
        generate(school);
        mvc.perform(get(CANDIDATE+"/certificate.html",school.exam(),pass.id()).with(user(pass.actor())))
                .andExpect(status().isConflict());
        registerAndVerify(school,pass,BigDecimal.ZERO,BigDecimal.ZERO);
        registerAndVerify(school,fail,BigDecimal.ZERO,BigDecimal.ZERO);
        moveToResults(school);
        examResult(school,pass,2,"TN1101",8,7,9,6).andExpect(status().isOk());
        examResult(school,fail,2,"TN1102",2,2,2,2).andExpect(status().isOk());
        decide(school,List.of(Map.of("studentId",pass.id(),"version",3,"graduated",true),
                Map.of("studentId",fail.id(),"version",3,"graduated",false)),school.leader()).andExpect(status().isOk());

        var certificate = mvc.perform(get(CANDIDATE+"/certificate.html",school.exam(),pass.id()).with(user(pass.actor())))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andReturn().getResponse();
        assertThat(certificate.getContentType()).startsWith(MediaType.TEXT_HTML_VALUE);
        assertThat(certificate.getContentAsString()).contains("BẢN MÔ PHỎNG","QĐ-M11-TEST","&lt;script&gt;mẫu&lt;/script&gt;")
                .doesNotContain("<script>mẫu</script>",pass.identity());
        mvc.perform(get(CANDIDATE+"/certificate.html",school.exam(),pass.id()).with(user(fail.actor())))
                .andExpect(status().isForbidden());
        mvc.perform(get(CANDIDATE+"/certificate.html",school.exam(),fail.id()).with(user(fail.actor())))
                .andExpect(status().isConflict());
    }

    private record School(long exam,long year,long year10,long year11,long class10,long class11,long firstClass,
                          long secondClass,long lowerClass,LocalDate today,UserPrincipal leader,UserPrincipal staff,
                          UserPrincipal homeroom) {}
    private record Pupil(UserPrincipal actor,String code,String identity) { long id() { return actor.getId(); } }

    private School school() {
        LocalDate today = LocalDate.now(ExcelStyleKit.VN_ZONE);
        var leader = person("hieu_truong","GLOBAL","*","Hiệu trưởng");
        var staff = person("giao_vu","GLOBAL","*","Giáo vụ");
        var homeroom = person("gv_chunhiem","GLOBAL","*","Chủ nhiệm");
        String tag = UUID.randomUUID().toString().substring(0,8);
        long y10 = schoolYear(tag+"-10",today.minusYears(3),today.minusYears(2).minusDays(1));
        long y11 = schoolYear(tag+"-11",today.minusYears(2),today.minusYears(1).minusDays(1));
        long y12 = schoolYear(tag+"-12",today.minusYears(1),today.minusDays(5));
        long c10 = classroom(y10,10,"10A1",homeroom.getId(),null);
        long c11 = classroom(y11,11,"11A1",homeroom.getId(),null);
        long combo = jdbc.queryForObject("""
                INSERT INTO subject_combinations(academic_year_id,code,name) VALUES (?,'TN-LY','Tổ hợp thử') RETURNING id
                """,Long.class,y12);
        jdbc.update("INSERT INTO subject_combination_items(combination_id,subject_id) VALUES (?,'LY')",combo);
        long c12 = classroom(y12,12,"12A1",homeroom.getId(),combo);
        long other = classroom(y12,12,"12A2",leader.getId(),combo);
        long lower = classroom(y12,11,"11A1",leader.getId(),null);
        long exam = jdbc.queryForObject("""
                INSERT INTO graduation_exams(academic_year_id,name,registration_opens,registration_closes,exam_date)
                VALUES (?,'Kỳ thi mô phỏng M11',?,?,?) RETURNING id
                """,Long.class,y12,today.minusDays(3),today.plusDays(2),today.plusDays(7));
        return new School(exam,y12,y10,y11,c10,c11,c12,other,lower,today,leader,staff,homeroom);
    }

    private long schoolYear(String tag,LocalDate starts,LocalDate ends) {
        return jdbc.queryForObject("""
                INSERT INTO academic_years(name,start_date,end_date) VALUES (?,?,?) RETURNING id
                """,Long.class,"TN-"+tag,starts,ends);
    }

    private long classroom(long year,int grade,String name,long teacher,Long combination) {
        return jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,combination_id)
                VALUES (?,?,?,?,?) RETURNING id
                """,Long.class,year,name,grade,teacher,combination);
    }

    private Pupil pupil(School f,String name,long cls,int grade,boolean oldHistory,boolean signLatest,int absences) {
        var actor=person("student","SELF","self",name);
        long id=actor.getId();
        String code="M11TN-"+id;
        String identity="990"+String.format(java.util.Locale.ROOT,"%09d",id);
        jdbc.update("""
                INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year,identity_number)
                VALUES (?,?,'2008-04-20','NAM',?,?)
                """,id,code,f.today().getYear()-3,identity);
        if (oldHistory) {
            annual(f,id,f.year10(),f.class10(),6,0,true);
            if (grade==12) annual(f,id,f.year11(),f.class11(),7,0,true);
        }
        annual(f,id,f.year(),cls,8,absences,signLatest);
        return new Pupil(actor,code,identity);
    }

    private void annual(School f,long pupil,long year,long cls,int average,int absences,boolean sign) {
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING')",
                pupil,cls,year);
        jdbc.update("""
                INSERT INTO student_year_results(student_id,academic_year_id,class_id,learning_result,conduct_result,
                    promotion_status,excused_absences,unexcused_absences,locked_at)
                VALUES (?,?,?,'DAT','KHA','LEN_LOP',?,0,now())
                """,pupil,year,cls,absences);
        for (String subject : SCORE_SUBJECTS) {
            jdbc.update("""
                    INSERT INTO subject_year_results(student_id,subject_id,academic_year_id,avg_score,is_complete)
                    VALUES (?,?,?,?,true)
                    """,pupil,subject,year,average);
        }
        if (sign) jdbc.update("""
                INSERT INTO transcript_signoffs(student_id,academic_year_id,revision,signed_by,signed_at) VALUES (?,?,1,?,now())
                """,pupil,year,f.leader().getId());
    }

    private UserPrincipal person(String role,String scope,String idValue,String fullName) {
        String name = "m11tn_"+UUID.randomUUID().toString().substring(0,12);
        long id = jdbc.queryForObject("""
                INSERT INTO users(username,email,full_name,password_hash) VALUES (?,?,?,'hash') RETURNING id
                """,Long.class,name,name+"@example.test",fullName);
        jdbc.update("INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,?,?,?)",
                id,role,scope,idValue);
        return UserPrincipal.create(users.findById(id).orElseThrow());
    }

    private ResultActions generate(School f) throws Exception {
        return mvc.perform(post(EXAM+"/candidates/generate",f.exam()).with(user(f.staff())).with(csrf()))
                .andExpect(status().isOk());
    }

    private ResultActions candidate(School f,Pupil pupil,UserPrincipal actor) throws Exception {
        return mvc.perform(get(CANDIDATE,f.exam(),pupil.id()).with(user(actor)));
    }

    private ResultActions register(School f,Pupil pupil,int version,List<String> electives,UserPrincipal actor) throws Exception {
        return send(put(CANDIDATE+"/registration",f.exam(),pupil.id()),actor,
                Map.of("version",version,"electiveSubjects",electives));
    }

    private ResultActions verify(School f,Pupil pupil,int version,BigDecimal priority,BigDecimal incentive,
                                 UserPrincipal actor) throws Exception {
        return send(post(CANDIDATE+"/verify",f.exam(),pupil.id()),actor,
                Map.of("version",version,"documents",PAPERWORK,"priorityPoints",priority,"incentivePoints",incentive));
    }

    private void registerAndVerify(School f,Pupil pupil,BigDecimal priority,BigDecimal incentive) throws Exception {
        register(f,pupil,0,ELECTIVES,pupil.actor()).andExpect(status().isOk());
        verify(f,pupil,1,priority,incentive,f.staff()).andExpect(status().isOk());
    }

    private void moveToResults(School f) {
        jdbc.update("UPDATE graduation_exams SET registration_closes=?,exam_date=? WHERE id=?",
                f.today().minusDays(2),f.today().minusDays(1),f.exam());
    }

    private ResultActions examResult(School f,Pupil pupil,int version,String number,int math,int lit,int physics,int language)
            throws Exception {
        var scores = List.of(Map.of("subjectId","TOAN","score",math),Map.of("subjectId","VAN","score",lit),
                Map.of("subjectId","LY","score",physics),Map.of("subjectId","NHAT","score",language));
        return send(put(CANDIDATE+"/result",f.exam(),pupil.id()),f.staff(),
                Map.of("version",version,"examNumber",number,"scores",scores,"absent",false,"cancelled",false));
    }

    private ResultActions decide(School f,List<Map<String,Object>> candidates,UserPrincipal actor) throws Exception {
        return send(post(EXAM+"/decisions",f.exam()),actor,
                Map.of("decisionReference","QĐ-M11-TEST","decisionDate",f.today().toString(),"candidates",candidates));
    }

    private Boolean sharedDecision(School f,Pupil p) {
        return jdbc.queryForObject("""
                SELECT graduated FROM year_rollover_graduations
                WHERE academic_year_id=? AND student_id=? AND decision_reference='QĐ-M11-TEST'
                """,Boolean.class,f.year(),p.id());
    }

    private ResultActions send(MockHttpServletRequestBuilder request,UserPrincipal actor,Object body) throws Exception {
        return mvc.perform(request.with(user(actor)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(body)));
    }
}
