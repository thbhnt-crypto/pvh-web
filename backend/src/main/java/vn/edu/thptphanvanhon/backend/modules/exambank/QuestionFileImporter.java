package vn.edu.thptphanvanhon.backend.modules.exambank;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.exambank.ExamBankDtos.OptionInput;
import vn.edu.thptphanvanhon.backend.modules.exambank.ExamBankDtos.UpsertQuestionRequest;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Đọc & xuất mẫu câu hỏi định dạng Excel OOXML (.xlsx), CSV, Moodle XML và GIFT
 * bằng thư viện chuẩn JDK 21 (không cần thêm thư viện ngoài vào pom.xml).
 */
@Component
public class QuestionFileImporter {

    private static final Set<String> VALID_DIFF = Set.of("NB", "TH", "VD", "VDC");
    private static final Pattern GIFT_BLOCK = Pattern.compile(
            "(?s)(?:::([^:]+)::)?\\s*([^{]+?)\\s*\\{(.*?)\\}"
    );
    private static final Pattern CELL_COL = Pattern.compile("^([A-Z]+)\\d+$");

    public List<UpsertQuestionRequest> parseFile(
            byte[] bytes, String filename, String explicitFormat, String subjectId, int grade, String defaultTopic) {
        String fmt = resolveFormat(filename, explicitFormat);
        List<UpsertQuestionRequest> items = switch (fmt) {
            case "XLSX" -> parseXlsx(bytes, subjectId, grade, defaultTopic);
            case "CSV" -> parseCsv(new String(bytes, StandardCharsets.UTF_8), subjectId, grade, defaultTopic);
            case "GIFT" -> parseGift(new String(bytes, StandardCharsets.UTF_8), subjectId, grade, defaultTopic);
            case "MOODLE_XML" -> parseMoodleXml(bytes, subjectId, grade, defaultTopic);
            default -> throw new AppException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_IMPORT_FORMAT",
                    "Định dạng tệp nhập không hỗ trợ (chọn XLSX, CSV, GIFT hoặc MOODLE_XML).");
        };
        if (items.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "EMPTY_IMPORT_FILE",
                    "Tệp nhập không chứa câu hỏi hợp lệ nào.");
        }
        return items;
    }

    public record TemplateFile(byte[] bytes, String contentType, String filename) {}

    public TemplateFile buildTemplate(String formatRaw) {
        String fmt = formatRaw == null ? "XLSX" : formatRaw.strip().toUpperCase(Locale.ROOT);
        return switch (fmt) {
            case "XLSX" -> new TemplateFile(buildSampleXlsx(),
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    "mau-nhap-cau-hoi.xlsx");
            case "CSV" -> new TemplateFile(buildSampleCsv().getBytes(StandardCharsets.UTF_8),
                    "text/csv; charset=UTF-8",
                    "mau-nhap-cau-hoi.csv");
            case "GIFT" -> new TemplateFile(buildSampleGift().getBytes(StandardCharsets.UTF_8),
                    "text/plain; charset=UTF-8",
                    "mau-nhap-cau-hoi.gift");
            case "MOODLE_XML" -> new TemplateFile(buildSampleMoodleXml().getBytes(StandardCharsets.UTF_8),
                    "application/xml; charset=UTF-8",
                    "mau-nhap-cau-hoi.moodle.xml");
            default -> throw new AppException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_TEMPLATE_FORMAT",
                    "Định dạng tệp mẫu không hợp lệ.");
        };
    }

    private static String resolveFormat(String filename, String explicitFormat) {
        if (explicitFormat != null && !explicitFormat.isBlank()) {
            String upper = explicitFormat.strip().toUpperCase(Locale.ROOT);
            if ("EXCEL".equals(upper)) return "XLSX";
            if ("XML".equals(upper)) return "MOODLE_XML";
            return upper;
        }
        String name = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
        if (name.endsWith(".xlsx")) return "XLSX";
        if (name.endsWith(".csv")) return "CSV";
        if (name.endsWith(".xml")) return "MOODLE_XML";
        if (name.endsWith(".gift") || name.endsWith(".txt")) return "GIFT";
        return "CSV";
    }

    private List<UpsertQuestionRequest> parseXlsx(byte[] bytes, String subjectId, int grade, String defaultTopic) {
        Map<String, byte[]> entries = new LinkedHashMap<>();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry ze;
            while ((ze = zis.getNextEntry()) != null) {
                if (!ze.isDirectory()) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    int r;
                    int total = 0;
                    while ((r = zis.read(buf)) != -1) {
                        total += r;
                        if (total > 10_000_000) {
                            throw new AppException(HttpStatus.BAD_REQUEST, "FILE_TOO_LARGE", "Tệp Excel giải nén vượt quá giới hạn.");
                        }
                        out.write(buf, 0, r);
                    }
                    entries.put(ze.getName(), out.toByteArray());
                }
            }
        } catch (AppException e) {
            throw e;
        } catch (Exception e) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_XLSX", "Tệp .xlsx không đúng định dạng bảng tính Excel.");
        }

        byte[] sheetBytes = entries.get("xl/worksheets/sheet1.xml");
        if (sheetBytes == null) {
            sheetBytes = entries.entrySet().stream()
                    .filter(e -> e.getKey().startsWith("xl/worksheets/") && e.getKey().endsWith(".xml"))
                    .map(Map.Entry::getValue)
                    .findFirst()
                    .orElseThrow(() -> new AppException(HttpStatus.BAD_REQUEST, "INVALID_XLSX", "Không tìm thấy trang tính trong tệp Excel."));
        }

        List<String> sharedStrings = new ArrayList<>();
        if (entries.containsKey("xl/sharedStrings.xml")) {
            Document ssDoc = parseXmlSafe(entries.get("xl/sharedStrings.xml"));
            NodeList siList = ssDoc.getElementsByTagName("si");
            for (int i = 0; i < siList.getLength(); i++) {
                Element si = (Element) siList.item(i);
                NodeList tNodes = si.getElementsByTagName("t");
                StringBuilder sb = new StringBuilder();
                for (int j = 0; j < tNodes.getLength(); j++) {
                    sb.append(tNodes.item(j).getTextContent());
                }
                sharedStrings.add(sb.toString());
            }
        }

        Document sheetDoc = parseXmlSafe(sheetBytes);
        NodeList rowNodes = sheetDoc.getElementsByTagName("row");
        List<List<String>> rows = new ArrayList<>();
        for (int r = 0; r < rowNodes.getLength(); r++) {
            Element rowEl = (Element) rowNodes.item(r);
            NodeList cellNodes = rowEl.getElementsByTagName("c");
            List<String> rowVals = new ArrayList<>(List.of("", "", "", "", "", "", "", "", "", ""));
            for (int c = 0; c < cellNodes.getLength(); c++) {
                Element cellEl = (Element) cellNodes.item(c);
                String ref = cellEl.getAttribute("r");
                int colIdx = colIndex(ref, c);
                while (rowVals.size() <= colIdx) rowVals.add("");
                String cellType = cellEl.getAttribute("t");
                String val = "";
                if ("s".equals(cellType)) {
                    NodeList vList = cellEl.getElementsByTagName("v");
                    if (vList.getLength() > 0) {
                        int idx = Integer.parseInt(vList.item(0).getTextContent().strip());
                        if (idx >= 0 && idx < sharedStrings.size()) {
                            val = sharedStrings.get(idx);
                        }
                    }
                } else if ("inlineStr".equals(cellType)) {
                    NodeList tList = cellEl.getElementsByTagName("t");
                    StringBuilder sb = new StringBuilder();
                    for (int k = 0; k < tList.getLength(); k++) sb.append(tList.item(k).getTextContent());
                    val = sb.toString();
                } else {
                    NodeList vList = cellEl.getElementsByTagName("v");
                    if (vList.getLength() > 0) val = vList.item(0).getTextContent();
                }
                rowVals.set(colIdx, val.strip());
            }
            rows.add(rowVals);
        }
        return rowsToQuestions(rows, subjectId, grade, defaultTopic);
    }

    private static int colIndex(String cellRef, int fallback) {
        if (cellRef == null || cellRef.isEmpty()) return fallback;
        Matcher m = CELL_COL.matcher(cellRef.toUpperCase(Locale.ROOT));
        if (!m.matches()) return fallback;
        String letters = m.group(1);
        int idx = 0;
        for (int i = 0; i < letters.length(); i++) {
            idx = idx * 26 + (letters.charAt(i) - 'A' + 1);
        }
        return idx - 1;
    }

    private List<UpsertQuestionRequest> parseCsv(String raw, String subjectId, int grade, String defaultTopic) {
        String text = raw.startsWith("\uFEFF") ? raw.substring(1) : raw;
        List<List<String>> rows = new ArrayList<>();
        List<String> currentRow = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean inQuotes = false;

        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (inQuotes) {
                if (ch == '"') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '"') {
                        cur.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    cur.append(ch);
                }
            } else {
                if (ch == '"') {
                    inQuotes = true;
                } else if (ch == ',') {
                    currentRow.add(cur.toString().strip());
                    cur.setLength(0);
                } else if (ch == '\n' || ch == '\r') {
                    if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                    currentRow.add(cur.toString().strip());
                    cur.setLength(0);
                    if (currentRow.stream().anyMatch(s -> !s.isEmpty())) {
                        rows.add(currentRow);
                    }
                    currentRow = new ArrayList<>();
                } else {
                    cur.append(ch);
                }
            }
        }
        if (!cur.isEmpty() || !currentRow.isEmpty()) {
            currentRow.add(cur.toString().strip());
            if (currentRow.stream().anyMatch(s -> !s.isEmpty())) {
                rows.add(currentRow);
            }
        }
        return rowsToQuestions(rows, subjectId, grade, defaultTopic);
    }

    private List<UpsertQuestionRequest> rowsToQuestions(
            List<List<String>> rows, String subjectId, int grade, String defaultTopic) {
        if (rows.isEmpty()) return List.of();
        int startRow = 0;
        String firstCell = rows.getFirst().isEmpty() ? "" : rows.getFirst().getFirst().toLowerCase(Locale.ROOT);
        if (firstCell.equals("type") || firstCell.equals("loại") || firstCell.equals("loai")) {
            startRow = 1;
        }
        List<UpsertQuestionRequest> out = new ArrayList<>();
        for (int r = startRow; r < rows.size(); r++) {
            List<String> row = rows.get(r);
            String type = cell(row, 0).toUpperCase(Locale.ROOT);
            String diffRaw = cell(row, 1).toUpperCase(Locale.ROOT);
            String difficulty = VALID_DIFF.contains(diffRaw) ? diffRaw : null;
            String topic = !cell(row, 2).isEmpty() ? cell(row, 2) : defaultTopic;
            String content = cell(row, 3);
            if (content.isEmpty()) continue;

            String optA = cell(row, 4), optB = cell(row, 5), optC = cell(row, 6), optD = cell(row, 7);
            String ans = cell(row, 8);
            String explanation = cell(row, 9);

            List<OptionInput> options = new ArrayList<>();
            if ("MCQ".equals(type)) {
                String ansUpper = ans.toUpperCase(Locale.ROOT);
                options.add(new OptionInput("A", optA, "A".equals(ansUpper)));
                options.add(new OptionInput("B", optB, "B".equals(ansUpper)));
                options.add(new OptionInput("C", optC, "C".equals(ansUpper)));
                options.add(new OptionInput("D", optD, "D".equals(ansUpper)));
                ans = ansUpper;
            } else if ("TRUE_FALSE_4".equals(type)) {
                Map<String, Boolean> tf = ExamGradingEngine.parseTrueFalseMap(ans);
                options.add(new OptionInput("a", optA, Boolean.TRUE.equals(tf.get("a"))));
                options.add(new OptionInput("b", optB, Boolean.TRUE.equals(tf.get("b"))));
                options.add(new OptionInput("c", optC, Boolean.TRUE.equals(tf.get("c"))));
                options.add(new OptionInput("d", optD, Boolean.TRUE.equals(tf.get("d"))));
            }
            out.add(new UpsertQuestionRequest(
                    0L, subjectId, grade, topic, type, difficulty, content,
                    options, ans, explanation.isEmpty() ? null : explanation, List.of()
            ));
        }
        return out;
    }

    private List<UpsertQuestionRequest> parseGift(String raw, String subjectId, int grade, String defaultTopic) {
        String cleaned = raw.replaceAll("(?m)^\\s*//.*$", "");
        Matcher m = GIFT_BLOCK.matcher(cleaned);
        List<UpsertQuestionRequest> out = new ArrayList<>();
        while (m.find()) {
            String title = m.group(1) == null ? "" : m.group(1).strip();
            String stem = m.group(2).strip();
            String body = m.group(3).strip();
            String topic = !title.isEmpty() ? title : defaultTopic;

            if (body.isEmpty()) {
                out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "ESSAY", null, stem, List.of(), "", null, List.of()));
                continue;
            }
            String upperBody = body.toUpperCase(Locale.ROOT);
            if (Set.of("T", "TRUE", "F", "FALSE").contains(upperBody)) {
                boolean isTrue = upperBody.startsWith("T");
                List<OptionInput> opts = List.of(
                        new OptionInput("A", "Đúng", isTrue),
                        new OptionInput("B", "Sai", !isTrue)
                );
                out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "MCQ", null, stem, opts, isTrue ? "A" : "B", null, List.of()));
                continue;
            }
            if (!body.contains("~")) {
                List<String> accepted = new ArrayList<>();
                Matcher eq = Pattern.compile("=([^=~#]+)").matcher(body);
                while (eq.find()) {
                    accepted.add(eq.group(1).strip());
                }
                String ans = accepted.isEmpty() ? body.replaceFirst("^=", "").strip() : String.join("|", accepted);
                out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "SHORT_ANSWER", null, stem, List.of(), ans, null, List.of()));
                continue;
            }

            // Multiple choice
            Matcher optM = Pattern.compile("([=~])([^=~]+)").matcher(body);
            List<OptionInput> opts = new ArrayList<>();
            String[] labels = {"A", "B", "C", "D", "E", "F"};
            String correctLabel = "A";
            int idx = 0;
            while (optM.find() && idx < labels.length) {
                boolean correct = "=".equals(optM.group(1));
                String txt = optM.group(2).replaceAll("#.*$", "").strip();
                String lbl = labels[idx++];
                if (correct) correctLabel = lbl;
                opts.add(new OptionInput(lbl, txt, correct));
            }
            out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "MCQ", null, stem, opts, correctLabel, null, List.of()));
        }
        return out;
    }

    private List<UpsertQuestionRequest> parseMoodleXml(byte[] bytes, String subjectId, int grade, String defaultTopic) {
        Document doc = parseXmlSafe(bytes);
        NodeList qNodes = doc.getElementsByTagName("question");
        List<UpsertQuestionRequest> out = new ArrayList<>();
        String[] labels = {"A", "B", "C", "D", "E", "F"};

        for (int i = 0; i < qNodes.getLength(); i++) {
            Element qEl = (Element) qNodes.item(i);
            String qType = qEl.getAttribute("type").strip().toLowerCase(Locale.ROOT);
            if ("category".equals(qType) || qType.isEmpty()) continue;

            String name = childText(qEl, "name");
            String stem = stripHtml(childText(qEl, "questiontext"));
            if (stem.isEmpty()) continue;
            String feedback = stripHtml(childText(qEl, "generalfeedback"));
            String topic = !name.isEmpty() ? name : defaultTopic;

            NodeList ansNodes = qEl.getChildNodes();
            List<Element> answers = new ArrayList<>();
            for (int j = 0; j < ansNodes.getLength(); j++) {
                if (ansNodes.item(j) instanceof Element el && "answer".equals(el.getTagName())) {
                    answers.add(el);
                }
            }

            if ("multichoice".equals(qType)) {
                List<OptionInput> opts = new ArrayList<>();
                String correct = "A";
                for (int idx = 0; idx < Math.min(answers.size(), labels.length); idx++) {
                    Element aEl = answers.get(idx);
                    double frac = parseDoubleSafe(aEl.getAttribute("fraction"));
                    boolean isCorr = frac > 0.0;
                    String lbl = labels[idx];
                    if (isCorr) correct = lbl;
                    opts.add(new OptionInput(lbl, stripHtml(firstTagText(aEl, "text")), isCorr));
                }
                out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "MCQ", null, stem, opts, correct,
                        feedback.isEmpty() ? null : feedback, List.of()));
            } else if ("shortanswer".equals(qType) || "numerical".equals(qType)) {
                List<String> accepted = new ArrayList<>();
                for (Element aEl : answers) {
                    if (parseDoubleSafe(aEl.getAttribute("fraction")) > 0.0) {
                        String t = stripHtml(firstTagText(aEl, "text"));
                        if (!t.isEmpty()) accepted.add(t);
                    }
                }
                out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "SHORT_ANSWER", null, stem, List.of(),
                        String.join("|", accepted), feedback.isEmpty() ? null : feedback, List.of()));
            } else if ("truefalse".equals(qType)) {
                boolean trueCorrect = true;
                for (Element aEl : answers) {
                    String t = stripHtml(firstTagText(aEl, "text")).toLowerCase(Locale.ROOT);
                    if (parseDoubleSafe(aEl.getAttribute("fraction")) > 0.0) {
                        trueCorrect = t.startsWith("t") || t.contains("đúng");
                    }
                }
                List<OptionInput> opts = List.of(
                        new OptionInput("A", "Đúng", trueCorrect),
                        new OptionInput("B", "Sai", !trueCorrect)
                );
                out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "MCQ", null, stem, opts,
                        trueCorrect ? "A" : "B", feedback.isEmpty() ? null : feedback, List.of()));
            } else if ("essay".equals(qType)) {
                out.add(new UpsertQuestionRequest(0L, subjectId, grade, topic, "ESSAY", null, stem, List.of(),
                        feedback, feedback.isEmpty() ? null : feedback, List.of()));
            }
        }
        return out;
    }

    private static Document parseXmlSafe(byte[] bytes) {
        try {
            DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
            dbf.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            dbf.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            dbf.setExpandEntityReferences(false);
            DocumentBuilder db = dbf.newDocumentBuilder();
            return db.parse(new ByteArrayInputStream(bytes));
        } catch (Exception e) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_XML", "Tệp XML không hợp lệ: " + e.getMessage());
        }
    }

    private static String childText(Element parent, String childTag) {
        NodeList nl = parent.getElementsByTagName(childTag);
        if (nl.getLength() == 0) return "";
        Element el = (Element) nl.item(0);
        return firstTagText(el, "text");
    }

    private static String firstTagText(Element el, String tag) {
        NodeList nl = el.getElementsByTagName(tag);
        if (nl.getLength() > 0) return nl.item(0).getTextContent().strip();
        return el.getTextContent().strip();
    }

    private static String stripHtml(String s) {
        if (s == null) return "";
        return s.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").strip();
    }

    private static double parseDoubleSafe(String s) {
        try {
            return Double.parseDouble(s.strip());
        } catch (Exception e) {
            return 0.0;
        }
    }

    private static String cell(List<String> row, int idx) {
        return idx < row.size() && row.get(idx) != null ? row.get(idx).strip() : "";
    }

    private static byte[] buildSampleXlsx() {
        List<List<String>> rows = List.of(
                List.of("type", "difficulty", "topic", "content", "optionA", "optionB", "optionC", "optionD", "answerKey", "explanation"),
                List.of("MCQ", "NB", "Hàm số", "Đạo hàm của hàm số y = x^4 - 2x^2 là:", "y' = 4x^3 - 4x", "y' = 4x^3 - 2x", "y' = x^3 - 4x", "y' = 4x^2 - 4x", "A", "Áp dụng công thức đạo hàm cơ bản."),
                List.of("TRUE_FALSE_4", "TH", "Khối đa diện", "Cho hình lập phương cạnh a. Xét tính đúng sai:", "Thể tích bằng a^3.", "Đường chéo bằng a√2.", "Diện tích toàn phần bằng 6a^2.", "Thể tích chóp bằng a^3/2.", "a:T,b:F,c:T,d:F", "Đường chéo chính bằng a√3."),
                List.of("SHORT_ANSWER", "VD", "Logarit", "Nghiệm của phương trình log_2(x - 1) = 3 là:", "", "", "", "", "9", "x - 1 = 8 => x = 9."),
                List.of("ESSAY", "VDC", "Tích phân", "Tính diện tích hình phẳng giới hạn bởi y = x^2 và y = 2x + 3.", "", "", "", "", "32/3", "Giao điểm x = -1, x = 3.")
        );
        String cols = "ABCDEFGHIJ";
        StringBuilder sheetData = new StringBuilder();
        for (int r = 0; r < rows.size(); r++) {
            sheetData.append("<row r=\"").append(r + 1).append("\">");
            List<String> row = rows.get(r);
            for (int c = 0; c < row.size(); c++) {
                sheetData.append("<c r=\"").append(cols.charAt(c)).append(r + 1)
                        .append("\" t=\"inlineStr\"><is><t>")
                        .append(escapeXml(row.get(c)))
                        .append("</t></is></c>");
            }
            sheetData.append("</row>");
        }
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
                writeZipEntry(zos, "[Content_Types].xml",
                        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                        + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                        + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                        + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                        + "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>"
                        + "<Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                        + "</Types>");
                writeZipEntry(zos, "_rels/.rels",
                        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                        + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                        + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/>"
                        + "</Relationships>");
                writeZipEntry(zos, "xl/workbook.xml",
                        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                        + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
                        + "<sheets><sheet name=\"Questions\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
                writeZipEntry(zos, "xl/_rels/workbook.xml.rels",
                        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                        + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                        + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/>"
                        + "</Relationships>");
                writeZipEntry(zos, "xl/worksheets/sheet1.xml",
                        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                        + "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>"
                        + sheetData + "</sheetData></worksheet>");
            }
            return baos.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static void writeZipEntry(ZipOutputStream zos, String name, String xml) throws Exception {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(xml.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }

    private static String buildSampleCsv() {
        return "type,difficulty,topic,content,optionA,optionB,optionC,optionD,answerKey,explanation\n"
                + "MCQ,NB,Hàm số,\"Đạo hàm của hàm số y = x^4 - 2x^2 là:\",\"y' = 4x^3 - 4x\",\"y' = 4x^3 - 2x\",\"y' = x^3 - 4x\",\"y' = 4x^2 - 4x\",A,\"Áp dụng công thức đạo hàm cơ bản.\"\n"
                + "SHORT_ANSWER,VD,Logarit,\"Nghiệm của phương trình log_2(x - 1) = 3 bằng bao nhiêu?\",,,,,9,\"x = 9.\"\n";
    }

    private static String buildSampleGift() {
        return "::Toán 12 - Hàm số:: Giá trị cực đại của y = x^3 - 3x + 2 bằng bao nhiêu? {\n  =4\n  ~0\n  ~2\n  ~-2\n}\n\n"
                + "::Hóa học 12 - Trả lời ngắn:: Số nguyên tử C trong C6H12O6 là bao nhiêu? {=6}\n";
    }

    private static String buildSampleMoodleXml() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<quiz>\n"
                + "  <question type=\"multichoice\">\n"
                + "    <name><text>Toán 12 - Nguyên hàm</text></name>\n"
                + "    <questiontext format=\"html\"><text>Họ nguyên hàm của f(x) = 2x + 1 là:</text></questiontext>\n"
                + "    <answer fraction=\"100\"><text>x^2 + x + C</text></answer>\n"
                + "    <answer fraction=\"0\"><text>2x^2 + C</text></answer>\n"
                + "  </question>\n</quiz>\n";
    }

    private static String escapeXml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
