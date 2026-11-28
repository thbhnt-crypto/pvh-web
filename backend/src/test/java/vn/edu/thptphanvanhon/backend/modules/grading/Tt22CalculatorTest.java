package vn.edu.thptphanvanhon.backend.modules.grading;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.*;

class Tt22CalculatorTest {
    private static final LearningRules LEARNING = new LearningRules(6, number("6.5"), number("8"),
            number("5"), number("6.5"), number("3.5"), number("5"), 1, 2);
    private static final AwardRules AWARDS = new AwardRules(number("9"), 6);
    private static final PromotionRules PROMOTION = new PromotionRules(45);

    record Paper(String student, List<Attempt> tx1, Periodic mid1, Periodic final1, String hk1,
                 List<Attempt> tx2, Periodic mid2, Periodic final2, String hk2, String annual,
                 String otherScores, Comment comment, Level learning, Award award) {
        @Override
        public String toString() {
            return student;
        }
    }

    static Stream<Paper> papers() {
        return Stream.of(
                new Paper("HS1", tx("9 9 10 8"), test("9"), test("9"), "9.0",
                        tx("9 9 9 10"), test("9"), test("10"), "9.4", "9.3", "9 9.1 9.2 9.3 9.4", Comment.DAT, Level.TOT, Award.HS_XUAT_SAC),
                new Paper("HS2", tx("8 9 8"), test("7"), test("9"), "8.3",
                        tx("9 9 8"), test("8"), test("8"), "8.3", "8.3", "8 8.6 8.7 9.2 8.1", Comment.DAT, Level.TOT, Award.HS_GIOI),
                new Paper("HS3", tx("7 8"), new Periodic(missing(Absence.EXCUSED), scored("6")), test("8"), "7.3",
                        tx("7 7"), test("7"), test("7"), "7.0", "7.1", "6.5 7.5 7.4 8.2 6.8", Comment.DAT, Level.KHA, null),
                new Paper("HS4", tx("8 7"), new Periodic(missing(Absence.UNEXCUSED), null), test("6"), "4.7",
                        tx("6 6"), test("6"), test("6"), "6.0", "5.6", "5 5.3 6.2 6.6 7.3", Comment.CHUA_DAT, Level.DAT, null),
                new Paper("HS5", tx("7 8 8 9"), test("7"), new Periodic(missing(Absence.EXCUSED), null), null,
                        tx("8 8 8 8"), test("8"), test("8"), "8.0", null, "8 8 8 8 8", Comment.DAT, null, null));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("papers")
    void matchesHandCalculatedSemesterYearLevelAndAward(Paper sample) {
        Result hk1 = semester(Mode.SCORE, sample.tx1.size(), sample.tx1, sample.mid1, sample.final1);
        Result hk2 = semester(Mode.SCORE, sample.tx2.size(), sample.tx2, sample.mid2, sample.final2);
        Result annual = year(Mode.SCORE, hk1, hk2);
        assertThat(hk1.average()).isEqualTo(number(sample.hk1));
        assertThat(hk2.average()).isEqualTo(number(sample.hk2));
        assertThat(annual.average()).isEqualTo(number(sample.annual));

        List<Result> results = new ArrayList<>(List.of(annual, new Result(null, sample.comment, true)));
        for (String score : sample.otherScores.split(" ")) {
            results.add(new Result(number(score), null, true));
        }
        Level level = learning(results, LEARNING);
        assertThat(level).isEqualTo(sample.learning);
        assertThat(award(level, Level.TOT, results, AWARDS)).isEqualTo(sample.award);
    }

    @Test
    void supportsCommentSubjectAndRequiredRegularCount() {
        var passed = new Attempt(null, Comment.DAT, Absence.NONE);
        var failed = new Attempt(null, Comment.CHUA_DAT, Absence.NONE);
        var progress = semester(Mode.COMMENT, 2, List.of(passed, passed), new Periodic(failed, null), new Periodic(passed, null));
        assertThat(progress).isEqualTo(new Result(null, Comment.CHUA_DAT, true));
        var recovered = semester(Mode.COMMENT, 2, List.of(passed, passed), new Periodic(passed, null), new Periodic(passed, null));
        assertThat(year(Mode.COMMENT, progress, recovered)).isEqualTo(new Result(null, Comment.DAT, true));
        assertThat(semester(Mode.COMMENT, 2, List.of(passed), new Periodic(passed, null), new Periodic(passed, null)).complete()).isFalse();
        assertThat(regularCount(Mode.COMMENT, 105)).isEqualTo(2);
        assertThat(regularCount(Mode.SCORE, 35)).isEqualTo(2);
        assertThat(regularCount(Mode.SCORE, 36)).isEqualTo(3);
        assertThat(regularCount(Mode.SCORE, 70)).isEqualTo(3);
        assertThat(regularCount(Mode.SCORE, 71)).isEqualTo(4);
    }

    @Test
    void enforcesTt22Article9Clause3SingleSubjectAdjustmentAndCombinedSummerPromotion() {
        // Ca 1 (Khoản 3 Điều 9 TT22/2021): Tốt -> Chưa đạt chỉ do 1 môn < 3.5 => nâng lên mức liền kề của Chưa đạt là Đạt
        List<Result> totToChuaDat = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            totToChuaDat.add(new Result(number("8.5"), null, true));
        }
        totToChuaDat.add(new Result(number("3.0"), null, true));
        assertThat(learning(totToChuaDat, LEARNING)).isEqualTo(Level.DAT);

        // Ca 2 (Khoản 3 Điều 9 TT22/2021): Tốt -> Đạt chỉ do 1 môn (4.0 thuộc [3.5, 5.0) hoặc 1 môn nhận xét Chưa đạt) => nâng lên Khá
        List<Result> totToDatByScore = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            totToDatByScore.add(new Result(number("8.5"), null, true));
        }
        totToDatByScore.add(new Result(number("4.0"), null, true));
        assertThat(learning(totToDatByScore, LEARNING)).isEqualTo(Level.KHA);

        List<Result> totToDatByComment = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            totToDatByComment.add(new Result(number("8.5"), null, true));
        }
        totToDatByComment.add(new Result(null, Comment.CHUA_DAT, true));
        assertThat(learning(totToDatByComment, LEARNING)).isEqualTo(Level.KHA);

        // Ca 3 (Khoản 3 Điều 9 TT22/2021): Khá -> Chưa đạt chỉ do 1 môn < 3.5 => nâng lên Đạt
        List<Result> khaToChuaDat = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            khaToChuaDat.add(new Result(number("7.0"), null, true));
        }
        khaToChuaDat.add(new Result(number("3.0"), null, true));
        assertThat(learning(khaToChuaDat, LEARNING)).isEqualTo(Level.DAT);

        // Ca 4: Tụt do 2 môn học => KHÔNG được điều chỉnh
        totToChuaDat.add(new Result(number("3.0"), null, true));
        assertThat(learning(totToChuaDat, LEARNING)).isEqualTo(Level.CHUA_DAT);
        totToDatByScore.add(new Result(number("4.2"), null, true));
        assertThat(learning(totToDatByScore, LEARNING)).isEqualTo(Level.DAT);

        assertThat(yearConduct(Level.CHUA_DAT, Level.TOT)).isEqualTo(Level.KHA);
        assertThat(yearConduct(Level.TOT, Level.DAT)).isEqualTo(Level.KHA);
        assertThat(yearConduct(Level.CHUA_DAT, Level.KHA)).isEqualTo(Level.DAT);
        assertThat(promotion(Level.TOT, Level.TOT, 45, PROMOTION)).isEqualTo(Promotion.LEN_LOP);
        assertThat(promotion(Level.TOT, Level.TOT, 46, PROMOTION)).isEqualTo(Promotion.O_LAI);
        assertThat(promotion(Level.TOT, Level.CHUA_DAT, 0, PROMOTION)).isEqualTo(Promotion.REN_LUYEN_HE);
        assertThat(promotion(Level.CHUA_DAT, Level.DAT, 0, PROMOTION)).isEqualTo(Promotion.KIEM_TRA_LAI);
        // TT22 Điều 12–14: cả rèn luyện Chưa đạt và học tập Chưa đạt (nghỉ <= 45 buổi) -> vừa rèn luyện hè vừa kiểm tra lại
        assertThat(promotion(Level.CHUA_DAT, Level.CHUA_DAT, 10, PROMOTION)).isEqualTo(Promotion.REN_LUYEN_HE_VA_KIEM_TRA_LAI);
    }

    private static BigDecimal number(String value) {
        return value == null ? null : new BigDecimal(value);
    }

    private static Attempt scored(String value) {
        return new Attempt(number(value), null, Absence.NONE);
    }

    private static Attempt missing(Absence absence) {
        return new Attempt(null, null, absence);
    }

    private static Periodic test(String value) {
        return new Periodic(scored(value), null);
    }

    private static List<Attempt> tx(String values) {
        return Arrays.stream(values.split(" ")).map(Tt22CalculatorTest::scored).toList();
    }
}
