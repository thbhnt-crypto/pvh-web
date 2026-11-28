package vn.edu.thptphanvanhon.backend.modules.library;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class PhysicalLibraryIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;

    @Test
    void circulationEnforcesNv06LateDaysLimitsCardLockReissueDbConstraintsAndDailyJob() throws Exception {
        long librarianId = createUser("m4_phys_tt");
        long student1 = createUser("m4_phys_hs1");
        long student2 = createUser("m4_phys_hs2");

        jdbc.update("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,'M4-PHS-1','2009-04-10','NAM',2024),(?,'M4-PHS-2','2009-05-12','NU',2024)",
                student1, student2);
        long yearId = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date) VALUES ('M4-LIB-2026','2026-09-05','2027-05-31') RETURNING id", Long.class);
        long classId = jdbc.queryForObject("INSERT INTO classes(academic_year_id,name,grade_level) VALUES (?,'M4-12A1',12) RETURNING id", Long.class, yearId);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING'),(?,?,?,'STUDYING')",
                student1, classId, yearId, student2, classId, yearId);

        UserPrincipal pLib = actor(librarianId, "thu_thu", "GLOBAL", "*");
        UserPrincipal pStudent1 = actor(student1, "student", "SELF", "self");
        UserPrincipal pStudent2 = actor(student2, "student", "SELF", "self");

        // 1. Tạo đầu sách giấy kèm 5 bản sách
        String titleRes = mvc.perform(with(post("/api/v1/library/physical/titles").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"externalId":"M4-TEST-BOOK-01","isbn":"978-604-0-99999-1","title":"Tuyển tập Toán THPT",
                                 "authors":"Nguyễn Văn Toán","publisher":"NXB Giáo dục","publishYear":2025,"category":"THAM_KHAO","grade":12,
                                 "initialCopies":[
                                   {"barcode":"M4-BC-01","source":"MUA","condition":"NEW"},
                                   {"barcode":"M4-BC-02","source":"MUA","condition":"GOOD"},
                                   {"barcode":"M4-BC-03","source":"MUA","condition":"GOOD"},
                                   {"barcode":"M4-BC-04","source":"TANG","condition":"GOOD"},
                                   {"barcode":"M4-BC-05","source":"MUA","condition":"WORN"}
                                 ]}
                                """), pLib))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.totalCopies").value(5))
                .andExpect(jsonPath("$.data.availableCopies").value(5))
                .andReturn().getResponse().getContentAsString();
        long titleId = json.readTree(titleRes).get("data").get("id").asLong();

        // 2. Cấp thẻ cho HS1 & HS2; thử cấp thẻ thứ 2 cho HS1 -> 409
        String c1Res = mvc.perform(with(post("/api/v1/library/cards").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":" + student1 + ",\"cardNo\":\"M4-CARD-HS1\"}"), pLib))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andReturn().getResponse().getContentAsString();
        long card1Id = json.readTree(c1Res).get("data").get("id").asLong();

        mvc.perform(with(post("/api/v1/library/cards").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":" + student1 + "}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_CARD_ALREADY_EXISTS"));

        String c2Res = mvc.perform(with(post("/api/v1/library/cards").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":" + student2 + ",\"cardNo\":\"M4-CARD-HS2\"}"), pLib))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long card2Id = json.readTree(c2Res).get("data").get("id").asLong();

        // 3. NV-06: HS1 đăng ký mượn -> Thủ thư duyệt -> Giao sách tại quầy (20 ngày trước, hạn 14 ngày) -> Trả trễ 6 ngày -> lateDays = 6
        String reqRes = mvc.perform(with(post("/api/v1/library/loan-requests").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titleId\":" + titleId + ",\"notes\":\"Mượn ôn thi\"}"), pStudent1))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn().getResponse().getContentAsString();
        long reqId = json.readTree(reqRes).get("data").get("id").asLong();

        mvc.perform(with(put("/api/v1/library/loan-requests/" + reqId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"APPROVE\"}"), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cardNo":"M4-CARD-HS1","barcode":"M4-BC-01","requestId":%d,"borrowedAt":"2026-10-01"}
                                """.formatted(reqId)), pLib))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("BORROWED"));

        // Ràng buộc 1 lượt chưa trả mỗi bản sách: HS2 quét cùng bản M4-BC-01 -> 409 LIBRARY_COPY_UNAVAILABLE
        mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardNo\":\"M4-CARD-HS2\",\"barcode\":\"M4-BC-01\"}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_COPY_UNAVAILABLE"));

        // Kiểm tra trực tiếp partial unique index uq_loans_one_open_per_copy ở mức PostgreSQL (dùng SAVEPOINT để không hủy transaction test ngoài)
        long copy1Id = jdbc.queryForObject("SELECT id FROM book_copies WHERE barcode='M4-BC-01'", Long.class);
        jdbc.execute("SAVEPOINT sp_uq_loan");
        try {
            assertThatThrownBy(() -> jdbc.update(
                    "INSERT INTO loans(card_id,copy_id,borrowed_at,due_at,status) VALUES (?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP + INTERVAL '14 days','BORROWED')",
                    card2Id, copy1Id))
                    .isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            jdbc.execute("ROLLBACK TO SAVEPOINT sp_uq_loan");
        }

        // Trả sách ngày 2026-10-21 (mượn 2026-10-01 -> hạn 2026-10-15 -> trễ đúng 6 ngày!)
        mvc.perform(with(post("/api/v1/library/circulation/return").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"barcode\":\"M4-BC-01\",\"returnCondition\":\"GOOD\",\"returnedAt\":\"2026-10-21\"}"), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RETURNED"))
                .andExpect(jsonPath("$.data.lateDays").value(6));

        // 4. Khóa thẻ bị chặn -> Mở khóa -> Cấp lại thẻ vô hiệu thẻ cũ
        mvc.perform(with(post("/api/v1/library/cards/" + card1Id + "/lock").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Chờ xác minh\"}"), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("LOCKED"));

        mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardNo\":\"M4-CARD-HS1\",\"barcode\":\"M4-BC-02\"}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_CARD_LOCKED"));

        mvc.perform(with(post("/api/v1/library/cards/" + card1Id + "/unlock").with(csrf()), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ACTIVE"));

        String reissueRes = mvc.perform(with(post("/api/v1/library/cards/" + card1Id + "/reissue").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Mất thẻ cũ\"}"), pLib))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andExpect(jsonPath("$.data.replacedCardId").value(card1Id))
                .andReturn().getResponse().getContentAsString();
        String newCardNo = json.readTree(reissueRes).get("data").get("cardNo").asText();

        // Quét thẻ cũ đã cấp lại -> 409 LIBRARY_CARD_REPLACED
        mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardNo\":\"M4-CARD-HS1\",\"barcode\":\"M4-BC-02\"}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_CARD_REPLACED"));

        // 5. Vượt hạn mức tối đa 3 cuốn của thẻ STUDENT -> cuốn thứ 4 bị chặn 409 LIBRARY_MAX_LOANS_EXCEEDED
        for (String bc : List.of("M4-BC-01", "M4-BC-02", "M4-BC-03")) {
            mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"cardNo\":\"" + newCardNo + "\",\"barcode\":\"" + bc + "\"}"), pLib))
                    .andExpect(status().isCreated());
        }
        mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardNo\":\"" + newCardNo + "\",\"barcode\":\"M4-BC-04\"}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_MAX_LOANS_EXCEEDED"));

        // 6. Tác vụ hằng ngày: BORROWED quá hạn -> OVERDUE, thẻ hết hạn -> EXPIRED, gửi mail nhắc trước hạn 2 ngày
        Instant yesterday = Instant.now().minus(3, ChronoUnit.DAYS);
        Instant tomorrow = Instant.now().plus(1, ChronoUnit.DAYS);
        jdbc.update("UPDATE loans SET due_at = ? WHERE copy_id = (SELECT id FROM book_copies WHERE barcode='M4-BC-01') AND status='BORROWED'",
                Timestamp.from(yesterday));
        jdbc.update("UPDATE loans SET due_at = ? WHERE copy_id = (SELECT id FROM book_copies WHERE barcode='M4-BC-02') AND status='BORROWED'",
                Timestamp.from(tomorrow));
        jdbc.update("UPDATE library_cards SET expires_at = ? WHERE id = ?", Timestamp.from(yesterday), card2Id);

        mvc.perform(with(post("/api/v1/library/maintenance/run-daily").with(csrf()), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overdueMarked").value(1))
                .andExpect(jsonPath("$.data.cardsExpired").value(1))
                .andExpect(jsonPath("$.data.remindersSent").value(1));

        // Chạy lại lần 2 trong ngày không gửi trùng email nhắc
        mvc.perform(with(post("/api/v1/library/maintenance/run-daily").with(csrf()), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.remindersSent").value(0));

        Integer mailCnt = jdbc.queryForObject(
                "SELECT count(*) FROM mail_deliveries WHERE recipient = 'm4_phys_hs1@demo.example.test'", Integer.class);
        assertThat(mailCnt).isEqualTo(1);

        // 7. Hồ sơ HS tab /library trả đủ lịch sử mượn sách
        mvc.perform(with(get("/api/v1/profiles/students/" + student1 + "/library"), pStudent1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(4));

        // 8. Quy định mượn SGK theo năm học: mượn đầu sách category='SGK' ngày 2026-10-05 -> hạn trả cuối năm học 2027-05-31
        mvc.perform(with(post("/api/v1/library/physical/titles").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"externalId":"M4-TEST-SGK-01","title":"SGK Toán 12 Tập 1","authors":"Bộ GD&ĐT",
                                 "publisher":"NXB Giáo dục","publishYear":2025,"category":"SGK","grade":12,
                                 "initialCopies":[{"barcode":"M4-SGK-BC-01","source":"MUA","condition":"NEW"}]}
                                """), pLib))
                .andExpect(status().isCreated());
        long student3 = createUser("m4_phys_hs3");
        jdbc.update("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,'M4-PHS-3','2009-06-20','NAM',2024)", student3);
        mvc.perform(with(post("/api/v1/library/cards").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":" + student3 + ",\"cardNo\":\"M4-CARD-HS3\"}"), pLib))
                .andExpect(status().isCreated());
        String sgkLoanRes = mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardNo\":\"M4-CARD-HS3\",\"barcode\":\"M4-SGK-BC-01\",\"borrowedAt\":\"2026-10-05\"}"), pLib))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String sgkDueAt = json.readTree(sgkLoanRes).get("data").get("dueAt").asText();
        assertThat(sgkDueAt).startsWith("2027-05-31");

        // 9. Dashboard Thủ thư trả đồng thời cấu trúc lồng và các trường phẳng camelCase cho LibrarianCirculationPanel
        mvc.perform(with(get("/api/v1/library/admin/dashboard"), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalCopies").isNumber())
                .andExpect(jsonPath("$.data.availableCopies").isNumber())
                .andExpect(jsonPath("$.data.borrowedCopies").isNumber())
                .andExpect(jsonPath("$.data.pendingRequestsCount").isNumber())
                .andExpect(jsonPath("$.data.overdueLoansCount").isNumber());

        // 10. Vòng 2 ca biên thư viện:
        // (a) Đang giữ sách OVERDUE (HS1 đang có M4-BC-01 OVERDUE) -> dù trả bớt 1 cuốn để dưới hạn mức 3 cuốn vẫn bị chặn mượn mới (409 LIBRARY_HAS_OVERDUE_LOANS)
        mvc.perform(with(post("/api/v1/library/circulation/return").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"barcode\":\"M4-BC-03\",\"returnCondition\":\"GOOD\"}"), pLib))
                .andExpect(status().isOk());
        mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardNo\":\"" + newCardNo + "\",\"barcode\":\"M4-BC-04\"}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_HAS_OVERDUE_LOANS"));

        // (b) Gia hạn khi đang quá hạn -> 409 LIBRARY_LOAN_OVERDUE
        Long overdueLoanId = jdbc.queryForObject(
                "SELECT l.id FROM loans l JOIN book_copies bc ON bc.id = l.copy_id WHERE bc.barcode = 'M4-BC-01' AND l.status = 'OVERDUE'",
                Long.class);
        mvc.perform(with(post("/api/v1/library/loans/" + overdueLoanId + "/renew").with(csrf()), pStudent1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_LOAN_OVERDUE"));

        // (c) Thẻ hết hạn đúng ngày hôm nay (00:05 sáng giờ VN) vẫn còn hiệu lực trong ngày; cấp lại thẻ khi đang mượn sách vẫn gia hạn được lượt mượn cũ!
        long student4 = createUser("m4_phys_hs4");
        jdbc.update("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,'M4-PHS-4','2009-07-20','NU',2024)", student4);
        UserPrincipal pStudent4 = actor(student4, "student", "SELF", "self");
        String c4Res = mvc.perform(with(post("/api/v1/library/cards").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":" + student4 + ",\"cardNo\":\"M4-CARD-HS4\"}"), pLib))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long card4Id = json.readTree(c4Res).get("data").get("id").asLong();
        Instant todayMorningVn = java.time.LocalDate.now(PhysicalLibraryService.VN_ZONE).atTime(0, 5).atZone(PhysicalLibraryService.VN_ZONE).toInstant();
        jdbc.update("UPDATE library_cards SET expires_at = ? WHERE id = ?", Timestamp.from(todayMorningVn), card4Id);

        String hs4LoanRes = mvc.perform(with(post("/api/v1/library/circulation/checkout").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardNo\":\"M4-CARD-HS4\",\"barcode\":\"M4-BC-04\"}"), pLib))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long hs4LoanId = json.readTree(hs4LoanRes).get("data").get("id").asLong();

        // Chặn cấp lại thẻ đang LOCKED
        mvc.perform(with(post("/api/v1/library/cards/" + card4Id + "/lock").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Tạm khóa\"}"), pLib))
                .andExpect(status().isOk());
        mvc.perform(with(post("/api/v1/library/cards/" + card4Id + "/reissue").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Thử lách khóa\"}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_CARD_LOCKED"));
        mvc.perform(with(post("/api/v1/library/cards/" + card4Id + "/unlock").with(csrf()), pLib))
                .andExpect(status().isOk());

        // Cấp lại thẻ khi đang giữ sách M4-BC-04 -> gia hạn lần 1 thành công, gia hạn lần 2 vượt maxRenewals=1 -> 409 LIBRARY_RENEWAL_LIMIT_REACHED
        mvc.perform(with(post("/api/v1/library/cards/" + card4Id + "/reissue").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Hỏng thẻ khi đang mượn sách\"}"), pLib))
                .andExpect(status().isCreated());
        mvc.perform(with(post("/api/v1/library/loans/" + hs4LoanId + "/renew").with(csrf()), pStudent4))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.renewCount").value(1));
        mvc.perform(with(post("/api/v1/library/loans/" + hs4LoanId + "/renew").with(csrf()), pStudent4))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LIBRARY_RENEWAL_LIMIT_REACHED"));

        // (d) Báo mất sách rồi quét trả sách -> 409 LOAN_REPORTED_LOST (không trả 404 gây hiểu nhầm)
        mvc.perform(with(post("/api/v1/library/loans/" + hs4LoanId + "/report-lost").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Làm mất sách\"}"), pLib))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("LOST"));
        mvc.perform(with(post("/api/v1/library/circulation/return").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"barcode\":\"M4-BC-04\",\"returnCondition\":\"GOOD\"}"), pLib))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LOAN_REPORTED_LOST"));
    }

    private long createUser(String username) {
        return jdbc.queryForObject("INSERT INTO users(username,email,password_hash,full_name) VALUES (?,?,?,?) RETURNING id",
                Long.class, username, username + "@demo.example.test", "disabled", "Kiểm thử " + username);
    }

    private static UserPrincipal actor(long id, String role, String scopeType, String scopeId) {
        return UserPrincipal.builder()
                .id(id).username("u" + id).fullName("User " + id).status("ACTIVE").securityVersion(1L)
                .grants(List.of(new GrantDto(role, scopeType, scopeId)))
                .permissions(List.of()).authorities(List.of()).build();
    }

    private static MockHttpServletRequestBuilder with(MockHttpServletRequestBuilder req, UserPrincipal actor) {
        return req.with(authentication(new UsernamePasswordAuthenticationToken(actor, null, List.of())));
    }
}
