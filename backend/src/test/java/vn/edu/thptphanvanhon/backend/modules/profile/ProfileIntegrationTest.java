package vn.edu.thptphanvanhon.backend.modules.profile;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class ProfileIntegrationTest extends AbstractIntegrationTest {
    private static final String API = "/api/v1/profiles";
    private static final String TEST_PHONE = "0000000123";
    private static final String TEST_CCCD = "079999901234";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    long student;
    long outsider;
    long guardian;
    long pendingGuardian;
    long homeroom;
    long subject;
    long principal;
    long registrar;
    long admin;
    long librarian;
    long head;
    long classroom;
    long family;

    @BeforeEach
    void fixtures() {
        student = user("student");
        outsider = user("outsider");
        guardian = user("guardian");
        pendingGuardian = user("guardian_pending");
        homeroom = user("homeroom");
        subject = user("subject");
        principal = user("principal");
        registrar = user("registrar");
        admin = user("admin");
        librarian = user("librarian");
        head = user("head");

        jdbc.update("""
                INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year,moet_student_id,first_name,
                    identity_number,phone,permanent_address,policy_flags,notes_private)
                VALUES (?, 'TEST-M2-HS','2011-03-14','NU',2026,'TEST-MOET-M2','Học sinh',?,?, 'Địa chỉ giả lập','HO_NGHEO','Giả lập')
                """, student, TEST_CCCD, TEST_PHONE);
        jdbc.update("""
                INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year)
                VALUES (?, 'TEST-M2-OTHER','2011-03-16','NAM',2026)
                """, outsider);

        long year = id("INSERT INTO academic_years(name,start_date,end_date) VALUES ('TEST-M2','2026-09-05','2027-05-31') RETURNING id");
        classroom = id("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,?,10,?) RETURNING id",
                year, "TEST-M2-10A1", homeroom);
        long otherClass = id("INSERT INTO classes(academic_year_id,name,grade_level) VALUES (?,?,10) RETURNING id", year, "TEST-M2-10A2");
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id) VALUES (?,?,?),(?,?,?)",
                student, classroom, year, outsider, otherClass, year);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,class_id,subject_id,teacher_id) VALUES (?,?,'TOAN',?)",
                year, classroom, subject);
        link(guardian, "VERIFIED");
        link(pendingGuardian, "PENDING");
        family = id("""
                INSERT INTO student_family_members(student_id,relation,full_name,phone,is_primary_contact,guardian_user_id)
                VALUES (?,'MOTHER','Người nhà kiểm thử',?,TRUE,?) RETURNING id
                """, student, TEST_PHONE, guardian);
        jdbc.update("""
                INSERT INTO student_status_history(student_id,to_status,to_class_id,effective_date,reason)
                VALUES (?,'STUDYING',?,'2026-09-05','Dữ liệu kiểm thử')
                """, student, classroom);
        jdbc.update("""
                INSERT INTO staff_profiles(user_id,staff_code,position,department_id,main_subject_id,identity_number,phone,date_of_birth)
                VALUES (?,'TEST-M2-GV','GIAO_VIEN','TO_TOAN_TIN','TOAN','079999907777',?,'1980-11-01'),
                    (?,'TEST-M2-HT','HIEU_TRUONG',NULL,NULL,NULL,NULL,NULL), (?,'TEST-M2-HEAD','TO_TRUONG','TO_TOAN_TIN','TOAN',NULL,NULL,NULL)
                """, subject, TEST_PHONE, principal, head);
    }

    @Test
    void studentsAndGuardiansOnlyReadSelfOrVerifiedChildren() throws Exception {
        var self = account(student, "student", "SELF", "self");
        var parent = account(guardian, "guardian", "GLOBAL", "*");
        for (var viewer : List.of(self, parent)) {
            mvc.perform(with(get(API + "/students/" + student), viewer))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.identity.identityNumber").value("0799•••••234"))
                    .andExpect(jsonPath("$.data.identity.gender").value("FEMALE"))
                    .andExpect(jsonPath("$.data.identity.dateOfBirth").value("2011-03-14"))
                    .andExpect(jsonPath("$.data.contact.phone").value("00•••••123"))
                    .andExpect(jsonPath("$.data.sensitive").value(org.hamcrest.Matchers.nullValue()))
                    .andExpect(jsonPath("$.data.permissions.canEditContact").value(false));
            mvc.perform(with(get(API + "/students/" + outsider), viewer))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PROFILE_FORBIDDEN"));
            mvc.perform(with(get(API + "/students").param("classId", Long.toString(classroom)).param("size", "1"), viewer))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.meta.totalElements").value(1))
                    .andExpect(jsonPath("$.data[0].id").value(student));
        }
        mvc.perform(with(get(API + "/me"), self)).andExpect(status().isOk()).andExpect(jsonPath("$.data.kind").value("STUDENT"));
        mvc.perform(with(get(API + "/me"), parent)).andExpect(status().isOk()).andExpect(jsonPath("$.data.kind").value("GUARDIAN"))
                .andExpect(jsonPath("$.data.profile.children[0].id").value(student));
        var pending = account(pendingGuardian, "guardian", "GLOBAL", "*");
        mvc.perform(with(get(API + "/students/" + student), pending)).andExpect(status().isForbidden());
        mvc.perform(with(get(API + "/students"), pending)).andExpect(status().isOk()).andExpect(jsonPath("$.meta.totalElements").value(0));
        assertThat(auditCount()).isZero();
    }

    @Test
    void teachersSeeOnlyTheirClassesAndOnlyHomeroomSeesAndAuditsSensitiveFields() throws Exception {
        var classTeacher = account(homeroom, "gv_chunhiem", "CLASS", Long.toString(classroom));
        var subjectTeacher = account(subject, "gv_bomon", "SUBJECT", "TOAN");
        mvc.perform(with(get(API + "/students/" + student), subjectTeacher)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.contact").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.data.family").isEmpty())
                .andExpect(jsonPath("$.data.identity.identityNumber").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.data.sensitive").value(org.hamcrest.Matchers.nullValue()));
        mvc.perform(with(get(API + "/students/" + outsider + "/library"), subjectTeacher)).andExpect(status().isForbidden());
        mvc.perform(with(get(API + "/students/" + student + "/library"), subjectTeacher))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty());
        assertThat(auditCount()).isZero();

        mvc.perform(with(get(API + "/students/" + student), classTeacher)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.identity.identityNumber").value(TEST_CCCD))
                .andExpect(jsonPath("$.data.sensitive.policyFlags[0]").value("HO_NGHEO"))
                .andExpect(jsonPath("$.data.permissions.canEditContact").value(true))
                .andExpect(jsonPath("$.data.schooling.history[0].effectiveDate").value("2026-09-05"));
        mvc.perform(with(get(API + "/students/" + outsider), classTeacher)).andExpect(status().isForbidden());
        assertThat(auditCount()).isEqualTo(1);
    }

    @Test
    void managersReadAllWhileTechnicalAdminAndLibrarianCannotReadAcademicProfiles() throws Exception {
        var headmaster = account(principal, "hieu_truong", "GLOBAL", "*");
        var office = account(registrar, "giao_vu", "GLOBAL", "*");
        for (var viewer : List.of(headmaster, office)) {
            mvc.perform(with(get(API + "/students/" + outsider), viewer)).andExpect(status().isOk());
            mvc.perform(with(get(API + "/students").param("q", "TEST-M2-").param("grade", "10"), viewer))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.meta.totalElements").value(2));
        }
        mvc.perform(with(get(API + "/students"), account(admin, "admin", "GLOBAL", "*"))).andExpect(status().isForbidden());
        mvc.perform(with(get(API + "/students/" + student), account(librarian, "thu_thu", "GLOBAL", "*")))
                .andExpect(status().isForbidden());
        mvc.perform(with(get(API + "/does-not-exist"), headmaster)).andExpect(status().isNotFound());
        mvc.perform(get(API + "/students/" + student)).andExpect(status().isUnauthorized());
    }

    @Test
    void contactAndFamilyShareVersionAndChangesPreserveLinkedAccount() throws Exception {
        var office = account(registrar, "giao_vu", "GLOBAL", "*");
        mvc.perform(with(put(API + "/students/" + student + "/contact").with(csrf()).contentType("application/json")
                .content("{\"version\":0,\"currentAddress\":\"Địa chỉ mới\"}"), office))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(1))
                .andExpect(jsonPath("$.data.contact.currentAddress").value("Địa chỉ mới"));
        mvc.perform(with(put(API + "/students/" + student + "/family").with(csrf()).contentType("application/json")
                .content("{\"version\":0,\"members\":[]}"), office))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PROFILE_VERSION_CONFLICT"));
        String familyRequest = """
                {"version":1,"members":[
                  {"id":%d,"relation":"MOTHER","fullName":"Người nhà mới","isPrimaryContact":true},
                  {"relation":"FATHER","fullName":"Người nhà thứ hai"}]}
                """.formatted(family);
        assertThat(JsonMapper.builder().build().readValue(familyRequest, ProfileRequests.Family.class).members()).hasSize(2);
        mvc.perform(with(put(API + "/students/" + student + "/family").with(csrf()).contentType("application/json")
                .content(familyRequest), office))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(2))
                .andExpect(jsonPath("$.data.family[0].hasAccount").value(true))
                .andExpect(jsonPath("$.data.family[1].hasAccount").value(false));
        assertThat(jdbc.queryForObject("SELECT guardian_user_id FROM student_family_members WHERE id=?", Long.class, family))
                .isEqualTo(guardian);
        mvc.perform(with(put(API + "/students/" + student + "/contact").with(csrf()).contentType("application/json")
                .content("{\"version\":2}"), account(student, "student", "SELF", "self"))).andExpect(status().isForbidden());
    }

    @Test
    void staffDirectoryHonorsOwnerDepartmentAndSchoolScopes() throws Exception {
        var teacher = account(subject, "gv_bomon", "SUBJECT", "TOAN");
        var leader = account(head, "to_truong", "DEPARTMENT", "TO_TOAN_TIN");
        var owner = account(principal, "hieu_truong", "GLOBAL", "*");
        mvc.perform(with(get(API + "/me"), teacher)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.kind").value("STAFF"))
                .andExpect(jsonPath("$.data.profile.contact.phone").value("00•••••123"));
        mvc.perform(with(get(API + "/staff/" + principal), teacher)).andExpect(status().isForbidden());
        mvc.perform(with(get(API + "/staff").param("departmentId", "TO_TOAN_TIN").param("q", "TEST-M2"), leader))
                .andExpect(status().isOk()).andExpect(jsonPath("$.meta.totalElements").value(2));
        mvc.perform(with(get(API + "/staff/" + subject), leader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.permissions.canViewSensitive").value(false));
        mvc.perform(with(get(API + "/staff/" + principal), leader)).andExpect(status().isForbidden());
        mvc.perform(with(get(API + "/staff/" + subject), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.permissions.canViewSensitive").value(true));
    }

    private long user(String suffix) {
        String username = "profile_test_" + suffix;
        return id("INSERT INTO users(username,email,password_hash,full_name) VALUES (?,?,?,?) RETURNING id",
                username, username + "@demo.example.test", "disabled", "Kiểm thử " + suffix);
    }

    private long id(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    private void link(long user, String linkStatus) {
        long guardianId = id("INSERT INTO guardians(user_id) VALUES (?) RETURNING id", user);
        jdbc.update("INSERT INTO guardian_student_links(guardian_id,student_id,status) VALUES (?,?,?)", guardianId, student, linkStatus);
    }

    private int auditCount() {
        return jdbc.queryForObject("""
                SELECT count(*) FROM audit_logs WHERE action='PROFILE_SENSITIVE_READ'
                    AND resource_type='STUDENT_PROFILE' AND resource_id=?
                """, Integer.class, Long.toString(student));
    }

    private static UserPrincipal account(long id, String role, String type, String target) {
        return UserPrincipal.builder().id(id).status("ACTIVE").securityVersion(1L).grants(List.of(new GrantDto(role, type, target)))
                .permissions(List.of()).authorities(List.of()).build();
    }

    private static MockHttpServletRequestBuilder with(MockHttpServletRequestBuilder request, UserPrincipal viewer) {
        return request.with(authentication(new UsernamePasswordAuthenticationToken(viewer, null, List.of())));
    }
}
