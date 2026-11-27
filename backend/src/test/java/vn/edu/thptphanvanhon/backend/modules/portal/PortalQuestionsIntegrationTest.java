package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "app.portal.news-sync.enabled=false", "app.public-base-url=http://127.0.0.1:5273"
})
@AutoConfigureMockMvc
@Transactional
class PortalQuestionsIntegrationTest extends AbstractIntegrationTest {

    private static final String API = "/api/v1/portal/questions";
    private static final String ORIGIN = "http://127.0.0.1:5273";
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String SUBJECT = "Câu hỏi từ dữ liệu kiểm thử M1";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    record Challenge(String token, String code) {
    }

    @Test
    void storesOnlyCorrectChallengeOnceAndSupportsFullNodePhoneWidth() throws Exception {
        var challenge = challenge();
        assertThat(jdbc.queryForObject("SELECT answer_hash FROM public_question_challenges WHERE token = ?",
                String.class, challenge.token())).isEqualTo(PortalQuestions.answerHash(challenge.token(), challenge.code()));
        String phone = "+84 (000) 000 0000 - 0 000 000";
        mvc.perform(submission(challenge.token(), challenge.code(), phone))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(challenge.token()));
        mvc.perform(submission(challenge.token(), challenge.code(), phone))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value(
                        "Mã bảo vệ sai, đã dùng hoặc đã hết hạn. Hãy đổi mã."));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM public_questions WHERE subject = ?", Integer.class, SUBJECT)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT phone FROM public_questions WHERE subject = ?", String.class, SUBJECT)).isEqualTo(phone);
    }

    @Test
    void rejectsWrongAndExpiredChallenges() throws Exception {
        var challenge = challenge();
        mvc.perform(submission(challenge.token(), "0", "")).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM public_question_challenges WHERE token = ?",
                Integer.class, challenge.token())).isEqualTo(1);
        jdbc.update("UPDATE public_question_challenges SET expires_at = clock_timestamp() - interval '1 second' WHERE token = ?",
                challenge.token());
        mvc.perform(submission(challenge.token(), challenge.code(), "")).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM public_questions WHERE subject = ?", Integer.class, SUBJECT)).isZero();
    }

    @Test
    void rateLimitsRepeatedSubmissionsUsingExistingCounter() throws Exception {
        for (int i = 0; i < 10; i++) {
            mvc.perform(request("{}")).andExpect(status().isBadRequest());
        }
        mvc.perform(request("{}")).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.error").isString());
    }

    @Test
    void rejectsWrongOriginBadJsonOversizedBodyAndWrongMethods() throws Exception {
        mvc.perform(post(API).contentType("application/json").header("Origin", "http://localhost")
                .content("{}")).andExpect(status().isForbidden());
        mvc.perform(request("{}").header("Sec-Fetch-Site", "cross-site")).andExpect(status().isForbidden());
        mvc.perform(request("{invalid")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Dữ liệu câu hỏi không hợp lệ."));
        mvc.perform(request("x".repeat(16385))).andExpect(status().isPayloadTooLarge());
        mvc.perform(get(API)).andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.error").value("Thao tác không hợp lệ"));
        mvc.perform(head(API + "/challenge")).andExpect(status().isMethodNotAllowed());
        mvc.perform(head("/api/v1/portal/search")).andExpect(status().isOk());
        mvc.perform(put("/api/v1/portal/search")).andExpect(status().isMethodNotAllowed())
                .andExpect(content().string("Method not allowed"));
    }

    private Challenge challenge() throws Exception {
        var response = mvc.perform(get(API + "/challenge")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store")).andReturn().getResponse();
        var parsed = JSON.readTree(response.getContentAsByteArray());
        String[] operands = parsed.path("prompt").asText().split(" ");
        int result = Integer.parseInt(operands[0]) + Integer.parseInt(operands[2]);
        return new Challenge(parsed.path("token").asText(), Integer.toString(result));
    }

    private MockHttpServletRequestBuilder submission(String token, String code, String phone) {
        return request(JSON.writeValueAsString(Map.of("token", token, "code", code, "email", "test@example.test",
                "phone", phone, "fullName", "Người kiểm thử", "address", "Địa chỉ giả lập",
                "subject", SUBJECT, "content", "Nội dung câu hỏi giả lập")));
    }

    private MockHttpServletRequestBuilder request(String body) {
        return post(API).contentType("application/json").header("Origin", ORIGIN).content(body);
    }
}
