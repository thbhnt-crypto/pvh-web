package vn.edu.thptphanvanhon.backend.modules.exambank;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.PreparedStatement;
import java.sql.Types;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

@Slf4j
@Component
@RequiredArgsConstructor
public class VnhsgeCatalogImporter implements ApplicationRunner {

    public static final String VNHSGE_CITATION = "VNHSGE (Dao et al., arXiv:2305.12199)";

    public record SubjectTarget(String subjectId, String departmentId) {}

    public record ImportSummary(int totalQuestions, Map<String, Integer> sourceCounts, Map<String, Integer> dbCounts, int imageRefsCount) {}

    private record ParsedOption(int ordinal, String label, String content, boolean isCorrect) {}

    private record ParsedQuestion(
            String subjectId,
            String departmentId,
            short grade,
            String topic,
            String type,
            String content,
            String qImgsJson,
            String aImgsJson,
            String answerKey,
            String explanation,
            String sourceRef,
            String status,
            List<ParsedOption> options,
            int imgRefCount
    ) {}

    public static final Map<String, SubjectTarget> SUBJECT_MAP = Map.of(
            "Mathematics", new SubjectTarget("TOAN", "TO_TOAN"),
            "Literature", new SubjectTarget("VAN", "TO_VAN"),
            "English", new SubjectTarget("ANH", "TO_NGOAI_NGU"),
            "Physics", new SubjectTarget("LY", "TO_LY_CONG_NGHE"),
            "Chemistry", new SubjectTarget("HOA", "TO_HOA_SINH"),
            "Biology", new SubjectTarget("SINH", "TO_HOA_SINH"),
            "History", new SubjectTarget("SU", "TO_SU_DIA_KTPL"),
            "Geography", new SubjectTarget("DIA", "TO_SU_DIA_KTPL"),
            "CivicEducation", new SubjectTarget("GDCD", "TO_SU_DIA_KTPL")
    );

    private static final Pattern OPT_SPLIT_RE = Pattern.compile("(?:^|\\n|\\t|\\s{2,})([ABCD])\\s*[.):]\\s*", Pattern.MULTILINE);
    private static final Pattern EXPLAIN_CHOICE_RE = Pattern.compile(
            "(?:chọn|đáp\\s*án)\\s*(?:là|:)?\\s*([ABCD])\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    @Value("${app.exambank.vnhsge-dir:C:/pvh-native/datasets/vnhsge}")
    private String configuredVnhsgeDir;

    @Value("${app.exambank.auto-import-on-startup:true}")
    private boolean autoImportOnStartup;

    @Override
    public void run(ApplicationArguments args) {
        if (!autoImportOnStartup) {
            return;
        }
        try {
            Integer existing = jdbc.queryForObject(
                    "SELECT count(*) FROM qb_questions WHERE source = 'VNHSGE' AND deleted_at IS NULL",
                    Integer.class);
            if (existing != null && existing >= 17054) {
                return;
            }
            Path root = Path.of(configuredVnhsgeDir);
            if (Files.isDirectory(root.resolve("Dataset/VNHSGE-V/JSON format"))) {
                ImportSummary summary = importFromRoot(root);
                log.info("Imported VNHSGE V35 dataset: totalQuestions={}, subjects={}",
                        summary.totalQuestions(), summary.dbCounts());
            }
        } catch (Exception ex) {
            log.warn("Auto-import VNHSGE skipped: {}", ex.getMessage());
        }
    }

    public Path getConfiguredRoot() {
        return Path.of(configuredVnhsgeDir).toAbsolutePath().normalize();
    }

    public Optional<Path> resolveImageFile(String ref) {
        if (ref == null || ref.isBlank() || ref.contains("..")) {
            return Optional.empty();
        }
        String normalized = ref.replace('\\', '/').replaceAll("^/+", "");
        Path base = getConfiguredRoot().resolve("Dataset/VNHSGE-V").normalize();
        for (String sub : List.of("Word format", "JSON format")) {
            Path candidate = base.resolve(sub).resolve(normalized).normalize();
            if (candidate.startsWith(base) && Files.isRegularFile(candidate)) {
                return Optional.of(candidate);
            }
        }
        return Optional.empty();
    }

    @Transactional
    public ImportSummary importFromRoot(Path vnhsgeRoot) throws IOException {
        Path jsonRoot = vnhsgeRoot.resolve("Dataset/VNHSGE-V/JSON format");
        if (!Files.isDirectory(jsonRoot)) {
            throw new IllegalArgumentException("Không tìm thấy thư mục Dataset/VNHSGE-V/JSON format tại " + vnhsgeRoot);
        }

        List<ParsedQuestion> parsed = new ArrayList<>(17200);
        Map<String, Integer> sourceCounts = new LinkedHashMap<>();
        int totalImgRefs = 0;

        List<Path> splitDirs;
        try (Stream<Path> s = Files.list(jsonRoot)) {
            splitDirs = s.filter(Files::isDirectory).sorted(Comparator.comparing(p -> p.getFileName().toString())).toList();
        }

        for (Path splitDir : splitDirs) {
            String splitName = splitDir.getFileName().toString();
            List<Path> subjDirs;
            try (Stream<Path> s = Files.list(splitDir)) {
                subjDirs = s.filter(Files::isDirectory).sorted(Comparator.comparing(p -> p.getFileName().toString())).toList();
            }
            for (Path subjDir : subjDirs) {
                String folder = subjDir.getFileName().toString();
                SubjectTarget target = SUBJECT_MAP.get(folder);
                if (target == null) {
                    continue;
                }
                List<Path> jsonFiles;
                try (Stream<Path> s = Files.list(subjDir)) {
                    jsonFiles = s.filter(p -> p.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".json"))
                            .sorted(Comparator.comparing(p -> p.getFileName().toString()))
                            .toList();
                }
                for (Path jf : jsonFiles) {
                    String rawText = Files.readString(jf, StandardCharsets.UTF_8);
                    if (rawText.startsWith("\uFEFF")) {
                        rawText = rawText.substring(1);
                    }
                    List<Map<String, Object>> items = json.readValue(rawText, new TypeReference<>() {});
                    sourceCounts.merge(target.subjectId(), items.size(), Integer::sum);
                    String fileStem = jf.getFileName().toString().replaceFirst("\\.json$", "");

                    for (int idx = 0; idx < items.size(); idx++) {
                        Map<String, Object> it = items.get(idx);
                        int itemNo = idx + 1;
                        if ("Literature".equals(folder)) {
                            String content = str(it.get("Câu hỏi"));
                            String hint = str(it.containsKey("Gợi ý trả lời") ? it.get("Gợi ý trả lời") : it.get("Gọi ý trả lời"));
                            String ans = str(it.get("Đáp án"));
                            String sourceRef = splitName + "/" + folder + "/" + fileStem + "#" + itemNo;
                            parsed.add(new ParsedQuestion(
                                    target.subjectId(), target.departmentId(), (short) 12,
                                    "Đề thi THPT Quốc gia (" + fileStem + ")",
                                    "ESSAY", content, "[]", "[]",
                                    !hint.isEmpty() ? hint : ans,
                                    !ans.isEmpty() ? ans : hint,
                                    sourceRef, "APPROVED", List.of(), 0
                            ));
                        } else {
                            String rawId = str(it.get("ID"));
                            String sourceRef = splitName + "/" + folder + "/" + fileStem + "#" + itemNo
                                    + (rawId.isEmpty() ? "" : ":" + rawId);
                            List<String> qImgs = splitImgs(str(it.get("Image_Question")), splitName, folder);
                            List<String> aImgs = splitImgs(str(it.get("Image_Answer")), splitName, folder);
                            int imgCnt = qImgs.size() + aImgs.size();
                            totalImgRefs += imgCnt;

                            String explanation = str(it.get("Explanation"));
                            String choice = str(it.get("Choice")).toUpperCase(Locale.ROOT);
                            if (!List.of("A", "B", "C", "D").contains(choice)) {
                                Matcher cm = EXPLAIN_CHOICE_RE.matcher(explanation);
                                choice = cm.find() ? cm.group(1).toUpperCase(Locale.ROOT) : "";
                            }
                            StemAndOpts sao = extractStemAndOptions(str(it.get("Question")), choice);
                            String status = List.of("A", "B", "C", "D").contains(choice) ? "APPROVED" : "DRAFT";
                            parsed.add(new ParsedQuestion(
                                    target.subjectId(), target.departmentId(), (short) 12,
                                    "Đề luyện thi THPT (" + fileStem + ")",
                                    "MCQ", sao.stem(),
                                    json.writeValueAsString(qImgs),
                                    json.writeValueAsString(aImgs),
                                    choice, explanation, sourceRef, status, sao.options(), imgCnt
                            ));
                        }
                    }
                }
            }
        }

        upsertBatch(parsed);

        Map<String, Integer> dbCounts = new LinkedHashMap<>();
        jdbc.query("""
                SELECT subject_id, count(*) AS cnt
                FROM qb_questions
                WHERE source = 'VNHSGE' AND deleted_at IS NULL
                GROUP BY subject_id
                ORDER BY subject_id
                """, rs -> {
            dbCounts.put(rs.getString("subject_id"), rs.getInt("cnt"));
        });

        int totalDb = dbCounts.values().stream().mapToInt(Integer::intValue).sum();
        return new ImportSummary(totalDb, sourceCounts, dbCounts, totalImgRefs);
    }

    private void upsertBatch(List<ParsedQuestion> parsed) {
        String upsertQ = """
                INSERT INTO qb_questions (
                    subject_id, grade, topic, type, content,
                    question_image_refs, answer_image_refs,
                    answer_key, explanation, difficulty,
                    source, source_ref, department_id, status
                ) VALUES (?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?, ?, NULL, 'VNHSGE', ?, ?, ?)
                ON CONFLICT (source, source_ref) WHERE source_ref IS NOT NULL
                DO UPDATE SET
                    subject_id = EXCLUDED.subject_id,
                    grade = EXCLUDED.grade,
                    topic = EXCLUDED.topic,
                    type = EXCLUDED.type,
                    content = EXCLUDED.content,
                    question_image_refs = EXCLUDED.question_image_refs,
                    answer_image_refs = EXCLUDED.answer_image_refs,
                    answer_key = EXCLUDED.answer_key,
                    explanation = EXCLUDED.explanation,
                    department_id = EXCLUDED.department_id,
                    status = EXCLUDED.status,
                    deleted_at = NULL
                """;

        for (int start = 0; start < parsed.size(); start += 1000) {
            List<ParsedQuestion> chunk = parsed.subList(start, Math.min(parsed.size(), start + 1000));
            jdbc.batchUpdate(upsertQ, chunk, chunk.size(), (PreparedStatement ps, ParsedQuestion q) -> {
                ps.setString(1, q.subjectId());
                ps.setShort(2, q.grade());
                ps.setString(3, q.topic());
                ps.setString(4, q.type());
                ps.setString(5, q.content());
                ps.setString(6, q.qImgsJson());
                ps.setString(7, q.aImgsJson());
                if (q.answerKey().isEmpty()) ps.setNull(8, Types.VARCHAR); else ps.setString(8, q.answerKey());
                if (q.explanation().isEmpty()) ps.setNull(9, Types.VARCHAR); else ps.setString(9, q.explanation());
                ps.setString(10, q.sourceRef());
                ps.setString(11, q.departmentId());
                ps.setString(12, q.status());
            });
        }

        Map<String, Long> idByRef = new LinkedHashMap<>(parsed.size() * 2);
        jdbc.query("SELECT id, source_ref FROM qb_questions WHERE source = 'VNHSGE' AND source_ref IS NOT NULL", rs -> {
            idByRef.put(rs.getString("source_ref"), rs.getLong("id"));
        });

        List<Long> targetQIds = new ArrayList<>(parsed.size());
        record OptRow(long qId, ParsedOption opt) {}
        List<OptRow> optRows = new ArrayList<>(parsed.size() * 4);
        for (ParsedQuestion pq : parsed) {
            Long qId = idByRef.get(pq.sourceRef());
            if (qId != null) {
                targetQIds.add(qId);
                for (ParsedOption opt : pq.options()) {
                    optRows.add(new OptRow(qId, opt));
                }
            }
        }

        for (int start = 0; start < targetQIds.size(); start += 1000) {
            List<Long> subIds = targetQIds.subList(start, Math.min(targetQIds.size(), start + 1000));
            jdbc.batchUpdate("DELETE FROM qb_options WHERE question_id = ?", subIds, subIds.size(),
                    (ps, id) -> ps.setLong(1, id));
        }

        String insertOpt = "INSERT INTO qb_options (question_id, ordinal, label, content, is_correct) VALUES (?, ?, ?, ?, ?)";
        for (int start = 0; start < optRows.size(); start += 2000) {
            List<OptRow> sub = optRows.subList(start, Math.min(optRows.size(), start + 2000));
            jdbc.batchUpdate(insertOpt, sub, sub.size(), (ps, row) -> {
                ps.setLong(1, row.qId());
                ps.setShort(2, (short) row.opt().ordinal());
                ps.setString(3, row.opt().label());
                ps.setString(4, row.opt().content());
                ps.setBoolean(5, row.opt().isCorrect());
            });
        }
    }

    private record StemAndOpts(String stem, List<ParsedOption> options) {}

    private static StemAndOpts extractStemAndOptions(String rawQuestion, String choice) {
        String text = rawQuestion == null ? "" : rawQuestion.strip();
        Matcher m = OPT_SPLIT_RE.matcher(text);
        Map<String, Integer> startMap = new LinkedHashMap<>();
        Map<String, Integer> endMap = new LinkedHashMap<>();
        while (m.find()) {
            String lbl = m.group(1);
            if (!startMap.containsKey(lbl)) {
                startMap.put(lbl, m.start());
                endMap.put(lbl, m.end());
            }
        }
        if (startMap.keySet().containsAll(List.of("A", "B", "C", "D"))) {
            int sA = startMap.get("A"), sB = startMap.get("B"), sC = startMap.get("C"), sD = startMap.get("D");
            if (sA < sB && sB < sC && sC < sD) {
                String stem = text.substring(0, sA).strip();
                if (stem.isEmpty()) stem = text;
                int[] starts = {sA, sB, sC, sD};
                int[] ends = {endMap.get("A"), endMap.get("B"), endMap.get("C"), endMap.get("D")};
                String[] labels = {"A", "B", "C", "D"};
                List<ParsedOption> opts = new ArrayList<>(4);
                for (int i = 0; i < 4; i++) {
                    int nextStart = (i + 1 < 4) ? starts[i + 1] : text.length();
                    String optContent = text.substring(ends[i], nextStart).strip();
                    if (optContent.isEmpty()) optContent = "Phương án " + labels[i];
                    opts.add(new ParsedOption(i + 1, labels[i], optContent, labels[i].equals(choice)));
                }
                return new StemAndOpts(stem, opts);
            }
        }
        String fallbackStem = text.isEmpty() ? "(Xem hình minh họa câu hỏi)" : text;
        List<ParsedOption> fallbackOpts = List.of(
                new ParsedOption(1, "A", "Phương án A", "A".equals(choice)),
                new ParsedOption(2, "B", "Phương án B", "B".equals(choice)),
                new ParsedOption(3, "C", "Phương án C", "C".equals(choice)),
                new ParsedOption(4, "D", "Phương án D", "D".equals(choice))
        );
        return new StemAndOpts(fallbackStem, fallbackOpts);
    }

    private static List<String> splitImgs(String raw, String splitName, String folder) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        List<String> out = new ArrayList<>();
        for (String part : raw.split("[;\\r\\n]+")) {
            String cleaned = part.strip().replace('\\', '/').replaceAll("/\\s+", "/");
            if (!cleaned.isEmpty()) {
                out.add(splitName + "/" + folder + "/" + cleaned);
            }
        }
        return out;
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).strip();
    }
}
