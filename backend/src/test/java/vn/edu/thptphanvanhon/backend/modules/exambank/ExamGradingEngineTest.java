package vn.edu.thptphanvanhon.backend.modules.exambank;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class ExamGradingEngineTest {

    @Test
    void gradesMcqTrueFalse4ShortAnswerAndEssayAccurately() {
        // 1. MCQ
        var mcqRight = ExamGradingEngine.gradeQuestion("MCQ", new BigDecimal("0.25"), "B", "b");
        assertThat(mcqRight.isCorrect()).isTrue();
        assertThat(mcqRight.score()).isEqualByComparingTo("0.25");

        var mcqWrong = ExamGradingEngine.gradeQuestion("MCQ", new BigDecimal("0.25"), "B", "A");
        assertThat(mcqWrong.isCorrect()).isFalse();
        assertThat(mcqWrong.score()).isEqualByComparingTo("0.00");

        // 2. TRUE_FALSE_4 (MOET 2025 rule: 1->10%, 2->25%, 3->50%, 4->100%)
        String key = "a:T,b:F,c:T,d:F";
        BigDecimal onePt = new BigDecimal("1.00");

        assertThat(ExamGradingEngine.gradeQuestion("TRUE_FALSE_4", onePt, key, "a:F,b:T,c:F,d:T").score())
                .isEqualByComparingTo("0.00");
        assertThat(ExamGradingEngine.gradeQuestion("TRUE_FALSE_4", onePt, key, "a:T,b:T,c:F,d:T").score())
                .isEqualByComparingTo("0.10");
        assertThat(ExamGradingEngine.gradeQuestion("TRUE_FALSE_4", onePt, key, "a:T,b:F,c:F,d:T").score())
                .isEqualByComparingTo("0.25");
        assertThat(ExamGradingEngine.gradeQuestion("TRUE_FALSE_4", onePt, key, "a:T,b:F,c:T,d:T").score())
                .isEqualByComparingTo("0.50");

        var tfAll4 = ExamGradingEngine.gradeQuestion("TRUE_FALSE_4", onePt, key, "{\"a\":true,\"b\":false,\"c\":true,\"d\":false}");
        assertThat(tfAll4.isCorrect()).isTrue();
        assertThat(tfAll4.score()).isEqualByComparingTo("1.00");

        // 3. SHORT_ANSWER (decimal comma/dot equivalence & pipe alternatives)
        assertThat(ExamGradingEngine.gradeQuestion("SHORT_ANSWER", new BigDecimal("0.50"), "2.5", " 2,50 ").isCorrect()).isTrue();
        assertThat(ExamGradingEngine.gradeQuestion("SHORT_ANSWER", new BigDecimal("0.50"), "axit axetic|ch3cooh", "CH3COOH").isCorrect()).isTrue();
        assertThat(ExamGradingEngine.gradeQuestion("SHORT_ANSWER", new BigDecimal("0.50"), "9", "8").isCorrect()).isFalse();

        // 4. ESSAY leaves score null for teacher manual grading
        var essay = ExamGradingEngine.gradeQuestion("ESSAY", new BigDecimal("2.00"), "Gợi ý chấm", "Bài làm tự luận của học sinh");
        assertThat(essay.score()).isNull();
        assertThat(essay.isCorrect()).isNull();
    }
}
