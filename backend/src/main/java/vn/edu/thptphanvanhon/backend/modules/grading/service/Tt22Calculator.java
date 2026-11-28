package vn.edu.thptphanvanhon.backend.modules.grading.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

public final class Tt22Calculator {
    private static final BigDecimal TWO = BigDecimal.valueOf(2);
    private static final BigDecimal THREE = BigDecimal.valueOf(3);
    private static final Result INCOMPLETE = new Result(null, null, false);

    private Tt22Calculator() {
    }

    public enum Mode { SCORE, COMMENT }

    public enum Absence { NONE, EXCUSED, UNEXCUSED }

    public enum Comment { DAT, CHUA_DAT }

    public enum Level { CHUA_DAT, DAT, KHA, TOT }

    public enum Award { HS_XUAT_SAC, HS_GIOI }

    public enum Promotion { LEN_LOP, REN_LUYEN_HE, KIEM_TRA_LAI, REN_LUYEN_HE_VA_KIEM_TRA_LAI, O_LAI }

    public record Attempt(BigDecimal score, Comment comment, Absence absence) {
    }

    public record Periodic(Attempt first, Attempt makeup) {
    }

    public record Result(BigDecimal average, Comment comment, boolean complete) {
    }

    public record LearningRules(int scoreSubjectsRequired, BigDecimal totMinEach, BigDecimal totAtLeast,
                                BigDecimal khaMinEach, BigDecimal khaAtLeast, BigDecimal datMinEach,
                                BigDecimal datAtLeast, int datMaxCommentFailures, int oneSubjectAdjustmentGap) {
    }

    public record AwardRules(BigDecimal excellenceScore, int excellenceSubjectsRequired) {
    }

    public record PromotionRules(int maxAbsences) {
    }

    public static int regularCount(Mode mode, int periodsPerYear) {
        if (periodsPerYear <= 0) {
            throw new IllegalArgumentException("Số tiết/năm phải dương");
        }
        if (mode == Mode.COMMENT || periodsPerYear <= 35) {
            return 2;
        }
        return periodsPerYear <= 70 ? 3 : 4;
    }

    public static Result semester(Mode mode, int expectedRegular, List<Attempt> regular, Periodic midterm, Periodic finals) {
        if (regular.size() != expectedRegular) {
            return INCOMPLETE;
        }
        List<Result> values = new ArrayList<>(expectedRegular + 2);
        for (Attempt attempt : regular) {
            values.add(effective(mode, attempt, null));
        }
        values.add(effective(mode, midterm.first(), midterm.makeup()));
        values.add(effective(mode, finals.first(), finals.makeup()));
        if (values.stream().anyMatch(result -> !result.complete())) {
            return INCOMPLETE;
        }
        if (mode == Mode.COMMENT) {
            return new Result(null, values.stream().allMatch(result -> result.comment() == Comment.DAT)
                    ? Comment.DAT : Comment.CHUA_DAT, true);
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (int index = 0; index < expectedRegular; index++) {
            sum = sum.add(values.get(index).average());
        }
        BigDecimal total = sum.add(values.get(expectedRegular).average().multiply(TWO))
                .add(values.get(expectedRegular + 1).average().multiply(THREE));
        return new Result(round(total, BigDecimal.valueOf(expectedRegular + 5)), null, true);
    }

    private static Result effective(Mode mode, Attempt first, Attempt makeup) {
        if (first == null) {
            return INCOMPLETE;
        }
        if (first.absence() == Absence.EXCUSED) {
            if (makeup == null || makeup.absence() == Absence.EXCUSED) {
                return INCOMPLETE;
            }
            if (makeup.absence() == Absence.UNEXCUSED) {
                return mode == Mode.SCORE ? new Result(BigDecimal.ZERO, null, true) : new Result(null, Comment.CHUA_DAT, true);
            }
            return assessed(mode, makeup);
        }
        if (first.absence() == Absence.UNEXCUSED) {
            return mode == Mode.SCORE ? new Result(BigDecimal.ZERO, null, true) : new Result(null, Comment.CHUA_DAT, true);
        }
        return assessed(mode, first);
    }

    private static Result assessed(Mode mode, Attempt attempt) {
        if (attempt == null || attempt.absence() != Absence.NONE) {
            return INCOMPLETE;
        }
        return switch (mode) {
            case SCORE -> attempt.score() == null ? INCOMPLETE : new Result(attempt.score(), null, true);
            case COMMENT -> attempt.comment() == null ? INCOMPLETE : new Result(null, attempt.comment(), true);
        };
    }

    public static Result year(Mode mode, Result first, Result second) {
        if (first == null || !first.complete() || second == null || !second.complete()) {
            return INCOMPLETE;
        }
        if (mode == Mode.COMMENT) {
            return new Result(null, second.comment(), true);
        }
        return new Result(round(first.average().add(second.average().multiply(TWO)), THREE), null, true);
    }

    public static Level learning(List<Result> subjects, LearningRules rules) {
        if (subjects.isEmpty() || subjects.stream().anyMatch(result -> !result.complete())) {
            return null;
        }
        Level ordinary = classify(subjects, rules);
        // Khoản 3 Điều 9 Thông tư 22/2021/TT-BGDĐT: nếu mức học tập tụt >= 2 mức so với Tốt/Khá chỉ do duy nhất 01 môn thì điều chỉnh lên mức liền kề (oneSubjectAdjustmentGap = 2 trong GradingRules).
        if (rules.oneSubjectAdjustmentGap() > 0) {
            for (int index = 0; index < subjects.size() && ordinary.ordinal() < Level.KHA.ordinal(); index++) {
                var revised = new ArrayList<>(subjects);
                revised.set(index, subjects.get(index).comment() == null
                        ? new Result(BigDecimal.TEN, null, true) : new Result(null, Comment.DAT, true));
                Level possible = classify(revised, rules);
                if (possible.ordinal() >= Level.KHA.ordinal()
                        && possible.ordinal() - ordinary.ordinal() >= rules.oneSubjectAdjustmentGap()) {
                    return Level.values()[ordinary.ordinal() + 1];
                }
            }
        }
        return ordinary;
    }

    private static Level classify(List<Result> subjects, LearningRules rules) {
        List<BigDecimal> scores = subjects.stream().map(Result::average).filter(value -> value != null).toList();
        long failures = subjects.stream().filter(result -> result.comment() == Comment.CHUA_DAT).count();
        int required = rules.scoreSubjectsRequired();
        if (failures == 0 && eligible(scores, rules.totMinEach(), rules.totAtLeast(), required)) {
            return Level.TOT;
        }
        if (failures == 0 && eligible(scores, rules.khaMinEach(), rules.khaAtLeast(), required)) {
            return Level.KHA;
        }
        return failures <= rules.datMaxCommentFailures() && eligible(scores, rules.datMinEach(), rules.datAtLeast(), required)
                ? Level.DAT : Level.CHUA_DAT;
    }

    private static boolean eligible(List<BigDecimal> scores, BigDecimal each, BigDecimal high, int required) {
        return scores.stream().allMatch(score -> score.compareTo(each) >= 0)
                && scores.stream().filter(score -> score.compareTo(high) >= 0).count() >= required;
    }

    public static Level yearConduct(Level first, Level second) {
        if (first == null || second == null) {
            return null;
        }
        return switch (second) {
            case TOT -> first.ordinal() >= Level.KHA.ordinal() ? Level.TOT : Level.KHA;
            case KHA -> first == Level.CHUA_DAT ? Level.DAT : Level.KHA;
            case DAT -> first == Level.TOT ? Level.KHA : Level.DAT;
            case CHUA_DAT -> Level.CHUA_DAT;
        };
    }

    public static Award award(Level learning, Level conduct, List<Result> results, AwardRules rules) {
        if (learning != Level.TOT || conduct != Level.TOT) {
            return null;
        }
        long excellent = results.stream().filter(result -> result.average() != null
                && result.average().compareTo(rules.excellenceScore()) >= 0).count();
        return excellent >= rules.excellenceSubjectsRequired() ? Award.HS_XUAT_SAC : Award.HS_GIOI;
    }

    public static Promotion promotion(Level learning, Level conduct, int absences, PromotionRules rules) {
        if (learning == null || conduct == null) {
            return null;
        }
        if (absences > rules.maxAbsences()) {
            return Promotion.O_LAI;
        }
        if (conduct == Level.CHUA_DAT && learning == Level.CHUA_DAT) {
            return Promotion.REN_LUYEN_HE_VA_KIEM_TRA_LAI;
        }
        if (conduct == Level.CHUA_DAT) {
            return Promotion.REN_LUYEN_HE;
        }
        return learning == Level.CHUA_DAT ? Promotion.KIEM_TRA_LAI : Promotion.LEN_LOP;
    }

    private static BigDecimal round(BigDecimal value, BigDecimal divisor) {
        return value.divide(divisor, 1, RoundingMode.HALF_UP);
    }
}
