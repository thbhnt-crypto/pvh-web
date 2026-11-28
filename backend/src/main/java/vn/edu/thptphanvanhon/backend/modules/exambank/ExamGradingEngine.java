package vn.edu.thptphanvanhon.backend.modules.exambank;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Bộ chấm điểm tự động Ngân hàng đề (NHD-04):
 * - MCQ: đúng phương án được 100% điểm câu, sai 0 điểm.
 * - TRUE_FALSE_4 (chuẩn đề tốt nghiệp THPT từ 2025): đúng 1/2/3/4 ý được lần lượt 10% / 25% / 50% / 100% điểm câu.
 * - SHORT_ANSWER: chuẩn hóa khoảng trắng, chữ thường, dấu phẩy/chấm thập phân và so sánh số học chính xác.
 * - ESSAY: chờ giáo viên chấm tự luận (score = null, isCorrect = null).
 */
public final class ExamGradingEngine {

    private static final Pattern TF_PAIR = Pattern.compile("([abcd])\\s*[:=]\\s*([A-Za-z01ĐđSs]+)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern JSON_TF_PAIR = Pattern.compile("\"([abcd])\"\\s*:\\s*(true|false|\"[^\"]*\")", Pattern.CASE_INSENSITIVE);

    private ExamGradingEngine() {}

    public record AutoGradeResult(BigDecimal score, Boolean isCorrect) {}

    public static AutoGradeResult gradeQuestion(String type, BigDecimal points, String answerKey, String studentAnswer) {
        BigDecimal maxPts = points == null ? BigDecimal.ONE : points;
        String qType = type == null ? "MCQ" : type.strip().toUpperCase(Locale.ROOT);

        return switch (qType) {
            case "MCQ" -> gradeMcq(maxPts, answerKey, studentAnswer);
            case "TRUE_FALSE_4" -> gradeTrueFalse4(maxPts, answerKey, studentAnswer);
            case "SHORT_ANSWER" -> gradeShortAnswer(maxPts, answerKey, studentAnswer);
            case "ESSAY" -> new AutoGradeResult(null, null);
            default -> new AutoGradeResult(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), false);
        };
    }

    private static AutoGradeResult gradeMcq(BigDecimal maxPts, String answerKey, String studentAnswer) {
        String key = answerKey == null ? "" : answerKey.strip().toUpperCase(Locale.ROOT);
        String ans = studentAnswer == null ? "" : studentAnswer.strip().toUpperCase(Locale.ROOT);
        boolean ok = !key.isEmpty() && key.equals(ans);
        BigDecimal earned = ok ? maxPts.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return new AutoGradeResult(earned, ok);
    }

    private static AutoGradeResult gradeTrueFalse4(BigDecimal maxPts, String answerKey, String studentAnswer) {
        if (studentAnswer == null || studentAnswer.isBlank()) {
            return new AutoGradeResult(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), false);
        }
        Map<String, Boolean> expected = parseTrueFalseMap(answerKey);
        Map<String, Boolean> actual = parseTrueFalseMap(studentAnswer);
        if (expected.size() < 4 || actual.isEmpty()) {
            return new AutoGradeResult(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), false);
        }

        int correctCount = 0;
        for (String sub : List.of("a", "b", "c", "d")) {
            Boolean exp = expected.get(sub);
            Boolean act = actual.get(sub);
            if (exp != null && act != null && exp.equals(act)) {
                correctCount++;
            }
        }

        BigDecimal ratio = switch (correctCount) {
            case 1 -> new BigDecimal("0.10");
            case 2 -> new BigDecimal("0.25");
            case 3 -> new BigDecimal("0.50");
            case 4 -> BigDecimal.ONE;
            default -> BigDecimal.ZERO;
        };
        BigDecimal earned = maxPts.multiply(ratio).setScale(2, RoundingMode.HALF_UP);
        return new AutoGradeResult(earned, correctCount == 4);
    }

    private static AutoGradeResult gradeShortAnswer(BigDecimal maxPts, String answerKey, String studentAnswer) {
        String normAns = normalizeShortText(studentAnswer);
        if (normAns.isEmpty() || answerKey == null || answerKey.isBlank()) {
            return new AutoGradeResult(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), false);
        }
        BigDecimal ansNum = tryParseDecimal(normAns);
        for (String candidateRaw : answerKey.split("\\|")) {
            String normKey = normalizeShortText(candidateRaw);
            if (normKey.isEmpty()) continue;
            if (normKey.equals(normAns)) {
                return new AutoGradeResult(maxPts.setScale(2, RoundingMode.HALF_UP), true);
            }
            BigDecimal keyNum = tryParseDecimal(normKey);
            if (ansNum != null && keyNum != null && ansNum.compareTo(keyNum) == 0) {
                return new AutoGradeResult(maxPts.setScale(2, RoundingMode.HALF_UP), true);
            }
        }
        return new AutoGradeResult(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), false);
    }

    public static Map<String, Boolean> parseTrueFalseMap(String raw) {
        Map<String, Boolean> out = new LinkedHashMap<>();
        if (raw == null || raw.isBlank()) {
            return out;
        }
        String trimmed = raw.strip();
        if (trimmed.startsWith("{")) {
            Matcher jm = JSON_TF_PAIR.matcher(trimmed);
            while (jm.find()) {
                String k = jm.group(1).toLowerCase(Locale.ROOT);
                String v = jm.group(2).replace("\"", "").strip();
                Boolean b = parseBoolToken(v);
                if (b != null) out.put(k, b);
            }
            if (!out.isEmpty()) return out;
        }

        Matcher pm = TF_PAIR.matcher(trimmed);
        while (pm.find()) {
            String k = pm.group(1).toLowerCase(Locale.ROOT);
            Boolean b = parseBoolToken(pm.group(2));
            if (b != null) out.put(k, b);
        }
        if (!out.isEmpty()) {
            return out;
        }

        // Shorthand e.g. "T,F,T,F" or "TFTF" or "Đ,S,Đ,S"
        String[] parts = trimmed.contains(",") ? trimmed.split(",") : trimmed.split("");
        String[] keys = {"a", "b", "c", "d"};
        int idx = 0;
        for (String p : parts) {
            if (p.isBlank()) continue;
            if (idx >= 4) break;
            Boolean b = parseBoolToken(p.strip());
            if (b != null) {
                out.put(keys[idx++], b);
            }
        }
        return out;
    }

    public static String canonicalizeTrueFalseKey(Map<String, Boolean> map) {
        return "a:" + (Boolean.TRUE.equals(map.get("a")) ? "T" : "F")
                + ",b:" + (Boolean.TRUE.equals(map.get("b")) ? "T" : "F")
                + ",c:" + (Boolean.TRUE.equals(map.get("c")) ? "T" : "F")
                + ",d:" + (Boolean.TRUE.equals(map.get("d")) ? "T" : "F");
    }

    private static Boolean parseBoolToken(String token) {
        if (token == null || token.isBlank()) return null;
        String t = token.strip().toLowerCase(Locale.ROOT);
        if (List.of("t", "true", "1", "đ", "d", "đúng", "dung").contains(t)) return true;
        if (List.of("f", "false", "0", "s", "sai").contains(t)) return false;
        return null;
    }

    public static String normalizeShortText(String s) {
        if (s == null) return "";
        String norm = s.strip().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        // Normalize comma decimal between digits e.g. -2,5 -> -2.5
        norm = norm.replaceAll("(?<=\\d),(?=\\d)", ".");
        return norm;
    }

    private static BigDecimal tryParseDecimal(String s) {
        try {
            return new BigDecimal(s.replace(" ", ""));
        } catch (Exception e) {
            return null;
        }
    }
}
