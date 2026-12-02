package vn.edu.thptphanvanhon.backend.modules.ai;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ContextualPersonalAiTest {

    private final ObjectMapper mapper = new ObjectMapper();

    private static ChatbotPolicy policy() {
        try {
            return new ChatbotPolicy(new ObjectMapper());
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    private static UserPrincipal studentPrincipal() {
        return UserPrincipal.builder()
                .id(337L)
                .username("DS-HS-0337")
                .fullName("Đỗ Đức Bảo")
                .grants(List.of(GrantDto.builder().roleId("student").scopeType("SELF").scopeId("self").build()))
                .build();
    }

    @Test
    void anonymizeForLlmStripsAllPersonalIdentifiersWhileKeepingScores() {
        String raw = "Kết quả điểm đã công bố năm học **2026–2027** (Lớp **12A1**) của **Đỗ Đức Bảo (DS-HS-0337)**:\n"
                + "• **Toán**: TX HK1 [6.3, 7.4], GK HK1: **7.4**, CK HK1: **—**, ĐTB HK1: **Chưa tổng kết**\n"
                + "Liên hệ: 0901234567, email bao@demo.example.test, CCCD 079209001234, CB DS-CB-0005.";

        String clean = AiTextUtils.anonymizeForLlm(raw, "Đỗ Đức Bảo");

        assertThat(clean)
                .contains("6.3, 7.4")
                .contains("7.4")
                .contains("12A1")
                .doesNotContain("Đỗ Đức Bảo")
                .doesNotContain("DS-HS-0337")
                .doesNotContain("DS-CB-0005")
                .doesNotContain("0901234567")
                .doesNotContain("bao@demo.example.test")
                .doesNotContain("079209001234");
    }

    @Test
    void tier1NaturalPersonalReplyAnonymizesPiiPassesMultiTurnHistoryAndFallsBackOn503() throws Exception {
        AtomicInteger callCount = new AtomicInteger(0);
        AtomicInteger httpStatus = new AtomicInteger(200);
        AtomicReference<String> lastBody = new AtomicReference<>();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            callCount.incrementAndGet();
            lastBody.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            int st = httpStatus.get();
            byte[] resp = st == 200
                    ? """
                      {"candidates":[{"finishReason":"STOP","content":{"parts":[
                        {"thought":true,"text":"internal thought"},
                        {"text":"Điểm giữa kỳ 1 môn Toán của bạn là **7,4** nhé."}
                      ]}}]}
                      """.getBytes(StandardCharsets.UTF_8)
                    : "{\"error\":{\"code\":503,\"message\":\"Overloaded\"}}".getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json; charset=UTF-8");
            ex.sendResponseHeaders(st, resp.length);
            ex.getResponseBody().write(resp);
            ex.close();
        });
        server.start();

        try {
            int port = server.getAddress().getPort();
            GeminiLlmClient naturalClient = new GeminiLlmClient(
                    mapper, null, "gemini", "mock-key", "gemini-4-hydrogen", "http://127.0.0.1:" + port,
                    "", "claude-sonnet-4-5", "https://api.anthropic.com",
                    "", "gpt-4.1-mini", "https://api.openai.com",
                    false, 500, true);

            PersonalToolsService personalTools = mock(PersonalToolsService.class);
            SchoolKnowledgeSearchService knowledgeSearch = mock(SchoolKnowledgeSearchService.class);
            AiService service = new AiService(
                    mock(AiGateway.class), mock(KnowledgeGuard.class), null, mapper,
                    mock(AcademicAccess.class), policy(), personalTools, knowledgeSearch, naturalClient);

            UserPrincipal student = studentPrincipal();
            var gradeTable = new AiService.StructuredData(
                    "TABLE",
                    "Điểm các môn đã công bố — 12A1 (2026-2027)",
                    List.of("Môn học", "ĐĐGtx (HK1)", "Giữa kỳ (HK1)", "Cuối kỳ (HK1)", "ĐTB HK1", "ĐTB HK2", "Cả năm"),
                    List.of(List.of("Toán", "6.3, 7.4, —, —, —", "7.4", "—", "Chưa tổng kết", "Chưa công bố", "—")),
                    List.of());
            var rawGradeAns = new AiService.Answer(
                    UUID.randomUUID(),
                    "Kết quả điểm đã công bố năm học **2026–2027** (Lớp **12A1**) của **Đỗ Đức Bảo (DS-HS-0337)**:\n• **Toán**: TX HK1 [6.3, 7.4], GK HK1: **7.4**, CK HK1: **—**, ĐTB HK1: **Chưa tổng kết**",
                    List.of(), false, false, "ANSWERED", "PERSONAL_DATA", "school-ai-v2",
                    1, false, null, AiTextUtils.DISCLAIMER, gradeTable, List.of());
            when(personalTools.tryAnswerPersonalQuestion(anyString(), isNull(), anyList(), eq(student)))
                    .thenReturn(Optional.of(rawGradeAns));

            List<AiService.SessionTurn> history = List.of(
                    new AiService.SessionTurn(
                            "điểm toán của tôi bao nhiêu",
                            rawGradeAns.answer(),
                            "ANSWERED", "PERSONAL_DATA", 1, "2026-12-01T16:00:00+07:00"));

            // 1. Lượt 2 hỏi đúng điểm giữa kì -> gọi Gemini kèm ngữ cảnh ẩn danh & lịch sử, KHÔNG lộ tên/mã HS!
            AiService.Answer naturalAns = service.ask("điểm giữa kì bao nhiêu toán á", "ASK", null, history, student);
            assertThat(callCount.get()).isEqualTo(1);
            assertThat(naturalAns.status()).isEqualTo("ANSWERED");
            assertThat(naturalAns.answerMode()).isEqualTo("PERSONAL_DATA");
            assertThat(naturalAns.tier()).isEqualTo(1);
            assertThat(naturalAns.llmUsed()).isTrue();
            assertThat(naturalAns.llmModel()).isEqualTo("gemini-4-hydrogen");
            assertThat(naturalAns.answer()).isEqualTo("Điểm giữa kỳ 1 môn Toán của bạn là **7,4** nhé.");
            assertThat(naturalAns.structuredData()).isEqualTo(gradeTable);

            JsonNode sent = mapper.readTree(lastBody.get());
            assertThat(sent.path("contents").size()).isEqualTo(3); // 1 history pair (user + model) + current user
            String sentRaw = lastBody.get();
            assertThat(sentRaw).contains("7.4").contains("6.3");
            assertThat(sentRaw).doesNotContain("Đỗ Đức Bảo").doesNotContain("DS-HS-0337");

            // 2. Khi Gemini trả HTTP 503 -> rơi êm về câu trả lời Tầng 1 gốc, không lỗi!
            httpStatus.set(503);
            AiService.Answer fallbackAns = service.ask("điểm giữa kì bao nhiêu toán á", "ASK", null, history, student);
            assertThat(fallbackAns.llmUsed()).isFalse();
            assertThat(fallbackAns.answerMode()).isEqualTo("PERSONAL_DATA");
            assertThat(fallbackAns.answer()).contains("7.4");

            // 3. Cảnh báo y tế / bảng chứa họ tên nhiều HS / câu bị từ chối -> KHÔNG BAO GIỜ gọi Gemini!
            httpStatus.set(200);
            int beforeBlocked = callCount.get();
            var healthAns = new AiService.Answer(
                    UUID.randomUUID(), "Cảnh báo y tế an toàn Lớp 12A1", List.of(), false, false,
                    "ANSWERED", "PERSONAL_DATA", "school-ai-v2", 1, false, null, AiTextUtils.DISCLAIMER,
                    new AiService.StructuredData("TABLE", "Y tế", List.of("Mã HS", "Họ và tên", "Dị ứng"),
                            List.of(List.of("DS-HS-0337", "Đỗ Đức Bảo", "Hải sản")), List.of()), List.of());
            when(personalTools.tryAnswerPersonalQuestion(contains("dị ứng"), isNull(), anyList(), eq(student)))
                    .thenReturn(Optional.of(healthAns));
            AiService.Answer healthOut = service.ask("Cảnh báo dị ứng của lớp?", "ASK", null, List.of(), student);
            assertThat(healthOut.llmUsed()).isFalse();

            var refusedAns = new AiService.Answer(
                    null, "Không có quyền", List.of(), true, false,
                    "FORBIDDEN_SCOPE", "POLICY", "school-ai-v2", 0, false, null, AiTextUtils.DISCLAIMER, null, List.of());
            when(personalTools.tryAnswerPersonalQuestion(contains("bạn khác"), isNull(), anyList(), eq(student)))
                    .thenReturn(Optional.of(refusedAns));
            AiService.Answer refusedOut = service.ask("Điểm của bạn khác?", "ASK", null, List.of(), student);
            assertThat(refusedOut.refused()).isTrue();
            assertThat(callCount.get()).isEqualTo(beforeBlocked);

            // 4. Hỏi nối tiếp ngữ cảnh / học tập mở không khớp 13 từ khóa cứng -> Gemini trả lời theo ngữ cảnh!
            when(personalTools.tryAnswerPersonalQuestion(contains("so sánh"), isNull(), anyList(), eq(student)))
                    .thenReturn(Optional.empty());
            when(knowledgeSearch.search(contains("so sánh"), eq(student), anyInt())).thenReturn(List.of());
            AiService.Answer openStudy = service.ask("Hãy so sánh nguyên phân và giảm phân ngắn gọn", "ASK", null, history, student);
            assertThat(openStudy.status()).isEqualTo("ANSWERED");
            assertThat(openStudy.answerMode()).isEqualTo("LLM_GEMINI");
            assertThat(openStudy.llmUsed()).isTrue();
            assertThat(callCount.get()).isEqualTo(beforeBlocked + 1);

            // 5. Khách công khai (publicView) KHÔNG được dùng nhánh contextual mở này!
            when(knowledgeSearch.search(contains("so sánh"), isNull(), anyInt())).thenReturn(List.of());
            AiService.Answer guestOpen = service.askPublic("Hãy so sánh nguyên phân và giảm phân ngắn gọn", null, false);
            assertThat(guestOpen.refused()).isTrue();
            assertThat(guestOpen.llmUsed()).isFalse();
            assertThat(callCount.get()).isEqualTo(beforeBlocked + 1);
        } finally {
            server.stop(0);
        }
    }
}
