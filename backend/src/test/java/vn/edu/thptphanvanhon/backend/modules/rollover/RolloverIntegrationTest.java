package vn.edu.thptphanvanhon.backend.modules.rollover;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
class RolloverIntegrationTest extends AbstractIntegrationTest {
    private static final String API = "/api/v1/rollover";
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void kc01_previewReportsLocksAndDoesNotChangeAcademicData() throws Exception {
        var f = ready();
        jdbc.update("UPDATE gradebooks SET status='OPEN' WHERE term_id=? AND class_id=?",f.term1(),f.class10());
        jdbc.update("UPDATE student_year_results SET locked_at=NULL WHERE student_id=? AND academic_year_id=?",
                f.promoted10(),f.year());
        jdbc.update("INSERT INTO transcript_signoffs(student_id,academic_year_id,revision) VALUES (?,?,2)",
                f.promoted10(),f.year());
        var preview = preview(f);
        assertThat(preview.get("canConfirm").asBoolean()).isFalse();
        assertThat(preview.get("blockers").toString()).contains("UNLOCKED_GRADEBOOKS","UNFINISHED_RESULTS","UNSIGNED_TRANSCRIPTS");
        assertThat(jdbc.queryForObject("SELECT is_current FROM academic_years WHERE id=?",Boolean.class,f.year())).isTrue();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM academic_years WHERE name=?",Long.class,f.request().targetYearName()))
                .isZero();
        confirm(f,preview.get("previewToken").asText(),f.leader()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROLLOVER_BLOCKED"));
    }

    @Test
    void kc02_promotesRetainsAndGraduatesWithExplicitDecisions() throws Exception {
        var f = ready();
        jdbc.update("DELETE FROM year_rollover_graduations WHERE academic_year_id=?",f.year());
        assertThat(preview(f).get("blockers").toString()).contains("GRADUATION_DECISION_REQUIRED");
        mvc.perform(put(API + "/years/{id}/graduation-decisions",f.year()).with(user(f.leader())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("decisions",List.of(new RolloverDtos.Graduation(
                                f.graduate(),true,"Mô phỏng QĐ-01"))))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.recorded").value(1));
        var p = preview(f);
        assertThat(p.get("canConfirm").asBoolean()).isTrue();
        var run = data(confirm(f,p.get("previewToken").asText(),f.leader()));
        assertThat(run.get("counts").get("promoted").asInt()).isEqualTo(2);
        assertThat(run.get("counts").get("retained").asInt()).isEqualTo(1);
        assertThat(run.get("counts").get("graduated").asInt()).isEqualTo(1);
        long target = run.get("targetYearId").asLong();
        assertThat(newGrade(f.promoted10(),target)).isEqualTo(11);
        assertThat(newGrade(f.promoted11(),target)).isEqualTo(12);
        assertThat(newGrade(f.retained(),target)).isEqualTo(11);
        assertThat(jdbc.queryForObject("SELECT status FROM students WHERE id=?",String.class,f.graduate())).isEqualTo("GRADUATED");
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM student_subject_choices a JOIN subject_combinations s ON s.id=a.combination_id
                WHERE a.academic_year_id=? AND s.code='M10-A'
                """,Long.class,target)).isEqualTo(3);
    }

    @Test
    void kc03_copiesTermsAssignmentsHomeroomAndClosesOldYear() throws Exception {
        var f = ready();
        var run = data(confirm(f,preview(f).get("previewToken").asText(),f.leader()));
        long target = run.get("targetYearId").asLong();
        assertThat(run.get("statusLabel").asText()).isEqualTo("Đã kết chuyển");
        assertThat(jdbc.queryForObject("SELECT id FROM academic_years WHERE is_current",Long.class)).isEqualTo(target);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM terms WHERE academic_year_id=?",Long.class,target)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM teaching_assignments WHERE academic_year_id=?",Long.class,target)).isEqualTo(4);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM classes WHERE academic_year_id=? AND homeroom_teacher_id=?",
                Long.class,target,f.teacher())).isEqualTo(2);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM user_role_scopes g JOIN classes c ON c.id::text=g.scope_id
                WHERE g.user_id=? AND g.role_id='gv_bomon' AND g.scope_type='CLASS' AND c.academic_year_id=?
                """, Long.class,f.teacher(),target)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM year_rollover_closed_years WHERE academic_year_id=?",
                Long.class,f.year())).isEqualTo(1);
        assertThat(jdbc.execute((ConnectionCallback<String>) connection -> {
            var savepoint = connection.setSavepoint();
            try (var update = connection.prepareStatement("UPDATE classes SET name='blocked' WHERE id=?")) {
                update.setLong(1,f.class10());
                return assertThrows(SQLException.class, update::executeUpdate).getSQLState();
            } finally {
                connection.rollback(savepoint);
                connection.releaseSavepoint(savepoint);
            }
        })).isEqualTo("23514");
    }

    @Test
    void kc04_undoRejectsNewDependenciesAndThenRestoresWithinDay() throws Exception {
        var f = ready();
        var run = data(confirm(f,preview(f).get("previewToken").asText(),f.leader()));
        long id = run.get("id").asLong();
        long target = run.get("targetYearId").asLong();
        jdbc.update("UPDATE academic_years SET name=? WHERE id=?", f.request().targetYearName() + " đã sửa",target);
        undo(f,id).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("UNDO_TARGET_CHANGED"));
        jdbc.update("UPDATE academic_years SET name=? WHERE id=?", f.request().targetYearName(),target);
        long term = jdbc.queryForObject("SELECT id FROM terms WHERE academic_year_id=? AND term_number=1",Long.class,target);
        jdbc.update("INSERT INTO timetable_constraints(term_id,constraint_key,is_hard) VALUES (?,'FIXTURE_AFTER_ROLLOVER',false)",term);
        undo(f,id).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("UNDO_TARGET_CHANGED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM timetable_constraints WHERE term_id=?",Long.class,term)).isEqualTo(1);

        jdbc.update("DELETE FROM timetable_constraints WHERE term_id=?",term);
        var undone = data(undo(f,id));
        assertThat(undone.get("status").asText()).isEqualTo("UNDONE");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM academic_years WHERE id=?",Long.class,target)).isZero();
        assertThat(jdbc.queryForObject("SELECT id FROM academic_years WHERE is_current",Long.class)).isEqualTo(f.year());
        assertThat(jdbc.queryForObject("SELECT id FROM terms WHERE is_current",Long.class)).isEqualTo(f.term1());
        assertThat(jdbc.queryForObject("SELECT status FROM students WHERE id=?",String.class,f.graduate())).isEqualTo("STUDYING");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM student_status_history WHERE decision_no=?",Long.class,"KC-"+id)).isZero();
        assertThat(data(undo(f,id)).get("status").asText()).isEqualTo("UNDONE");
    }

    @Test
    void kc05_checksRolesSnapshotFreshnessRetryAndUndoDeadline() throws Exception {
        var f = ready();
        String initial = preview(f).get("previewToken").asText();
        confirm(f,initial,f.staff()).andExpect(status().isForbidden());
        jdbc.update("UPDATE gradebooks SET version=version+1 WHERE term_id=?",f.term1());
        confirm(f,initial,f.leader()).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_PREVIEW"));
        String updated = preview(f).get("previewToken").asText();
        var run = data(confirm(f,updated,f.leader()));
        long id = run.get("id").asLong();
        assertThat(data(confirm(f,updated,f.leader())).get("id").asLong()).isEqualTo(id);
        jdbc.update("UPDATE year_rollover_runs SET undo_deadline=now()-interval '1 minute' WHERE id=?",id);
        undo(f,id).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("UNDO_WINDOW_CLOSED"));
    }

    private record Fixture(long year, long term1, long class10, long teacher, long promoted10, long promoted11,
                           long retained, long graduate, UserPrincipal leader, UserPrincipal staff, RolloverDtos.Request request) {}

    private Fixture ready() {
        int year = LocalDate.now().getYear() - 2;
        String prefix = "KC " + UUID.randomUUID().toString().substring(0,8);
        jdbc.update("UPDATE terms SET is_current=false WHERE is_current");
        jdbc.update("UPDATE academic_years SET is_current=false WHERE is_current");
        long id = jdbc.queryForObject("""
                INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,?,?,true) RETURNING id
                """,Long.class,prefix,LocalDate.of(year,9,5),LocalDate.of(year+1,5,31));
        long t1 = term(id,1,LocalDate.of(year,9,5),LocalDate.of(year+1,1,15));
        long t2 = term(id,2,LocalDate.of(year+1,1,16),LocalDate.of(year+1,5,31));
        var leader = person("principal");
        var staff = person("giao_vu");
        long teacher = person("teacher").getId();
        long combination = jdbc.queryForObject("""
                INSERT INTO subject_combinations(academic_year_id,code,name) VALUES (?,'M10-A','Tổ hợp A') RETURNING id
                """,Long.class,id);
        jdbc.update("INSERT INTO subject_combination_items(combination_id,subject_id) VALUES (?,'TOAN')",combination);
        jdbc.update("INSERT INTO subject_combination_study_topics(combination_id,subject_id,ordinal) VALUES (?,'TOAN',1)",combination);
        long c10 = classroom(id,10,teacher,combination);
        long c11 = classroom(id,11,teacher,combination);
        long c12 = classroom(id,12,teacher,combination);
        for (long c : new long[]{c10,c11,c12}) {
            jdbc.update("INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,'gv_bomon','CLASS',?)",
                    teacher,Long.toString(c));
            for (long t : new long[]{t1,t2}) {
                jdbc.update("""
                        INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id)
                        VALUES (?,?,?,'TOAN',?)
                        """,id,t,c,teacher);
                jdbc.update("""
                        INSERT INTO gradebooks(class_id,term_id,subject_id,status,locked_at) VALUES (?,?,'TOAN','LOCKED',now())
                        """,c,t);
            }
        }
        long p10 = pupil(id,c10,combination,leader.getId(),"LEN_LOP");
        long p11 = pupil(id,c11,combination,leader.getId(),"LEN_LOP");
        long kept = pupil(id,c11,combination,leader.getId(),"O_LAI");
        long done = pupil(id,c12,combination,leader.getId(),"LEN_LOP");
        jdbc.update("""
                INSERT INTO year_rollover_graduations(academic_year_id,student_id,graduated,decision_reference,recorded_by)
                VALUES (?,?,true,'Mô phỏng QĐ-01',?)
                """,id,done,leader.getId());
        var start = LocalDate.of(year+1,9,5);
        var end = LocalDate.of(year+2,5,31);
        var request = new RolloverDtos.Request(id,prefix+" - next",start,end,List.of(
                new RolloverDtos.TermInput("HK1",start,LocalDate.of(year+2,1,15)),
                new RolloverDtos.TermInput("HK2",LocalDate.of(year+2,1,16),end)),null);
        return new Fixture(id,t1,c10,teacher,p10,p11,kept,done,leader,staff,request);
    }

    private long term(long year, int number, LocalDate start, LocalDate end) {
        return jdbc.queryForObject("""
                INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current)
                VALUES (?,?,?,?,?,?) RETURNING id
                """,Long.class,year,"HK"+number,number,start,end,number==1);
    }

    private long classroom(long year, int grade, long teacher, long combination) {
        return jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,combination_id)
                VALUES (?,?,?,?,?) RETURNING id
                """,Long.class,year,grade+"A1",grade,teacher,combination);
    }

    private UserPrincipal person(String role) {
        String name = "kc_" + UUID.randomUUID().toString().substring(0,12);
        long id = jdbc.queryForObject("""
                INSERT INTO users(username,email,full_name,password_hash) VALUES (?,?,'KC fixture','x') RETURNING id
                """,Long.class,name,name+"@example.test");
        jdbc.update("INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,?,'GLOBAL','*')",id,role);
        return UserPrincipal.create(users.findById(id).orElseThrow());
    }

    private long pupil(long year, long cls, long combination, long signer, String outcome) {
        long id = person("student").getId();
        jdbc.update("""
                INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,?,'2009-01-01','MALE',2024)
                """,id,"KC"+id);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id) VALUES (?,?,?)",id,cls,year);
        jdbc.update("INSERT INTO student_subject_choices(student_id,academic_year_id,combination_id) VALUES (?,?,?)",id,year,combination);
        jdbc.update("""
                INSERT INTO student_year_results(student_id,academic_year_id,class_id,promotion_status,locked_at)
                VALUES (?,?,?,?,now())
                """,id,year,cls,outcome);
        jdbc.update("""
                INSERT INTO transcript_signoffs(student_id,academic_year_id,signed_by,signed_at) VALUES (?,?,?,now())
                """,id,year,signer);
        return id;
    }

    private int newGrade(long user, long target) {
        return jdbc.queryForObject("""
                SELECT c.grade_level FROM enrollments e JOIN classes c ON c.id=e.class_id
                WHERE e.student_id=? AND e.academic_year_id=?
                """,Integer.class,user,target);
    }

    private JsonNode preview(Fixture f) throws Exception {
        return data(mvc.perform(post(API+"/preview").with(user(f.staff())).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(f.request()))));
    }

    private ResultActions confirm(Fixture f, String token, UserPrincipal actor) throws Exception {
        var r=f.request();
        return mvc.perform(post(API+"/confirm").with(user(actor)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(new RolloverDtos.Request(r.sourceYearId(),r.targetYearName(),r.startDate(),
                        r.endDate(),r.terms(),token))));
    }

    private ResultActions undo(Fixture f, long id) throws Exception {
        return mvc.perform(post(API+"/runs/{id}/undo",id).with(user(f.leader())).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("reason","Thử hoàn tác"))));
    }

    private JsonNode data(ResultActions result) throws Exception {
        return json.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()).get("data");
    }
}
