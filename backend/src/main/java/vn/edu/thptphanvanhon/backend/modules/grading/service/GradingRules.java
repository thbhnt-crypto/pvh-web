package vn.edu.thptphanvanhon.backend.modules.grading.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.Map;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.*;

@Component
public class GradingRules {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private final JdbcTemplate jdbc;

    public GradingRules(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record RuleSet(LearningRules learning, AwardRules awards, PromotionRules promotion) {
    }

    public RuleSet activeOn(LocalDate date) {
        Map<String, String> rules = jdbc.query("""
                SELECT DISTINCT ON (rule_key) rule_key,value_json::text FROM grading_rules
                WHERE effective_from<=? ORDER BY rule_key,effective_from DESC
                """, (row, index) -> Map.entry(row.getString(1), row.getString(2)), date).stream()
                .collect(Collectors.toUnmodifiableMap(Map.Entry::getKey, Map.Entry::getValue));
        return new RuleSet(rule(rules, "LEARNING_THRESHOLDS", LearningRules.class),
                rule(rules, "AWARDS", AwardRules.class), rule(rules, "PROMOTION", PromotionRules.class));
    }

    private static <T> T rule(Map<String, String> source, String key, Class<T> type) {
        String value = source.get(key);
        if (value == null) {
            throw new IllegalStateException("Thiếu cấu hình đánh giá " + key);
        }
        return JSON.readValue(value, type);
    }
}
