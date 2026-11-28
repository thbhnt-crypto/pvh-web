package vn.edu.thptphanvanhon.backend.modules.grading.service;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.*;

@Component
public class GradingRules {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final List<Integer> DEFAULT_CHUYEN_DE_TERMS = List.of(1, 2);

    private final JdbcTemplate jdbc;

    public GradingRules(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record RuleSet(
            LearningRules learning,
            AwardRules awards,
            PromotionRules promotion,
            List<Integer> chuyenDeTxTerms) {
    }

    @EventListener(ApplicationReadyEvent.class)
    public void ensureDefaultStudyTopicRule() {
        try {
            jdbc.update("""
                    INSERT INTO grading_rules (rule_key, effective_from, value_json)
                    VALUES ('chuyen_de_tx_terms', '2021-09-05', '[1, 2]'::jsonb)
                    ON CONFLICT (rule_key, effective_from) DO NOTHING
                    """);
            // Khoản 3 Điều 9 Thông tư 22/2021/TT-BGDĐT: tụt >= 2 mức chỉ do duy nhất 01 môn (so với Tốt/Khá) -> nâng lên mức liền kề (gap = 2)
            jdbc.update("""
                    UPDATE grading_rules
                    SET value_json = jsonb_set(value_json, '{oneSubjectAdjustmentGap}', '2'::jsonb)
                    WHERE lower(rule_key) = 'learning_thresholds'
                      AND effective_from = DATE '2021-09-05'
                      AND COALESCE((value_json->>'oneSubjectAdjustmentGap')::int, 2) <> 2
                    """);
        } catch (Exception ignored) {
        }
    }

    public RuleSet activeOn(LocalDate date) {
        Map<String, String> rules = new LinkedHashMap<>();
        jdbc.query("""
                SELECT DISTINCT ON (lower(rule_key)) lower(rule_key), value_json::text
                FROM grading_rules
                WHERE effective_from <= ?
                ORDER BY lower(rule_key), effective_from DESC
                """, (rs) -> {
            rules.put(rs.getString(1), rs.getString(2));
        }, date);

        return new RuleSet(
                rule(rules, "learning_thresholds", LearningRules.class),
                rule(rules, "awards", AwardRules.class),
                rule(rules, "promotion", PromotionRules.class),
                parseChuyenDeTerms(rules.get("chuyen_de_tx_terms"))
        );
    }

    private static List<Integer> parseChuyenDeTerms(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return DEFAULT_CHUYEN_DE_TERMS;
        }
        try {
            JsonNode node = JSON.readTree(rawJson);
            if (node.isArray()) {
                List<Integer> terms = new ArrayList<>();
                for (JsonNode item : node) {
                    if (item.isInt()) {
                        terms.add(item.asInt());
                    }
                }
                return List.copyOf(terms);
            }
            if (node.isObject()) {
                JsonNode arr = node.has("chuyen_de_tx_terms") ? node.get("chuyen_de_tx_terms") : node.path("terms");
                if (arr.isArray()) {
                    return JSON.convertValue(arr, new TypeReference<List<Integer>>() {});
                }
            }
        } catch (Exception ignored) {
        }
        return DEFAULT_CHUYEN_DE_TERMS;
    }

    private static <T> T rule(Map<String, String> source, String lowerKey, Class<T> type) {
        String value = source.get(lowerKey.toLowerCase(Locale.ROOT));
        if (value == null) {
            throw new IllegalStateException("Thiếu cấu hình đánh giá " + lowerKey.toUpperCase(Locale.ROOT));
        }
        return JSON.readValue(value, type);
    }
}
