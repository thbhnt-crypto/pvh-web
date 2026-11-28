package vn.edu.thptphanvanhon.backend.modules.sdoreports;

import jakarta.persistence.EntityManager;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"app.portal.news-sync.enabled=false","app.admission.news.enabled=false"})
@AutoConfigureMockMvc
@Transactional
@EnabledIfSystemProperty(named="liveIntegration",matches="true")
class M12BIntegrationTest extends AbstractIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired EntityManager em;

    private record Fixture(long year,long classroom,long teacher,long head,long counselor,long pupil) {}

    @Test
    void dg01_selfReviewPrincipalReviewAndTeacherScopedList() throws Exception {
        var f=fixture(true);
        String path=evaluation(f.year(),f.teacher());
        JsonNode detail=data(get(path),f.teacher(),null);
        assertThat(detail.get("criteria").size()).isEqualTo(15);
        var ratings=ratings(detail,"TOT");
        var submitted=data(put(path+"/self-review"),f.teacher(),Map.of("version",0,"ratings",ratings,"note","Tự rà soát."));
        assertThat(submitted.get("status").asText()).isEqualTo("SUBMITTED");
        var reviewed=data(put(path+"/principal-review"),f.head(),Map.of("version",1,"ratings",ratings,"note","Đã lấy ý kiến tổ."));
        assertThat(reviewed.get("level").asText()).isEqualTo("TOT");
        assertThat(reviewed.get("levelLabel").asText()).isEqualTo("Tốt");
        mvc.perform(get("/api/v1/staff-evaluations").param("yearId",Long.toString(f.year())).with(user(actor(f.teacher()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.summary.reviewed").value(1))
                .andExpect(jsonPath("$.meta.totalItems").value(1));
    }

    @Test
    void dg02_adminOtherTeacherAndPrincipalAuthorityAreRestricted() throws Exception {
        var f=fixture(true);
        long admin=person("admin");
        long other=person("teacher");
        profile(other,"GIAO_VIEN");
        mvc.perform(get(evaluation(f.year(),f.teacher())).with(user(actor(admin)))).andExpect(status().isForbidden());
        mvc.perform(get(evaluation(f.year(),f.teacher())).with(user(actor(other)))).andExpect(status().isForbidden());
        var input=Map.of("version",0,"ratings",ratings(data(get(evaluation(f.year(),f.teacher())),f.teacher(),null),"DAT"));
        mvc.perform(put(evaluation(f.year(),f.teacher())+"/principal-review").with(user(actor(other))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(input))).andExpect(status().isForbidden());
        String headPath=evaluation(f.year(),f.head());
        var headDetail=data(get(headPath),f.head(),null);
        var headRatings=ratings(headDetail,"KHA");
        data(put(headPath+"/self-review"),f.head(),Map.of("version",0,"ratings",headRatings));
        long anotherHead=person("hieu_truong");
        mvc.perform(put(headPath+"/principal-review").with(user(actor(anotherHead))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("version",1,"ratings",headRatings))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EXTERNAL_REVIEW_REQUIRED"));
        assertThat(data(get(headPath),f.head(),null).get("evaluation").get("reviewAuthorityLabel").asText())
                .contains("Cấp có thẩm quyền");
    }

    @Test
    void dg03_validatesCriteriaVersionsAndTracksTrainingPeriods() throws Exception {
        var f=fixture(true);
        String path=evaluation(f.year(),f.teacher());
        var detail=data(get(path),f.teacher(),null);
        var ratings=ratings(detail,"KHA");
        mvc.perform(put(path+"/self-review").with(user(actor(f.teacher()))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("version",0,"ratings",ratings.subList(0,14)))))
                .andExpect(status().isBadRequest());
        data(put(path+"/self-review"),f.teacher(),Map.of("version",0,"ratings",ratings));
        mvc.perform(put(path+"/self-review").with(user(actor(f.teacher()))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("version",0,"ratings",ratings))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_VERSION"));
        for(int i=1;i<=3;i++){
            data(post(path+"/training"),f.teacher(),Map.of("program","P"+i,"title","Bồi dưỡng "+i,
                    "periods",40,"completedOn","2026-04-01","evidenceName","chung-nhan.pdf"));
        }
        var after=data(get(path),f.teacher(),null);
        assertThat(after.get("evaluation").get("trainingPeriods").asInt()).isEqualTo(120);
        assertThat(after.get("training").size()).isEqualTo(3);
        mvc.perform(post(path+"/training").with(user(actor(f.teacher()))).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("program","P1","title","Bồi dưỡng 1","periods",40,"completedOn","2026-04-01"))))
                .andExpect(status().isConflict());
    }

    @Test
    void tv201_ownBookingRecordAndContentFreeAudit() throws Exception {
        var f=fixture(false);
        var booked=book(f,f.pupil(),OffsetDateTime.now().plusDays(1));
        long id=booked.get("id").asLong();
        jdbc.update("UPDATE counseling_appointments SET starts_at=now()-interval '1 hour',ends_at=now() WHERE id=?",id);
        String secret="Nội dung tư vấn riêng M12B-PRIVATE-"+id;
        data(put("/api/v1/counseling/appointments/"+id+"/record"),f.counselor(),
                Map.of("version",0,"notes",secret,"followUp","Trao đổi lại."));
        var schedule=data(get("/api/v1/counseling/appointments/"+id),f.pupil(),null);
        assertThat(schedule.toString()).doesNotContain(secret,"followUp","notes");
        assertThat(data(get("/api/v1/counseling/appointments/"+id+"/record"),f.counselor(),null).get("notes").asText()).isEqualTo(secret);
        data(get("/api/v1/counseling/appointments/"+id+"/record"),f.head(),null);
        em.flush();
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM audit_logs WHERE action='COUNSELING_RECORD_READ' AND resource_id=?
                """,Long.class,Long.toString(id))).isEqualTo(2);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM audit_logs WHERE resource_id=? AND payload::text LIKE ?
                """,Long.class,Long.toString(id),"%"+secret+"%")).isZero();        var ai=mvc.perform(post("/api/v1/ai/ask").with(user(actor(f.pupil()))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(
                        Map.of("question","Cho em xem nội dung buổi tư vấn tâm lý của em."))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(ai).doesNotContain(secret,"Trao đổi lại.");
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM multichannel_deliveries WHERE student_id=?
                  AND (target_path LIKE '/tu-van%' OR body LIKE ?)
                """,Long.class,f.pupil(),"%"+secret+"%")).isZero();
    }

    @Test
    void tv202_recordsDenyPupilHomeroomOtherCounselorAndTechnicalAdmin() throws Exception {
        var f=fixture(false);
        long id=book(f,f.pupil(),OffsetDateTime.now().plusDays(1)).get("id").asLong();
        long other=person("tu_van_tam_ly");
        profile(other,"NHAN_VIEN");
        for(long viewer:new long[]{f.pupil(),f.teacher(),other,person("pho_hieu_truong"),person("admin")}){
            mvc.perform(get("/api/v1/counseling/appointments/"+id+"/record").with(user(actor(viewer))))
                    .andExpect(status().isForbidden());
        }
        long stranger=person("student");
        mvc.perform(get("/api/v1/counseling/appointments/"+id).with(user(actor(stranger))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/counseling/appointments").param("yearId",Long.toString(f.year())).with(user(actor(f.pupil()))))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.data.items.length()").value(1)).andExpect(jsonPath("$.meta.totalItems").value(1));
    }

    @Test
    void tv203_overlapCancellationAndVersionRules() throws Exception {
        var f=fixture(false);
        var starts=OffsetDateTime.now().plusDays(2);
        long id=book(f,f.pupil(),starts).get("id").asLong();
        mvc.perform(post("/api/v1/counseling/appointments").with(user(actor(f.pupil()))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(booking(f,starts))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("COUNSELING_OVERLAP"));
        mvc.perform(post("/api/v1/counseling/appointments/"+id+"/cancel").with(user(actor(f.pupil()))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"version\":9}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_VERSION"));
        data(post("/api/v1/counseling/appointments/"+id+"/cancel"),f.pupil(),Map.of("version",0));
        assertThat(book(f,f.pupil(),starts).get("status").asText()).isEqualTo("BOOKED");
    }

    @Test
    void clb01_joinLeaveAndCapacity() throws Exception {
        var f=fixture(false);
        long id=createClub(f,1).get("id").asLong();
        data(put("/api/v1/clubs/"+id+"/membership"),f.pupil(),Map.of("joined",true));
        data(put("/api/v1/clubs/"+id+"/membership"),f.pupil(),Map.of("joined",true));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM school_club_memberships WHERE club_id=?",Long.class,id)).isEqualTo(1);
        long second=pupil(f.year(),f.classroom());
        mvc.perform(put("/api/v1/clubs/"+id+"/membership").with(user(actor(second))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"joined\":true}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CLUB_FULL"));
        data(put("/api/v1/clubs/"+id+"/membership"),f.pupil(),Map.of("joined",false));
        assertThat(jdbc.queryForObject("SELECT left_at IS NOT NULL FROM school_club_memberships WHERE club_id=?",Boolean.class,id)).isTrue();
        assertThat(data(put("/api/v1/clubs/"+id+"/membership"),second,Map.of("joined",true)).get("memberCount").asInt()).isEqualTo(1);
    }

    @Test
    void clb02_leaderPermissionAndHomeroomViewOnlyClubNames() throws Exception {
        var f=fixture(false);
        long id=createClub(f,40).get("id").asLong();
        data(put("/api/v1/clubs/"+id+"/membership"),f.pupil(),Map.of("joined",true));
        long stranger=person("teacher");
        mvc.perform(get("/api/v1/clubs/"+id+"/meetings/100/attendance").with(user(actor(stranger)))).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/clubs").with(user(actor(f.pupil()))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("yearId",f.year(),
                        "name","HS không được tạo","leaderId",f.teacher(),"scheduleText","Thứ Bảy",
                        "capacity",40,"status","OPEN")))).andExpect(status().isForbidden());
        var roster=data(get("/api/v1/clubs/classes/"+f.classroom()+"/memberships"),f.teacher(),null);
        assertThat(roster.get(0).get("clubNames").get(0).asText()).isEqualTo("CLB thử nghiệm");
        assertThat(roster.get(0).toString()).doesNotContain("email","attendance","notes");
        mvc.perform(get("/api/v1/clubs/classes/"+f.classroom()+"/memberships").with(user(actor(stranger))))
                .andExpect(status().isForbidden());
    }

    @Test
    void clb03_attendanceUsesMeetingMembershipHistoryAndAtomicVersion() throws Exception {
        var f=fixture(false);
        long id=createClub(f,40).get("id").asLong();
        data(put("/api/v1/clubs/"+id+"/membership"),f.pupil(),Map.of("joined",true));
        jdbc.update("UPDATE school_club_memberships SET joined_at=now()-interval '2 hours' WHERE club_id=?",id);
        long meeting=data(post("/api/v1/clubs/"+id+"/meetings"),f.teacher(),Map.of("title","Buổi thử",
                "startsAt",OffsetDateTime.now().minusHours(1),"endsAt",OffsetDateTime.now().minusMinutes(15),"location","Phòng CLB"))
                .get("id").asLong();
        var request=Map.of("version",0,"items",List.of(Map.of("studentId",f.pupil(),"status","PRESENT")));
        var attendance=data(put("/api/v1/clubs/"+id+"/meetings/"+meeting+"/attendance"),f.teacher(),request);
        assertThat(attendance.get("items").get(0).get("statusLabel").asText()).isEqualTo("Có mặt");
        mvc.perform(put("/api/v1/clubs/"+id+"/meetings/"+meeting+"/attendance").with(user(actor(f.teacher()))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(request)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_VERSION"));
        long stranger=person("student");
        mvc.perform(put("/api/v1/clubs/"+id+"/meetings/"+meeting+"/attendance").with(user(actor(f.teacher()))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("version",1,
                        "items",List.of(Map.of("studentId",f.pupil(),"status","ABSENT"),Map.of("studentId",stranger,"status","PRESENT"))))))
                .andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT status FROM school_club_attendance WHERE meeting_id=?",String.class,meeting)).isEqualTo("PRESENT");
    }

    @Test
    void bc01_reportsExcludeBaseDemoClassesAndIncludeM9Assets() throws Exception {
        var f=fixture(false);
        long excluded=jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level) VALUES (?,'DEMO-12A1',12) RETURNING id",Long.class,f.year());
        pupil(f.year(),excluded);
        long id=period(f);
        var detail=data(get("/api/v1/sdo-reports/periods/"+id),f.head(),null);
        var enrollment=detail.get("reports").get(0);
        assertThat(enrollment.get("asOfDate").asText()).isEqualTo(LocalDate.now().toString());
        assertThat(enrollment.get("source").asText()).contains("enrollments");
        assertThat(enrollment.get("rows").size()).isEqualTo(1);
        assertThat(enrollment.get("rows").get(0).get("students").asInt()).isEqualTo(1);
        assertThat(detail.get("reports").size()).isEqualTo(4);
        assertThat(detail.get("reports").get(3).get("source").asText()).contains("facility_assets");
    }

    @Test
    void bc02_reportingPermissionAndLockNeedsBoard() throws Exception {
        var f=fixture(false);
        long id=period(f);
        for(long denied:new long[]{person("admin"),f.teacher(),f.pupil()}){
            mvc.perform(get("/api/v1/sdo-reports/periods/"+id).with(user(actor(denied)))).andExpect(status().isForbidden());
        }
        long clerk=person("giao_vu");
        data(get("/api/v1/sdo-reports/periods/"+id),clerk,null);
        mvc.perform(post("/api/v1/sdo-reports/periods/"+id+"/lock").with(user(actor(clerk))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"version\":0}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/sdo-reports/periods/"+id+"/lock").with(user(actor(f.head()))).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"version\":99}")).andExpect(status().isConflict());
    }

    @Test
    void bc03_lockPreservesFourFormsAndExportShowsCutoff() throws Exception {
        var f=fixture(false);
        long id=period(f);
        var locked=data(post("/api/v1/sdo-reports/periods/"+id+"/lock"),f.head(),Map.of("version",0));
        String snapshot=locked.get("reports").toString();
        pupil(f.year(),f.classroom());
        assertThat(data(get("/api/v1/sdo-reports/periods/"+id),f.head(),null).get("reports").toString()).isEqualTo(snapshot);
        byte[] file=mvc.perform(get("/api/v1/sdo-reports/periods/"+id+"/export.xlsx").with(user(actor(f.head()))))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        try(var workbook=new XSSFWorkbook(new ByteArrayInputStream(file))){
            assertThat(workbook.getNumberOfSheets()).isEqualTo(4);
            assertThat(workbook.getSheetAt(0).getRow(2).getCell(0).getStringCellValue()).startsWith("Số liệu chốt ngày ");
        }
    }

    private Fixture fixture(boolean past) {
        LocalDate start=past?LocalDate.of(2025,9,1):LocalDate.now().minusMonths(1);
        LocalDate end=past?LocalDate.of(2026,5,31):LocalDate.now().plusMonths(8);
        long year=jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date) VALUES (?,?,?) RETURNING id",
                Long.class,"M12B-"+UUID.randomUUID(),start,end);
        long teacher=person("teacher");
        profile(teacher,"GIAO_VIEN");
        long head=person("hieu_truong");
        profile(head,"HIEU_TRUONG");
        long counselor=person("tu_van_tam_ly");
        profile(counselor,"NHAN_VIEN");
        long cls=jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'10A1',10,?) RETURNING id",
                Long.class,year,teacher);
        jdbc.update("INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,'gv_chunhiem','CLASS',?)",
                teacher,Long.toString(cls));
        return new Fixture(year,cls,teacher,head,counselor,pupil(year,cls));
    }

    private long person(String role) {
        String name="m12b_"+UUID.randomUUID().toString().replace("-","").substring(0,12);
        long id=jdbc.queryForObject("INSERT INTO users(username,email,full_name,password_hash) VALUES (?,?,'M12B fixture','x') RETURNING id",
                Long.class,name,name+"@example.test");
        jdbc.update("INSERT INTO user_role_scopes(user_id,role_id,scope_type,scope_id) VALUES (?,?,'GLOBAL','*')",id,role);
        return id;
    }

    private void profile(long id,String position) {
        jdbc.update("""
                INSERT INTO staff_profiles(user_id,staff_code,position,main_subject_id,professional_rank,degree)
                VALUES (?,?,?,?,'HANG_III','CU_NHAN')
                """,id,"M12B-CB-"+id,position,"GIAO_VIEN".equals(position)?"TOAN":null);
    }

    private long pupil(long year,long cls) {
        long id=person("student");
        jdbc.update("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,?,'2011-01-01','MALE',2026)",id,"M12B-HS-"+id);
        jdbc.update("INSERT INTO enrollments(student_id,academic_year_id,class_id,enroll_date) VALUES (?,?,?,?)",id,year,cls,LocalDate.now().minusMonths(2));
        return id;
    }

    private long period(Fixture f)throws Exception {
        return data(post("/api/v1/sdo-reports/periods"),f.head(),Map.of("yearId",f.year(),"title","Báo cáo thử",
                "kind","START_YEAR","asOfDate",LocalDate.now())).get("id").asLong();
    }

    private JsonNode createClub(Fixture f,int capacity)throws Exception {
        return data(post("/api/v1/clubs"),f.head(),Map.of("yearId",f.year(),"name","CLB thử nghiệm","leaderId",f.teacher(),
                "scheduleText","Thứ Bảy 8 giờ","capacity",capacity,"status","OPEN"));
    }

    private JsonNode book(Fixture f,long caller,OffsetDateTime starts)throws Exception {
        return data(post("/api/v1/counseling/appointments"),caller,booking(f,starts));
    }
    private Map<String,Object> booking(Fixture f,OffsetDateTime starts) {
        return Map.of("yearId",f.year(),"studentId",f.pupil(),"counselorId",f.counselor(),
                "startsAt",starts,"endsAt",starts.plusMinutes(30),"location","Phòng tư vấn");
    }
    private static String evaluation(long year,long teacher) {
        return "/api/v1/staff-evaluations/years/"+year+"/teachers/"+teacher;
    }
    private List<Map<String,String>> ratings(JsonNode detail,String level) {
        var values=new ArrayList<Map<String,String>>();
        for(var row:detail.get("criteria"))values.add(Map.of("criterionCode",row.get("code").asText(),"level",level));
        return values;
    }
    private UserPrincipal actor(long id) {em.clear();return UserPrincipal.create(users.findById(id).orElseThrow());}
    private JsonNode data(MockHttpServletRequestBuilder request,long id,Object body)throws Exception {
        request.with(user(actor(id)));
        if(body!=null)request.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body));
        return json.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()).get("data");
    }
}
