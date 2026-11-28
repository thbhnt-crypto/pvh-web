import org.springframework.security.crypto.bcrypt.BCrypt;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.*;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableSolver;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableSolver.*;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;

/**
 * Deterministic M3+M4(H) dataset generator invoked by seed_demo_school.py.
 * Uses the exact production Tt22Calculator and TimetableSolver classes and emits
 * PostgreSQL COPY blocks for fast, atomic, reproducible ingestion.
 *
 * Respects fixed seed anchor date 2026-11-28:
 * - Past years (2024–2025, 2025–2026): complete HK1 + HK2 + annual results + SIGNED transcripts.
 * - Current year (2026–2027): in-progress HK1 (OPEN gradebooks, 1–2 TX + GK entered, partial published,
 *   empty CK HK1, no HK2, no semester/annual summaries, unsigned).
 * - Study topics (Điều 6 khoản 3 TT22): no standalone CHUYEN_DE gradebook/result; 3 combination subjects
 *   receive +1 TX column ("CĐ") in configured terms [1, 2]; TKB keeps 3 CHUYEN_DE periods/week.
 */
public class SeedM3Engine {
    private static final LocalDate SEED_DATE = LocalDate.of(2026, 11, 28);

    private static final LearningRules LEARNING_RULES = new LearningRules(
            6, new BigDecimal("6.5"), new BigDecimal("8.0"),
            new BigDecimal("5.0"), new BigDecimal("6.5"),
            new BigDecimal("3.5"), new BigDecimal("5.0"), 1, 2);
    private static final AwardRules AWARD_RULES = new AwardRules(new BigDecimal("9.0"), 6);
    private static final PromotionRules PROMOTION_RULES = new PromotionRules(45);

    private static final String[] COMMENTS_TOT = {
            "Chăm ngoan, tích cực phát biểu xây dựng bài và hoàn thành tốt nhiệm vụ học tập.",
            "Ý thức kỷ luật tốt, hòa đồng với tập thể lớp, có tinh thần tự giác cao.",
            "Năng nổ trong hoạt động phong trào, phương pháp học tập khoa học và hiệu quả."
    };
    private static final String[] COMMENTS_KHA = {
            "Chấp hành nội quy trường lớp, cần chủ động hơn ở các môn tự chọn.",
            "Có cố gắng trong học tập và rèn luyện, cần phân bổ thời gian ôn tập đều hơn."
    };
    private static final String[] COMMENTS_DAT = {
            "Cần nâng cao tính chuyên cần và tập trung hơn trong giờ học trên lớp."
    };

    record ClassSpec(int year, String name, int grade, String session, String roomCode,
                     String homeroomTeacher, String comboCode, Set<String> configuredStudyTopics,
                     List<SubjAssign> subjects) {
        List<SubjAssign> gradedSubjects() {
            return subjects.stream().filter(s -> !"CHUYEN_DE".equals(s.subjectId())).toList();
        }

        Set<String> studyTopicSubjects() {
            return configuredStudyTopics;
        }
    }

    record SubjAssign(String subjectId, String teacher, Mode mode, int periodsPerYear,
                      int periodsPerWeek, boolean preferDouble, boolean compulsory) {}

    record EnrollmentSpec(String student, int year, String className, String status, String guardian) {}

    private static LocalDate termStart(int year, int termNo) {
        return termNo == 1 ? LocalDate.of(year, 9, 5) : LocalDate.of(year + 1, 1, 16);
    }

    private static LocalDate termEnd(int year, int termNo) {
        return termNo == 1 ? LocalDate.of(year + 1, 1, 15) : LocalDate.of(year + 1, 5, 31);
    }

    public static void main(String[] args) throws Exception {
        if (args.length > 0 && "--bcrypt-only".equals(args[0])) {
            String secret = System.getenv("PVH_DEMO_SCHOOL_PASSWORD");
            if (secret == null || secret.isBlank() || secret.getBytes(StandardCharsets.UTF_8).length > 72) {
                throw new IllegalArgumentException("Invalid DEMO_SCHOOL_PASSWORD");
            }
            System.out.println(BCrypt.hashpw(secret, BCrypt.gensalt(12)));
            return;
        }

        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        Map<String, ClassSpec> classMap = new LinkedHashMap<>();
        List<EnrollmentSpec> enrollments = new ArrayList<>();
        Set<String> allStudents = new LinkedHashSet<>();
        Map<String, Integer> teacherIndex = new LinkedHashMap<>();
        Map<String, Integer> roomIndex = new LinkedHashMap<>();

        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.split("\t", -1);
            switch (parts[0]) {
                case "ROOM" -> roomIndex.put(parts[1], Integer.parseInt(parts[2]));
                case "TEACHER" -> teacherIndex.put(parts[1], Integer.parseInt(parts[2]));
                case "CLASS" -> {
                    int year = Integer.parseInt(parts[1]);
                    String name = parts[2];
                    int grade = Integer.parseInt(parts[3]);
                    String session = parts[4];
                    String roomCode = parts[5];
                    String hr = parts[6];
                    String combo = parts[7];
                    Set<String> cdSet = new LinkedHashSet<>();
                    if (parts.length > 8 && !parts[8].isBlank()) {
                        for (String tok : parts[8].split(",")) {
                            if (!tok.isBlank()) cdSet.add(tok.strip());
                        }
                    }
                    classMap.put(year + ":" + name, new ClassSpec(year, name, grade, session, roomCode, hr, combo, cdSet, new ArrayList<>()));
                }
                case "ASSIGN" -> {
                    String key = parts[1] + ":" + parts[2];
                    ClassSpec cs = classMap.get(key);
                    boolean compulsory = parts.length > 9 && Boolean.parseBoolean(parts[9]);
                    cs.subjects().add(new SubjAssign(
                            parts[3], parts[4], Mode.valueOf(parts[5]),
                            Integer.parseInt(parts[6]), Integer.parseInt(parts[7]),
                            Boolean.parseBoolean(parts[8]), compulsory));
                }
                case "ENROLL" -> {
                    allStudents.add(parts[1]);
                    enrollments.add(new EnrollmentSpec(
                            parts[1], Integer.parseInt(parts[2]), parts[3], parts[4],
                            parts[5].isEmpty() ? null : parts[5]));
                }
                default -> throw new IllegalArgumentException("Unknown directive: " + parts[0]);
            }
        }

        Random rng = new Random(27112026L);

        // Precompute student baseline ability N(7.05, 0.95) clamped [4.6, 9.5]
        Map<String, Double> studentAbility = new HashMap<>();
        for (String st : allStudents) {
            double ability = Math.max(4.6, Math.min(9.5, 7.05 + rng.nextGaussian() * 0.95));
            studentAbility.put(st, ability);
        }

        // Group enrollments by year:className
        Map<String, List<EnrollmentSpec>> classRoster = new LinkedHashMap<>();
        for (EnrollmentSpec e : enrollments) {
            classRoster.computeIfAbsent(e.year() + ":" + e.className(), k -> new ArrayList<>()).add(e);
        }

        BufferedWriter out = new BufferedWriter(new OutputStreamWriter(System.out, StandardCharsets.UTF_8), 1 << 16);

        // 1. Generate Attendance Sessions, Records, and Leave Requests up to SEED_DATE (2026-11-28)
        record AttKey(String student, int year, int term) {}
        Map<AttKey, int[]> absenceCounts = new HashMap<>();

        StringBuilder attSessionsBuf = new StringBuilder();
        StringBuilder attRecordsBuf = new StringBuilder();
        StringBuilder leaveReqBuf = new StringBuilder();

        int sessionSeq = 0;
        int leaveSeq = 0;
        for (ClassSpec cs : classMap.values()) {
            List<EnrollmentSpec> roster = classRoster.getOrDefault(cs.year() + ":" + cs.name(), List.of());
            for (int termNo = 1; termNo <= 2; termNo++) {
                if (termStart(cs.year(), termNo).isAfter(SEED_DATE)) {
                    continue; // HK2 of 2026-2027 has not started yet on 2026-11-28
                }
                LocalDate baseDate = termNo == 1 ? LocalDate.of(cs.year(), 9, 14) : LocalDate.of(cs.year() + 1, 2, 1);
                boolean inProgressTerm = termEnd(cs.year(), termNo).isAfter(SEED_DATE);
                for (int wk = 0; wk < 6; wk++) {
                    LocalDate sDate = baseDate.plusDays(wk * 14L);
                    if (sDate.isAfter(SEED_DATE)) {
                        continue;
                    }
                    boolean locked = !(inProgressTerm && wk == 5);
                    sessionSeq++;
                    String ts = inProgressTerm
                            ? sDate + " 17:00:00+07"
                            : (termNo == 1 ? (cs.year() + "-12-20") : ((cs.year() + 1) + "-05-20")) + " 17:00:00+07";
                    attSessionsBuf.append(sessionSeq).append('\t')
                            .append(cs.year()).append('\t')
                            .append(cs.name()).append('\t')
                            .append(sDate).append('\t')
                            .append(cs.session()).append('\t')
                            .append(locked ? "t" : "f").append('\t')
                            .append(ts).append('\n');

                    for (EnrollmentSpec enr : roster) {
                        double roll = rng.nextDouble();
                        String status;
                        String reason = "\\N";
                        if (roll < 0.025) {
                            status = "EXCUSED_ABSENCE";
                            reason = "Nghỉ phép gia đình / sức khỏe";
                            absenceCounts.computeIfAbsent(new AttKey(enr.student(), cs.year(), termNo), k -> new int[2])[0]++;
                            if (leaveSeq < 210 && rng.nextDouble() < 0.35) {
                                leaveSeq++;
                                String applicant = enr.guardian() != null ? enr.guardian() : enr.student();
                                leaveReqBuf.append(leaveSeq).append('\t')
                                        .append(enr.student()).append('\t')
                                        .append(cs.year()).append('\t')
                                        .append(cs.name()).append('\t')
                                        .append(applicant).append('\t')
                                        .append("ABSENCE\t")
                                        .append(sDate).append('\t')
                                        .append(sDate).append('\t')
                                        .append(cs.session()).append('\t')
                                        .append("Xin phép nghỉ học vì lý do sức khỏe").append('\t')
                                        .append("APPROVED\t")
                                        .append("GVCN đã xác nhận đơn xin phép").append('\t')
                                        .append(cs.homeroomTeacher()).append('\t')
                                        .append(sDate).append(" 07:30:00+07\n");
                            }
                        } else if (roll < 0.032) {
                            status = "UNEXCUSED_ABSENCE";
                            reason = "Vắng chưa rõ lý do";
                            absenceCounts.computeIfAbsent(new AttKey(enr.student(), cs.year(), termNo), k -> new int[2])[1]++;
                        } else if (roll < 0.042) {
                            status = "LATE";
                            reason = "Đi trễ đầu giờ";
                        } else {
                            status = "PRESENT";
                        }
                        attRecordsBuf.append(sessionSeq).append('\t')
                                .append(enr.student()).append('\t')
                                .append(status).append('\t')
                                .append(reason).append('\n');
                    }
                }
            }
            // Add deterministic PENDING and REJECTED leave requests in current HK1 (Nov 2026 <= SEED_DATE)
            if (cs.year() == 2026 && !roster.isEmpty()) {
                EnrollmentSpec sPending = roster.get(0);
                leaveSeq++;
                leaveReqBuf.append(leaveSeq).append('\t')
                        .append(sPending.student()).append('\t')
                        .append(2026).append('\t')
                        .append(cs.name()).append('\t')
                        .append(sPending.guardian() != null ? sPending.guardian() : sPending.student()).append('\t')
                        .append("ABSENCE\t2026-11-27\t2026-11-27\t").append(cs.session()).append('\t')
                        .append("Xin nghỉ khám sức khỏe định kỳ\tPENDING\t\\N\t\\N\t\\N\n");

                EnrollmentSpec sRejected = roster.get(1);
                leaveSeq++;
                leaveReqBuf.append(leaveSeq).append('\t')
                        .append(sRejected.student()).append('\t')
                        .append(2026).append('\t')
                        .append(cs.name()).append('\t')
                        .append(sRejected.guardian() != null ? sRejected.guardian() : sRejected.student()).append('\t')
                        .append("LATE\t2026-11-18\t2026-11-18\t").append(cs.session()).append('\t')
                        .append("Xin đến muộn việc riêng\tREJECTED\tCần bổ sung xác nhận của phụ huynh\t")
                        .append(cs.homeroomTeacher()).append("\t2026-11-18 07:15:00+07\n");
            }
        }

        writeCopyBlock(out, "ds_stage_att_sessions(seq, year, class_name, session_date, session_type, is_locked, updated_at)", attSessionsBuf);
        writeCopyBlock(out, "ds_stage_att_records(session_seq, student, status, reason)", attRecordsBuf);
        writeCopyBlock(out, "ds_stage_leaves(seq, student, year, class_name, applicant, request_type, from_date, to_date, session_type, reason, status, review_notes, reviewer, reviewed_at)", leaveReqBuf);

        // 2. Generate Gradebooks, Assessments, Scores, and exact TT22 Results
        StringBuilder gbBuf = new StringBuilder();
        StringBuilder assBuf = new StringBuilder();
        StringBuilder subjTermBuf = new StringBuilder();
        StringBuilder subjYearBuf = new StringBuilder();
        StringBuilder stuTermBuf = new StringBuilder();
        StringBuilder stuYearBuf = new StringBuilder();
        StringBuilder signoffBuf = new StringBuilder();

        out.write("COPY ds_stage_scores(ass_seq, student, attempt, val, absence_type, absence_reason, comment_val, teacher, entered_at) FROM STDIN;\n");

        int assSeq = 0;
        for (ClassSpec cs : classMap.values()) {
            List<EnrollmentSpec> roster = classRoster.getOrDefault(cs.year() + ":" + cs.name(), List.of());
            List<SubjAssign> gradedSubjects = cs.gradedSubjects();
            Set<String> cdSubjects = cs.studyTopicSubjects();

            Map<String, Map<String, Result>> hk1Results = new HashMap<>();
            Map<String, Map<String, Result>> hk2Results = new HashMap<>();

            boolean yearCompleted = !termEnd(cs.year(), 2).isAfter(SEED_DATE);

            for (int termNo = 1; termNo <= 2; termNo++) {
                LocalDate tStart = termStart(cs.year(), termNo);
                LocalDate tEnd = termEnd(cs.year(), termNo);
                if (tStart.isAfter(SEED_DATE)) {
                    continue; // Do not create HK2 gradebooks/assessments/scores in 2026-2027
                }
                boolean termInProgress = tEnd.isAfter(SEED_DATE);
                String gbStatus = termInProgress ? "OPEN" : "PUBLISHED";
                String lockTs = termNo == 1 ? (cs.year() + 1) + "-01-14 16:00:00+07" : (cs.year() + 1) + "-05-28 16:00:00+07";
                String pubTs = termNo == 1 ? (cs.year() + 1) + "-01-15 08:00:00+07" : (cs.year() + 1) + "-05-29 08:00:00+07";
                String fullEnterTs = termNo == 1 ? (cs.year() + 1) + "-01-10 15:00:00+07" : (cs.year() + 1) + "-05-24 15:00:00+07";
                LocalDate gkDate = termNo == 1 ? LocalDate.of(cs.year(), 11, 4) : LocalDate.of(cs.year() + 1, 3, 18);
                LocalDate ckDate = termNo == 1 ? LocalDate.of(cs.year(), 12, 26) : LocalDate.of(cs.year() + 1, 5, 14);

                for (SubjAssign sa : gradedSubjects) {
                    int baseTx = Tt22Calculator.regularCount(sa.mode(), sa.periodsPerYear());
                    boolean hasCd = cdSubjects.contains(sa.subjectId()); // default chuyen_de_tx_terms = [1, 2]
                    int txCount = baseTx + (hasCd ? 1 : 0);

                    gbBuf.append(cs.year()).append('\t')
                            .append(cs.name()).append('\t')
                            .append(termNo).append('\t')
                            .append(sa.subjectId()).append('\t')
                            .append(gbStatus).append('\t')
                            .append(termInProgress ? "\\N" : lockTs).append('\t')
                            .append(termInProgress ? "\\N" : pubTs).append('\n');

                    // In-progress HK1 (Nov 28, 2026): 1 TX entered for 2-TX subjects, 2 TX entered for 3/4-TX subjects;
                    // TX1 published on all subjects, TX2 & GK published on compulsory subjects (partial publish); CK empty.
                    int enteredTxCount = termInProgress ? (baseTx >= 3 ? 2 : 1) : txCount;

                    int[] txAssSeqs = new int[txCount];
                    for (int ord = 1; ord <= txCount; ord++) {
                        assSeq++;
                        txAssSeqs[ord - 1] = assSeq;
                        boolean isCdCol = hasCd && ord == txCount;
                        String colTitle = isCdCol ? "CĐ" : ("TX" + ord);
                        boolean colPublished;
                        String colUpdatedAt;
                        if (!termInProgress) {
                            colPublished = true;
                            colUpdatedAt = fullEnterTs;
                        } else if (ord == 1) {
                            colPublished = true;
                            colUpdatedAt = cs.year() + "-10-10 15:00:00+07";
                        } else if (ord <= enteredTxCount) {
                            colPublished = sa.compulsory();
                            colUpdatedAt = cs.year() + "-10-28 15:00:00+07";
                        } else {
                            colPublished = false;
                            colUpdatedAt = cs.year() + "-09-06 08:00:00+07";
                        }
                        assBuf.append(assSeq).append('\t')
                                .append(cs.year()).append('\t')
                                .append(cs.name()).append('\t')
                                .append(termNo).append('\t')
                                .append(sa.subjectId()).append('\t')
                                .append(colTitle).append('\t')
                                .append("TX\t").append(ord).append("\t\\N\t")
                                .append(colPublished ? "t" : "f").append('\t')
                                .append(colUpdatedAt).append('\n');
                    }

                    assSeq++;
                    int gkSeq = assSeq;
                    boolean gkPublished = !termInProgress || sa.compulsory();
                    String gkUpdatedAt = termInProgress ? (cs.year() + "-11-12 15:00:00+07") : fullEnterTs;
                    assBuf.append(gkSeq).append('\t')
                            .append(cs.year()).append('\t')
                            .append(cs.name()).append('\t')
                            .append(termNo).append('\t')
                            .append(sa.subjectId()).append('\t')
                            .append("Giữa kỳ\tMIDTERM\t1\t").append(gkDate).append('\t')
                            .append(gkPublished ? "t" : "f").append('\t')
                            .append(gkUpdatedAt).append('\n');

                    assSeq++;
                    int ckSeq = assSeq;
                    String ckUpdatedAt = termInProgress ? (cs.year() + "-09-06 08:00:00+07") : fullEnterTs;
                    assBuf.append(ckSeq).append('\t')
                            .append(cs.year()).append('\t')
                            .append(cs.name()).append('\t')
                            .append(termNo).append('\t')
                            .append(sa.subjectId()).append('\t')
                            .append("Cuối kỳ\tFINAL\t1\t").append(ckDate).append('\t')
                            .append(termInProgress ? "f" : "t").append('\t')
                            .append(ckUpdatedAt).append('\n');

                    for (int sIdx = 0; sIdx < roster.size(); sIdx++) {
                        EnrollmentSpec enr = roster.get(sIdx);
                        double base = studentAbility.get(enr.student())
                                + (((enr.student().hashCode() ^ sa.subjectId().hashCode()) & 0xFF) / 255.0 - 0.5) * 0.9;

                        if (termInProgress) {
                            String txTs = cs.year() + "-10-25 15:00:00+07";
                            for (int ord = 0; ord < enteredTxCount; ord++) {
                                Attempt att = genRegularAttempt(rng, sa.mode(), base);
                                writeScoreRow(out, txAssSeqs[ord], enr.student(), 1, att, null, sa.teacher(), txTs);
                            }
                            boolean leavePendingMakeup = !sa.compulsory() && sIdx == 0;
                            genPeriodic(out, rng, gkSeq, enr.student(), sa, base, gkUpdatedAt, leavePendingMakeup);
                            // No CK scores and no subject_term_results rows for in-progress HK1!
                            continue;
                        }

                        List<Attempt> txAttempts = new ArrayList<>(txCount);
                        for (int ord = 0; ord < txCount; ord++) {
                            Attempt att = genRegularAttempt(rng, sa.mode(), base);
                            txAttempts.add(att);
                            writeScoreRow(out, txAssSeqs[ord], enr.student(), 1, att, null, sa.teacher(), fullEnterTs);
                        }

                        Periodic gk = genPeriodic(out, rng, gkSeq, enr.student(), sa, base, fullEnterTs, false);
                        Periodic ck = genPeriodic(out, rng, ckSeq, enr.student(), sa, base, fullEnterTs, false);

                        Result semRes = Tt22Calculator.semester(sa.mode(), txCount, txAttempts, gk, ck);
                        (termNo == 1 ? hk1Results : hk2Results)
                                .computeIfAbsent(enr.student(), k -> new LinkedHashMap<>())
                                .put(sa.subjectId(), semRes);

                        subjTermBuf.append(enr.student()).append('\t')
                                .append(sa.subjectId()).append('\t')
                                .append(cs.year()).append('\t')
                                .append(termNo).append('\t')
                                .append(semRes.average() == null ? "\\N" : semRes.average().toPlainString()).append('\t')
                                .append(semRes.comment() == null ? "\\N" : semRes.comment().name()).append('\t')
                                .append(semRes.complete() ? "t" : "f").append('\t')
                                .append(lockTs).append('\n');
                    }
                }
            }

            if (!yearCompleted) {
                continue; // Current year 2026-2027 is mid-HK1: no term summaries, no annual results, no signoffs yet
            }

            // Compute student term & annual aggregates via Tt22Calculator for completed years (2024, 2025)
            String t1Lock = (cs.year() + 1) + "-01-15 16:00:00+07";
            String yLockTs = (cs.year() + 1) + "-05-30 16:00:00+07";
            String signTs = (cs.year() + 1) + "-05-31 16:00:00+07";

            for (EnrollmentSpec enr : roster) {
                Map<String, Result> r1Map = hk1Results.getOrDefault(enr.student(), Map.of());
                Map<String, Result> r2Map = hk2Results.getOrDefault(enr.student(), Map.of());

                List<Result> r1List = gradedSubjects.stream().map(s -> r1Map.get(s.subjectId())).toList();
                List<Result> r2List = gradedSubjects.stream().map(s -> r2Map.get(s.subjectId())).toList();

                int[] abs1 = absenceCounts.getOrDefault(new AttKey(enr.student(), cs.year(), 1), new int[]{0, 0});
                int[] abs2 = absenceCounts.getOrDefault(new AttKey(enr.student(), cs.year(), 2), new int[]{0, 0});

                Level cond1 = pickConduct(rng, abs1[1]);
                Level cond2 = pickConduct(rng, abs2[1]);
                String cmt1 = pickComment(rng, cond1);
                String cmt2 = pickComment(rng, cond2);

                Level learn1 = Tt22Calculator.learning(r1List, LEARNING_RULES);
                Award award1 = Tt22Calculator.award(learn1, cond1, r1List, AWARD_RULES);
                stuTermBuf.append(enr.student()).append('\t')
                        .append(cs.year()).append("\t1\t")
                        .append(cs.name()).append('\t')
                        .append(learn1 == null ? "\\N" : learn1.name()).append('\t')
                        .append(cond1.name()).append('\t')
                        .append(abs1[0]).append('\t').append(abs1[1]).append('\t')
                        .append(cmt1).append('\t')
                        .append(award1 == null ? "\\N" : award1.name()).append('\t')
                        .append(t1Lock).append('\n');

                Level learn2 = Tt22Calculator.learning(r2List, LEARNING_RULES);
                Award award2 = Tt22Calculator.award(learn2, cond2, r2List, AWARD_RULES);
                stuTermBuf.append(enr.student()).append('\t')
                        .append(cs.year()).append("\t2\t")
                        .append(cs.name()).append('\t')
                        .append(learn2 == null ? "\\N" : learn2.name()).append('\t')
                        .append(cond2.name()).append('\t')
                        .append(abs2[0]).append('\t').append(abs2[1]).append('\t')
                        .append(cmt2).append('\t')
                        .append(award2 == null ? "\\N" : award2.name()).append('\t')
                        .append(yLockTs).append('\n');

                List<Result> annualSubjList = new ArrayList<>(gradedSubjects.size());
                for (SubjAssign sa : gradedSubjects) {
                    Result yr = Tt22Calculator.year(sa.mode(), r1Map.get(sa.subjectId()), r2Map.get(sa.subjectId()));
                    annualSubjList.add(yr);
                    subjYearBuf.append(enr.student()).append('\t')
                            .append(sa.subjectId()).append('\t')
                            .append(cs.year()).append('\t')
                            .append(yr.average() == null ? "\\N" : yr.average().toPlainString()).append('\t')
                            .append(yr.comment() == null ? "\\N" : yr.comment().name()).append('\t')
                            .append(yr.complete() ? "t" : "f").append('\n');
                }

                Level annualLearn = Tt22Calculator.learning(annualSubjList, LEARNING_RULES);
                Level annualCond = Tt22Calculator.yearConduct(cond1, cond2);
                Award annualAward = Tt22Calculator.award(annualLearn, annualCond, annualSubjList, AWARD_RULES);
                int totalExc = abs1[0] + abs2[0];
                int totalUnexc = abs1[1] + abs2[1];
                Promotion promo = Tt22Calculator.promotion(annualLearn, annualCond, totalExc + totalUnexc, PROMOTION_RULES);
                String dbPromo = promo == null ? "\\N"
                        : (promo == Promotion.REN_LUYEN_HE_VA_KIEM_TRA_LAI ? Promotion.REN_LUYEN_HE.name() : promo.name());

                stuYearBuf.append(enr.student()).append('\t')
                        .append(cs.year()).append('\t')
                        .append(cs.name()).append('\t')
                        .append(annualLearn == null ? "\\N" : annualLearn.name()).append('\t')
                        .append(annualCond == null ? "\\N" : annualCond.name()).append('\t')
                        .append(totalExc).append('\t').append(totalUnexc).append('\t')
                        .append(cmt2).append('\t')
                        .append(annualAward == null ? "\\N" : annualAward.name()).append('\t')
                        .append(dbPromo).append('\t')
                        .append(yLockTs).append('\n');

                signoffBuf.append(enr.student()).append('\t')
                        .append(cs.year()).append("\t1\tSIGNED\t").append(signTs).append('\n');
            }
        }

        out.write("\\.\n");
        writeCopyBlock(out, "ds_stage_gradebooks(year, class_name, term_no, subject_id, status, locked_at, published_at)", gbBuf);
        writeCopyBlock(out, "ds_stage_assessments(seq, year, class_name, term_no, subject_id, title, assessment_type, ordinal, scheduled_date, is_published, updated_at)", assBuf);
        writeCopyBlock(out, "ds_stage_subj_term(student, subject_id, year, term_no, avg_score, comment_val, is_complete, locked_at)", subjTermBuf);
        writeCopyBlock(out, "ds_stage_subj_year(student, subject_id, year, avg_score, comment_val, is_complete)", subjYearBuf);
        writeCopyBlock(out, "ds_stage_stu_term(student, year, term_no, class_name, learning_result, conduct_result, excused, unexcused, homeroom_comment, title, locked_at)", stuTermBuf);
        writeCopyBlock(out, "ds_stage_stu_year(student, year, class_name, learning_result, conduct_result, excused, unexcused, homeroom_comment, title, promotion_status, locked_at)", stuYearBuf);
        writeCopyBlock(out, "ds_stage_signoffs(student, year, revision, state, signed_at)", signoffBuf);

        // 3. Generate Timetables for 2026-2027 HK1 & HK2 using TimetableSolver (keeps CHUYEN_DE 3 periods/week)
        Map<Integer, String> revTeacher = new HashMap<>();
        teacherIndex.forEach((k, v) -> revTeacher.put(v, k));
        Map<Integer, String> revRoom = new HashMap<>();
        roomIndex.forEach((k, v) -> revRoom.put(v, k));

        List<ClassSpec> currentClasses = classMap.values().stream().filter(c -> c.year() == 2026).toList();
        List<Classroom> solverClasses = new ArrayList<>();
        Map<Long, String> classIdToName = new HashMap<>();
        List<Requirement> solverReqs = new ArrayList<>();
        List<Room> solverRooms = new ArrayList<>();
        roomIndex.forEach((code, idx) -> {
            String rType = code.contains("LAB") ? "LAB" : (code.contains("GYM") ? "GYM" : "CLASSROOM");
            solverRooms.add(new Room(idx, rType, 45));
        });

        for (int i = 0; i < currentClasses.size(); i++) {
            ClassSpec cs = currentClasses.get(i);
            long cid = i + 1L;
            classIdToName.put(cid, cs.name());
            solverClasses.add(new Classroom(
                    cid, Session.valueOf(cs.session()),
                    (long) roomIndex.get(cs.roomCode()),
                    (long) teacherIndex.get(cs.homeroomTeacher()), 42));
            for (SubjAssign sa : cs.subjects()) {
                solverReqs.add(new Requirement(
                        cid, sa.subjectId(), teacherIndex.get(sa.teacher()),
                        sa.periodsPerWeek(), sa.preferDouble(), null));
            }
        }

        String sampleTeacher1 = currentClasses.get(0).subjects().get(0).teacher();
        String sampleTeacher2 = currentClasses.get(1).subjects().get(1).teacher();
        Set<Unavailable> unavailable = Set.of(
                new Unavailable(teacherIndex.get(sampleTeacher1), new Slot(3, Session.MORNING, 4)),
                new Unavailable(teacherIndex.get(sampleTeacher2), new Slot(5, Session.MORNING, 3))
        );
        Map<String, Integer> weights = Map.of(
                "SPLIT_TWO", 3, "DOUBLE_PERIOD", 3, "TEACHER_GAP", 2, "TEACHER_MAX_PER_DAY", 2, "BALANCE_DAYS", 1);

        TimetableSolver solver = new TimetableSolver();
        Problem problem = new Problem(solverClasses, solverRooms, solverReqs, unavailable, List.of(), weights);

        StringBuilder tkbUnavailBuf = new StringBuilder();
        StringBuilder tkbVerBuf = new StringBuilder();
        StringBuilder tkbEntryBuf = new StringBuilder();
        StringBuilder tkbViolBuf = new StringBuilder();

        for (int termNo = 1; termNo <= 2; termNo++) {
            tkbUnavailBuf.append(sampleTeacher1).append('\t').append(termNo).append("\t3\tMORNING\t4\tHọp chuyên môn cụm trường\n");
            tkbUnavailBuf.append(sampleTeacher2).append('\t').append(termNo).append("\t5\tMORNING\t3\tBồi dưỡng nghiệp vụ\n");

            int seed = 20260 + termNo;
            Solution sol = solver.solve(problem, seed);
            long hardCount = sol.violations().stream().filter(v -> v.severity() == Severity.HARD).count();
            if (hardCount > 0 || sol.entries().size() != 12 * 29) {
                throw new IllegalStateException("TimetableSolver produced invalid demo timetable for term " + termNo
                        + ": entries=" + sol.entries().size() + ", hardViolations=" + hardCount);
            }

            String genTs = termNo == 1 ? "2026-09-01 08:00:00+07" : "2026-11-20 08:00:00+07";
            String subTs = termNo == 1 ? "2026-09-01 09:00:00+07" : "2026-11-20 09:00:00+07";
            String appTs = termNo == 1 ? "2026-09-01 14:00:00+07" : "2026-11-21 14:00:00+07";
            String pubTs = termNo == 1 ? "2026-09-02 08:00:00+07" : "2026-11-22 08:00:00+07";

            tkbVerBuf.append(termNo).append('\t')
                    .append("DS-TKB-HK").append(termNo).append("-2026\t")
                    .append(seed).append('\t')
                    .append(sol.violations().size()).append('\t')
                    .append(genTs).append('\t').append(subTs).append('\t')
                    .append(appTs).append('\t').append(pubTs).append('\n');

            for (Entry e : sol.entries()) {
                String tName = e.teacherId() == null ? "\\N" : revTeacher.get(e.teacherId().intValue());
                String rCode = e.roomId() == null ? "\\N" : revRoom.get(e.roomId().intValue());
                tkbEntryBuf.append(termNo).append('\t')
                        .append(classIdToName.get(e.classId())).append('\t')
                        .append(e.slot().day()).append('\t')
                        .append(e.slot().session().name()).append('\t')
                        .append(e.slot().period()).append('\t')
                        .append(e.subjectId()).append('\t')
                        .append(tName).append('\t')
                        .append(rCode).append('\t')
                        .append(e.kind().name()).append('\t')
                        .append(e.locked() ? "t" : "f").append('\n');
            }

            for (Violation v : sol.violations()) {
                String classDetail = v.details().containsKey("classId")
                        ? "\"" + classIdToName.get(((Number) v.details().get("classId")).longValue()) + "\"" : "null";
                String subjDetail = v.details().containsKey("subjectId")
                        ? "\"" + v.details().get("subjectId") + "\"" : "null";
                String teacherDetail = v.details().containsKey("teacherId")
                        ? "\"" + revTeacher.get(((Number) v.details().get("teacherId")).intValue()) + "\"" : "null";
                String json = "{\"message\":\"" + v.message() + "\",\"className\":" + classDetail
                        + ",\"subjectId\":" + subjDetail + ",\"teacher\":" + teacherDetail + "}";
                tkbViolBuf.append(termNo).append('\t')
                        .append(v.constraintKey()).append('\t')
                        .append(v.severity().name()).append('\t')
                        .append(json).append('\n');
            }
        }

        writeCopyBlock(out, "ds_stage_unavail(teacher, term_no, day_of_week, session, period_no, reason)", tkbUnavailBuf);
        writeCopyBlock(out, "ds_stage_tkb_versions(term_no, name, seed, violation_count, generated_at, submitted_at, approved_at, published_at)", tkbVerBuf);
        writeCopyBlock(out, "ds_stage_tkb_entries(term_no, class_name, day_of_week, session, period_no, subject_id, teacher, room_code, kind, is_locked)", tkbEntryBuf);
        writeCopyBlock(out, "ds_stage_tkb_violations(term_no, constraint_key, severity, detail_json)", tkbViolBuf);

        out.flush();
    }

    private static Attempt genRegularAttempt(Random rng, Mode mode, double base) {
        if (mode == Mode.COMMENT) {
            return new Attempt(null, rng.nextDouble() < 0.996 ? Comment.DAT : Comment.CHUA_DAT, Absence.NONE);
        }
        double raw = Math.max(3.5, Math.min(10.0, base + rng.nextGaussian() * 0.75));
        BigDecimal val = BigDecimal.valueOf(Math.round(raw * 10.0) / 10.0).setScale(1, RoundingMode.HALF_UP);
        return new Attempt(val, null, Absence.NONE);
    }

    private static Periodic genPeriodic(
            BufferedWriter out, Random rng, int assSeq, String student, SubjAssign sa,
            double base, String enterTs, boolean leaveExcusedWithoutMakeup) throws Exception {
        if (leaveExcusedWithoutMakeup) {
            Attempt first = new Attempt(null, null, Absence.EXCUSED);
            writeScoreRow(out, assSeq, student, 1, first, "Nghỉ ốm có giấy xin phép", sa.teacher(), enterTs);
            return new Periodic(first, null);
        }
        double absentRoll = rng.nextDouble();
        if (absentRoll < 0.03) {
            if (rng.nextDouble() < 0.86) {
                Attempt first = new Attempt(null, null, Absence.EXCUSED);
                writeScoreRow(out, assSeq, student, 1, first, "Nghỉ ốm có phép", sa.teacher(), enterTs);
                Attempt makeup = genRegularAttempt(rng, sa.mode(), base - 0.1);
                writeScoreRow(out, assSeq, student, 2, makeup, null, sa.teacher(), enterTs);
                return new Periodic(first, makeup);
            } else {
                Attempt first = new Attempt(null, null, Absence.UNEXCUSED);
                writeScoreRow(out, assSeq, student, 1, first, "Vắng kiểm tra không phép", sa.teacher(), enterTs);
                return new Periodic(first, null);
            }
        }
        Attempt first = genRegularAttempt(rng, sa.mode(), base);
        writeScoreRow(out, assSeq, student, 1, first, null, sa.teacher(), enterTs);
        return new Periodic(first, null);
    }

    private static void writeScoreRow(
            BufferedWriter out, int assSeq, String student, int attempt, Attempt data,
            String reason, String teacher, String enterTs) throws Exception {
        out.write(Integer.toString(assSeq));
        out.write('\t');
        out.write(student);
        out.write('\t');
        out.write(Integer.toString(attempt));
        out.write('\t');
        out.write(data.score() == null ? "\\N" : data.score().toPlainString());
        out.write('\t');
        out.write(data.absence().name());
        out.write('\t');
        out.write(reason == null ? "\\N" : reason);
        out.write('\t');
        out.write(data.comment() == null ? "\\N" : data.comment().name());
        out.write('\t');
        out.write(teacher);
        out.write('\t');
        out.write(enterTs);
        out.write('\n');
    }

    private static Level pickConduct(Random rng, int unexcusedAbsences) {
        if (unexcusedAbsences >= 2) return Level.DAT;
        double r = rng.nextDouble();
        if (unexcusedAbsences == 1) return r < 0.80 ? Level.KHA : Level.DAT;
        return r < 0.76 ? Level.TOT : (r < 0.97 ? Level.KHA : Level.DAT);
    }

    private static String pickComment(Random rng, Level conduct) {
        return switch (conduct) {
            case TOT -> COMMENTS_TOT[rng.nextInt(COMMENTS_TOT.length)];
            case KHA -> COMMENTS_KHA[rng.nextInt(COMMENTS_KHA.length)];
            default -> COMMENTS_DAT[0];
        };
    }

    private static void writeCopyBlock(BufferedWriter out, String tableAndCols, StringBuilder rows) throws Exception {
        out.write("COPY ");
        out.write(tableAndCols);
        out.write(" FROM STDIN;\n");
        out.write(rows.toString());
        out.write("\\.\n");
    }
}
