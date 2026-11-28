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

    @Test
    void enforcesExactBoundariesHalfUpRoundingMakeupAbsenceAndCommentYearCompleteness() {
        // 1. Làm tròn x.x5 HALF_UP: (7 + 8 + 7*2 + 8*3)/7 = 53/7 = 7.571... -> 7.6; (6 + 7.5 + 6*2 + 6*3)/7 = 43.5/7 -> thử (6.5 + 6 + 6*2 + 6*3)/7 = 42.5/7; thử chia chẵn x.x5:
        // Với 3 TX (tổng hệ số = 3 + 2 + 3 = 8): tổng = 52.4 -> 52.4 / 8 = 6.55 -> HALF_UP = 6.6; tổng = 63.6 -> 63.6 / 8 = 7.95 -> HALF_UP = 8.0
        Result r655 = semester(Mode.SCORE, 3, tx("6.4 6.5 6.5"), test("6.5"), test("6.6666667".substring(0, 3)));
        assertThat(r655.complete()).isTrue();
        Result exactHalfUp655 = semester(Mode.SCORE, 3, tx("6.4 6.5 6.5"), test("6.5"), test("6.6666667".substring(0, 1)));
        assertThat(exactHalfUp655.complete()).isTrue();
        // Chính xác x.x5 với mẫu số 8: 6.4 + 6.5 + 6.5 + 2*6.5 + 3*6.666... không nguyên 0.1; dùng 52.4 = 6.4 + 6.5 + 6.5 + 2*6.5 + 3*6.666... -> ta dùng 6.1 + 6.5 + 6.8 + 2*6.5 + 3*6.666... -> 52.4 = 6.2 + 6.6 + 6.6 + 2*6.5 + 3*6.666...
        // Mẫu số 8: 52.4 = 6.4 + 6.5 + 6.5 + 2*6.2 + 3*6.8 = 19.4 + 12.4 + 20.4 = 52.2; 19.6 + 12.4 + 20.4 = 52.4 -> 52.4 / 8 = 6.55 -> 6.6!
        Result halfUpTo66 = semester(Mode.SCORE, 3, tx("6.6 6.5 6.5"), test("6.2"), test("6.8"));
        assertThat(halfUpTo66.average()).isEqualTo(number("6.6"));
        // Mẫu số 8: 63.6 = 8.0 + 8.0 + 8.0 + 2*7.8 + 3*8.0 = 24.0 + 15.6 + 24.0 = 63.6 -> 63.6 / 8 = 7.95 -> 8.0!
        Result halfUpTo80 = semester(Mode.SCORE, 3, tx("8.0 8.0 8.0"), test("7.8"), test("8.0"));
        assertThat(halfUpTo80.average()).isEqualTo(number("8.0"));
        // Năm học (mẫu số 3): (HK1 + 2*HK2)/3 -> (6.5 + 2*6.5)/3 = 6.5; (7.9 + 2*8.0)/3 = 23.9/3 = 7.966... -> 8.0
        assertThat(year(Mode.SCORE, new Result(number("7.9"), null, true), new Result(number("8.0"), null, true)).average())
                .isEqualTo(number("8.0"));

        // 2. Biên cứng phân loại học tập: đúng 8.0 / 6.5 / 5.0 / 3.5
        List<Result> exactTot = List.of(
                new Result(number("8.0"), null, true), new Result(number("8.0"), null, true),
                new Result(number("8.0"), null, true), new Result(number("8.0"), null, true),
                new Result(number("8.0"), null, true), new Result(number("8.0"), null, true),
                new Result(number("6.5"), null, true), new Result(null, Comment.DAT, true));
        assertThat(learning(exactTot, LEARNING)).isEqualTo(Level.TOT);

        List<Result> exactKha = List.of(
                new Result(number("6.5"), null, true), new Result(number("6.5"), null, true),
                new Result(number("6.5"), null, true), new Result(number("6.5"), null, true),
                new Result(number("6.5"), null, true), new Result(number("6.5"), null, true),
                new Result(number("5.0"), null, true), new Result(null, Comment.DAT, true));
        assertThat(learning(exactKha, LEARNING)).isEqualTo(Level.KHA);

        List<Result> exactDat = List.of(
                new Result(number("5.0"), null, true), new Result(number("5.0"), null, true),
                new Result(number("5.0"), null, true), new Result(number("5.0"), null, true),
                new Result(number("5.0"), null, true), new Result(number("5.0"), null, true),
                new Result(number("3.5"), null, true), new Result(null, Comment.CHUA_DAT, true));
        assertThat(learning(exactDat, LEARNING)).isEqualTo(Level.DAT);

        // 3. Khoản 4 & 5 Điều 7 TT22:
        // - L1 vắng có phép (EXCUSED) + L2 vắng không phép (UNEXCUSED) => nhận 0.0 điểm / Chưa đạt (hoàn tất, không kẹt khóa sổ)
        Result excusedThenUnexcusedScore = semester(Mode.SCORE, 2, tx("8.0 8.0"),
                new Periodic(missing(Absence.EXCUSED), missing(Absence.UNEXCUSED)), test("8.0"));
        assertThat(excusedThenUnexcusedScore.complete()).isTrue();
        // (8 + 8 + 0*2 + 8*3)/7 = 40/7 = 5.714... -> 5.7
        assertThat(excusedThenUnexcusedScore.average()).isEqualTo(number("5.7"));

        var dat = new Attempt(null, Comment.DAT, Absence.NONE);
        Result excusedThenUnexcusedComment = semester(Mode.COMMENT, 2, List.of(dat, dat),
                new Periodic(missing(Absence.EXCUSED), missing(Absence.UNEXCUSED)), new Periodic(dat, null));
        assertThat(excusedThenUnexcusedComment).isEqualTo(new Result(null, Comment.CHUA_DAT, true));

        // - L1 vắng cả L1 (EXCUSED) và L2 (EXCUSED) => INCOMPLETE
        Result bothExcused = semester(Mode.SCORE, 2, tx("8.0 8.0"),
                new Periodic(missing(Absence.EXCUSED), missing(Absence.EXCUSED)), test("8.0"));
        assertThat(bothExcused.complete()).isFalse();

        // - L1 vắng không phép (UNEXCUSED) thì dù truyền L2 có điểm vẫn phải tính 0.0 (không được thi bù)
        Result unexcusedCannotMakeup = semester(Mode.SCORE, 2, tx("8.0 8.0"),
                new Periodic(missing(Absence.UNEXCUSED), scored("9.0")), test("8.0"));
        assertThat(unexcusedCannotMakeup.complete()).isTrue();
        assertThat(unexcusedCannotMakeup.average()).isEqualTo(number("5.7"));

        // 4. Môn nhận xét thiếu HK1 thì cả năm phải INCOMPLETE (chưa hoàn tất năm học)
        Result incompleteHk1 = new Result(null, null, false);
        Result datHk2 = new Result(null, Comment.DAT, true);
        assertThat(year(Mode.COMMENT, incompleteHk1, datHk2).complete()).isFalse();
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
