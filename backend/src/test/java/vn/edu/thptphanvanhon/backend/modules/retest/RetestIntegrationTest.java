package vn.edu.thptphanvanhon.backend.modules.retest;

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
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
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
class RetestIntegrationTest extends AbstractIntegrationTest {
    private static final String ROOT = "/api/v1/retest/years/{year}";
    private static final String CASE = ROOT + "/cases/{student}";
    private static final List<String> SUBJECTS = List.of("TOAN", "VAN", "ANH", "SU", "QPAN", "LY");
    private static final BigDecimal OLD_MATH = new BigDecimal("3.0");
    private static final BigDecimal NEW_MATH = new BigDecimal("7.5");

    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void ktl01_generatesOnlyLockedEligibleCasesWithoutDuplicates() throws Exception {
        School f = school();
        UserPrincipal learner = pupil(f, "CHUA_DAT", "DAT", "KIEM_TRA_LAI", 45, true);
        pupil(f, "CHUA_DAT", "DAT", "KIEM_TRA_LAI", 46, true);
        pupil(f, "CHUA_DAT", "DAT", "KIEM_TRA_LAI", 0, false);
        pupil(f, "DAT", "DAT", "LEN_LOP", 0, true);
        jdbc.update("""
                INSERT INTO subject_year_results(student_id,subject_id,academic_year_id,comment_value,is_complete)
                VALUES (?,'THE_DUC',?,'CHUA_DAT',true)
                """, learner.getId(), f.year());

        generate(f).andExpect(jsonPath("$.data.created").value(1)).andExpect(jsonPath("$.data.existing").value(0));
        generate(f).andExpect(jsonPath("$.data.created").value(0)).andExpect(jsonPath("$.data.existing").value(1));

        mvc.perform(get(ROOT + "/cases", f.year()).with(user(f.homeroom())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].studentId").value(learner.getId().intValue()));
        mvc.perform(get(CASE, f.year(), learner.getId()).with(user(learner)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.data.absenceSessions").value(45))
                .andExpect(jsonPath("$.data.subjects[*].subjectId",
                        org.hamcrest.Matchers.containsInAnyOrder("TOAN", "THE_DUC")));
        mvc.perform(get(ROOT + "/cases", f.year()).with(user(person("admin","GLOBAL","*"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void ktl02_scopesSchedulesAndRejectsWrongResultMode() throws Exception {
        School f = school();
        UserPrincipal learner = pupil(f, "CHUA_DAT", "DAT", "KIEM_TRA_LAI", 0, true);
        generate(f);
        schedule(f, learner, 0).andExpect(jsonPath("$.data.version").value(1));

        mvc.perform(get(ROOT + "/schedule", f.year()).with(user(f.mathTeacher())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].subjectId").value("TOAN"));
        var unrelated = person("gv_bomon","SUBJECT","TOAN");
        mvc.perform(get(ROOT + "/schedule", f.year()).with(user(unrelated)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        result(f,learner,1,NEW_MATH,unrelated).andExpect(status().isForbidden());
        result(f,learner,1,new BigDecimal("7.55"),f.mathTeacher()).andExpect(status().isBadRequest());
        send(put(CASE + "/subjects/TOAN/result", f.year(), learner.getId()), f.mathTeacher(),
                Map.of("version",1,"commentResult","DAT")).andExpect(status().isBadRequest());
        result(f,learner,1,NEW_MATH,f.mathTeacher()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.subjects[0].score").value(7.5))
                .andExpect(jsonPath("$.data.version").value(2));
        assertThat(mathAnnual(f,learner)).isEqualByComparingTo(OLD_MATH);
    }

    @Test
    void ktl03_requiresSummerTrainingBeforeRetestAndDistinguishesReviewOutcomes() throws Exception {
        School f = school();
        UserPrincipal improved = pupil(f, "CHUA_DAT", "CHUA_DAT", "REN_LUYEN_HE", 0, true);
        UserPrincipal retained = pupil(f, "CHUA_DAT", "CHUA_DAT", "REN_LUYEN_HE", 0, true);
        generate(f);
        schedule(f, improved, 0);
        result(f,improved,1,NEW_MATH,f.mathTeacher()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TRAINING_NOT_PASSED"));

        training(f,improved,1,"DAT",false,f.homeroom()).andExpect(status().isBadRequest());
        training(f,improved,1,"DAT",true,person("gv_chunhiem","GLOBAL","*")).andExpect(status().isForbidden());
        training(f,improved,1,"DAT",true,f.homeroom()).andExpect(status().isOk());
        result(f,improved,2,NEW_MATH,f.mathTeacher()).andExpect(status().isOk());
        preview(f,improved,3).andExpect(jsonPath("$.data.canFinalize").value(true))
                .andExpect(jsonPath("$.data.learningResult").value("DAT"))
                .andExpect(jsonPath("$.data.conductResult").value("DAT"))
                .andExpect(jsonPath("$.data.outcome").value("LEN_LOP"));
        training(f,retained,0,"CHUA_DAT",false,f.homeroom()).andExpect(status().isOk());
        preview(f,retained,1).andExpect(jsonPath("$.data.canFinalize").value(true))
                .andExpect(jsonPath("$.data.outcome").value("O_LAI"));
        finalizeCase(f,retained,1,f.leader()).andExpect(status().isOk());
        assertThat(annualPromotion(f,retained)).isEqualTo("O_LAI");
    }

    @Test
    void ktl04_keepsRevisionHistoryAndCorrectedAnnualValuesAfterSigning() throws Exception {
        School f = school();
        UserPrincipal learner = pupil(f, "CHUA_DAT", "DAT", "KIEM_TRA_LAI", 0, true);
        UserPrincipal ordinary = pupil(f, "CHUA_DAT", "DAT", "KIEM_TRA_LAI", 0, true);
        jdbc.update("""
                INSERT INTO transcript_signoffs(student_id,academic_year_id,revision,signed_by,signed_at) VALUES (?,?,1,?,now())
                """,learner.getId(),f.year(),f.leader().getId());
        generate(f);
        schedule(f,learner,0);
        result(f,learner,1,NEW_MATH,f.mathTeacher()).andExpect(status().isOk());
        finalizeCase(f,learner,1,f.leader()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_VERSION"));
        finalizeCase(f,learner,2,f.staff()).andExpect(status().isForbidden());
        finalizeCase(f,learner,2,f.leader()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.latestRevision").value(2));
        finalizeCase(f,learner,2,f.leader()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.latestRevision").value(2));
        mvc.perform(get(CASE+"/revisions",f.year(),learner.getId()).with(user(f.leader())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].before.annual.promotion_status").value("KIEM_TRA_LAI"))
                .andExpect(jsonPath("$.data[0].after.annual.promotion_status").value("LEN_LOP"));
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM transcript_signoffs WHERE student_id=? AND academic_year_id=? AND signed_at IS NOT NULL
                """,Long.class,learner.getId(),f.year())).isEqualTo(1L);

        sign(f,learner,2).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.signoff.revision").value(2))
                .andExpect(jsonPath("$.data.signoff.status").value("SIGNED"))
                .andExpect(jsonPath("$.data.annual.promotionStatus").value("LEN_LOP"));
        assertThat(mathAnnual(f,learner)).isEqualByComparingTo(NEW_MATH);
        assertThat(jdbc.queryForObject("""
                SELECT avg_score FROM subject_term_results WHERE student_id=? AND subject_id='TOAN' AND term_id=?
                """,BigDecimal.class,learner.getId(),f.term2())).isEqualByComparingTo(OLD_MATH);

        jdbc.update("""
                UPDATE subject_year_results SET avg_score=9 WHERE student_id=? AND subject_id='TOAN' AND academic_year_id=?
                """,ordinary.getId(),f.year());
        sign(f,ordinary,1).andExpect(status().isOk());
        assertThat(mathAnnual(f,ordinary)).isEqualByComparingTo(OLD_MATH);
    }

    private record School(long year,long cls,long term1,long term2,UserPrincipal leader,UserPrincipal staff,
                          UserPrincipal homeroom,UserPrincipal mathTeacher) {}

    private School school() {
        var leader = person("hieu_truong","GLOBAL","*");
        var staff = person("giao_vu","GLOBAL","*");
        var homeroom = person("gv_chunhiem","GLOBAL","*");
        var teacher = person("gv_bomon","SUBJECT","TOAN");
        long year = jdbc.queryForObject("""
                INSERT INTO academic_years(name,start_date,end_date) VALUES (?,'2024-09-01','2025-05-31') RETURNING id
                """,Long.class,"KTL-"+UUID.randomUUID());
        long t1 = jdbc.queryForObject("""
                INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date)
                VALUES (?,'HK1',1,'2024-09-01','2025-01-15') RETURNING id
                """,Long.class,year);
        long t2 = jdbc.queryForObject("""
                INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date)
                VALUES (?,'HK2',2,'2025-01-16','2025-05-31') RETURNING id
                """,Long.class,year);
        long cls = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'10A1',10,?) RETURNING id
                """,Long.class,year,homeroom.getId());
        for (long term : new long[]{t1,t2}) {
            for (String subject : SUBJECTS) {
                jdbc.update("""
                        INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id)
                        VALUES (?,?,?,?,?)
                        """,year,term,cls,subject,teacher.getId());
                jdbc.update("""
                        INSERT INTO gradebooks(class_id,term_id,subject_id,status,locked_at) VALUES (?,?,?,'LOCKED',now())
                        """,cls,term,subject);
            }
        }
        return new School(year,cls,t1,t2,leader,staff,homeroom,teacher);
    }

    private UserPrincipal pupil(School f,String learning,String conduct,String promotion,int absences,boolean locked) {
        var p = person("student","SELF","self");
        long id = p.getId();
        jdbc.update("""
                INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,?,'2009-01-01','NAM',2024)
                """,id,"KTL"+id);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING')",id,f.cls(),f.year());
        jdbc.update("""
                INSERT INTO student_year_results(student_id,academic_year_id,class_id,learning_result,conduct_result,
                    promotion_status,excused_absences,unexcused_absences,locked_at)
                VALUES (?,?,?,?,?,?,?,0,CASE WHEN ? THEN now() END)
                """,id,f.year(),f.cls(),learning,conduct,promotion,absences,locked);
        for (String subject : SUBJECTS) {
            BigDecimal value = switch (subject) {
                case "TOAN" -> OLD_MATH;
                case "LY" -> new BigDecimal("5.5");
                default -> new BigDecimal("7.0");
            };
            jdbc.update("""
                    INSERT INTO subject_year_results(student_id,subject_id,academic_year_id,avg_score,is_complete) VALUES (?,?,?,?,true)
                    """,id,subject,f.year(),value);
            for (long term : new long[]{f.term1(),f.term2()}) {
                jdbc.update("""
                        INSERT INTO subject_term_results(student_id,subject_id,term_id,avg_score,is_complete) VALUES (?,?,?,?,true)
                        """,id,subject,term,value);
            }
        }
        for (long term : new long[]{f.term1(),f.term2()}) {
            jdbc.update("""
                    INSERT INTO student_term_results(student_id,term_id,class_id,learning_result,conduct_result,
                        excused_absences,unexcused_absences) VALUES (?,?,?,?,?,0,0)
                    """,id,term,f.cls(),learning,conduct);
        }
        return p;
    }

    private UserPrincipal person(String role,String scope,String idValue) {
        String name = "m11ktl_"+UUID.randomUUID().toString().substring(0,12);
        long id = jdbc.queryForObject("""
                INSERT INTO users(username,email,full_name,password_hash) VALUES (?,?,'Hồ sơ mẫu KTL','hash') RETURNING id
                """,Long.class,name,name+"@example.test");
        jdbc.update("INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,?,?,?)",id,role,scope,idValue);
        return UserPrincipal.create(users.findById(id).orElseThrow());
    }

    private ResultActions generate(School f) throws Exception {
        return mvc.perform(post(ROOT+"/cases/generate",f.year()).with(user(f.staff())).with(csrf()))
                .andExpect(status().isOk());
    }

    private ResultActions schedule(School f,UserPrincipal pupil,long version) throws Exception {
        return send(put(CASE+"/subjects/TOAN/schedule",f.year(),pupil.getId()),f.staff(),
                Map.of("version",version,"startsAt","2025-07-11T08:00:00+07:00","location","Phòng 01"))
                .andExpect(status().isOk());
    }

    private ResultActions result(School f,UserPrincipal pupil,long version,BigDecimal value,UserPrincipal actor) throws Exception {
        return send(put(CASE+"/subjects/TOAN/result",f.year(),pupil.getId()),actor,Map.of("version",version,"score",value));
    }

    private ResultActions training(School f,UserPrincipal pupil,long version,String decision,boolean guardian,UserPrincipal actor) throws Exception {
        return send(put(CASE+"/summer-training",f.year(),pupil.getId()),actor,
                Map.of("version",version,"result",decision,"notes","Xác nhận hồ sơ hè","guardianConfirmed",guardian));
    }

    private ResultActions preview(School f,UserPrincipal pupil,long version) throws Exception {
        return send(post(CASE+"/review-preview",f.year(),pupil.getId()),f.staff(),Map.of("version",version))
                .andExpect(status().isOk());
    }

    private ResultActions finalizeCase(School f,UserPrincipal pupil,long version,UserPrincipal actor) throws Exception {
        return send(post(CASE+"/finalize",f.year(),pupil.getId()),actor,Map.of("version",version,"reason","Biên bản xét lại"));
    }

    private ResultActions sign(School f,UserPrincipal pupil,int revision) throws Exception {
        return send(post("/api/v1/grading/students/{s}/transcript/{year}/sign",pupil.getId(),f.year()),
                f.leader(),Map.of("revision",revision));
    }

    private ResultActions send(MockHttpServletRequestBuilder request,UserPrincipal actor,Object body) throws Exception {
        return mvc.perform(request.with(user(actor)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(body)));
    }

    private BigDecimal mathAnnual(School f,UserPrincipal p) {
        return jdbc.queryForObject("""
                SELECT avg_score FROM subject_year_results WHERE student_id=? AND subject_id='TOAN' AND academic_year_id=?
                """,BigDecimal.class,p.getId(),f.year());
    }

    private String annualPromotion(School f,UserPrincipal p) {
        return jdbc.queryForObject("SELECT promotion_status FROM student_year_results WHERE student_id=? AND academic_year_id=?",
                String.class,p.getId(),f.year());
    }
}
