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
 * Deterministic M3 dataset generator invoked by seed_demo_school.py.
 * Uses the exact production Tt22Calculator and TimetableSolver classes and emits
 * PostgreSQL COPY blocks for fast, atomic, reproducible ingestion.
 */
public class SeedM3Engine {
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
                     String homeroomTeacher, String comboCode, List<SubjAssign> subjects) {}

    record SubjAssign(String subjectId, String teacher, Mode mode, int periodsPerYear,
                      int periodsPerWeek, boolean preferDouble) {}

    record EnrollmentSpec(String student, int year, String className, String status, String guardian) {}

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
                    classMap.put(year + ":" + name, new ClassSpec(year, name, grade, session, roomCode, hr, combo, new ArrayList<>()));
                }
                case "ASSIGN" -> {
                    String key = parts[1] + ":" + parts[2];
                    ClassSpec cs = classMap.get(key);
                    cs.subjects().add(new SubjAssign(
                            parts[3], parts[4], Mode.valueOf(parts[5]),
                            Integer.parseInt(parts[6]), Integer.parseInt(parts[7]), Boolean.parseBoolean(parts[8])));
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

        // 1. Generate Attendance Sessions, Records, and Leave Requests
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
                LocalDate baseDate = termNo == 1 ? LocalDate.of(cs.year(), 9, 14) : LocalDate.of(cs.year() + 1, 2, 1);
                for (int wk = 0; wk < 6; wk++) {
                    LocalDate sDate = baseDate.plusDays(wk * 14L);
                    boolean locked = !(cs.year() == 2026 && termNo == 2 && wk == 5);
                    sessionSeq++;
                    String ts = (termNo == 1 ? (cs.year() + "-12-20") : ((cs.year() + 1) + "-05-20")) + " 17:00:00+07";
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
            // Add deterministic PENDING and REJECTED leave requests in current year
            if (cs.year() == 2026 && !roster.isEmpty()) {
                EnrollmentSpec sPending = roster.get(0);
                leaveSeq++;
                leaveReqBuf.append(leaveSeq).append('\t')
                        .append(sPending.student()).append('\t')
                        .append(2026).append('\t')
                        .append(cs.name()).append('\t')
                        .append(sPending.guardian() != null ? sPending.guardian() : sPending.student()).append('\t')
                        .append("ABSENCE\t2027-05-10\t2027-05-10\t").append(cs.session()).append('\t')
                        .append("Xin nghỉ khám sức khỏe định kỳ\tPENDING\t\\N\t\\N\t\\N\n");

                EnrollmentSpec sRejected = roster.get(1);
                leaveSeq++;
                leaveReqBuf.append(leaveSeq).append('\t')
                        .append(sRejected.student()).append('\t')
                        .append(2026).append('\t')
                        .append(cs.name()).append('\t')
                        .append(sRejected.guardian() != null ? sRejected.guardian() : sRejected.student()).append('\t')
                        .append("LATE\t2027-03-15\t2027-03-15\t").append(cs.session()).append('\t')
                        .append("Xin đến muộn việc riêng\tREJECTED\tCần bổ sung xác nhận của phụ huynh\t")
                        .append(cs.homeroomTeacher()).append("\t2027-03-15 07:15:00+07\n");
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
            // Map student -> term -> subjectId -> Result
            Map<String, Map<String, Result>> hk1Results = new HashMap<>();
            Map<String, Map<String, Result>> hk2Results = new HashMap<>();

            for (int termNo = 1; termNo <= 2; termNo++) {
                boolean isOpen = (cs.year() == 2026 && termNo == 2 && cs.grade() == 10);
                String gbStatus = isOpen ? "OPEN" : "PUBLISHED";
                String lockTs = termNo == 1 ? (cs.year() + 1) + "-01-14 16:00:00+07" : (cs.year() + 1) + "-05-28 16:00:00+07";
                String pubTs = termNo == 1 ? (cs.year() + 1) + "-01-15 08:00:00+07" : (cs.year() + 1) + "-05-29 08:00:00+07";
                String enterTs = termNo == 1 ? (cs.year() + 1) + "-01-10 15:00:00+07" : (cs.year() + 1) + "-05-24 15:00:00+07";
                LocalDate gkDate = termNo == 1 ? LocalDate.of(cs.year(), 11, 4) : LocalDate.of(cs.year() + 1, 3, 18);
                LocalDate ckDate = termNo == 1 ? LocalDate.of(cs.year(), 12, 26) : LocalDate.of(cs.year() + 1, 5, 14);

                for (SubjAssign sa : cs.subjects()) {
                    int txCount = Tt22Calculator.regularCount(sa.mode(), sa.periodsPerYear());
                    gbBuf.append(cs.year()).append('\t')
                            .append(cs.name()).append('\t')
                            .append(termNo).append('\t')
                            .append(sa.subjectId()).append('\t')
                            .append(gbStatus).append('\t')
                            .append(isOpen ? "\\N" : lockTs).append('\t')
                            .append(isOpen ? "\\N" : pubTs).append('\n');

                    int[] txAssSeqs = new int[txCount];
                    for (int ord = 1; ord <= txCount; ord++) {
                        assSeq++;
                        txAssSeqs[ord - 1] = assSeq;
                        assBuf.append(assSeq).append('\t')
                                .append(cs.year()).append('\t')
                                .append(cs.name()).append('\t')
                                .append(termNo).append('\t')
                                .append(sa.subjectId()).append('\t')
                                .append("TX").append(ord).append('\t')
                                .append("TX\t").append(ord).append("\t\\N\t")
                                .append(isOpen ? "f" : "t").append('\t')
                                .append(enterTs).append('\n');
                    }
                    assSeq++;
                    int gkSeq = assSeq;
                    assBuf.append(gkSeq).append('\t')
                            .append(cs.year()).append('\t')
                            .append(cs.name()).append('\t')
                            .append(termNo).append('\t')
                            .append(sa.subjectId()).append('\t')
                            .append("Giữa kỳ\tMIDTERM\t1\t").append(gkDate).append('\t')
                            .append(isOpen ? "f" : "t").append('\t')
                            .append(enterTs).append('\n');

                    assSeq++;
                    int ckSeq = assSeq;
                    assBuf.append(ckSeq).append('\t')
                            .append(cs.year()).append('\t')
                            .append(cs.name()).append('\t')
                            .append(termNo).append('\t')
                            .append(sa.subjectId()).append('\t')
                            .append("Cuối kỳ\tFINAL\t1\t").append(ckDate).append('\t')
                            .append(isOpen ? "f" : "t").append('\t')
                            .append(enterTs).append('\n');

                    for (int sIdx = 0; sIdx < roster.size(); sIdx++) {
                        EnrollmentSpec enr = roster.get(sIdx);
                        double base = studentAbility.get(enr.student())
                                + (((enr.student().hashCode() ^ sa.subjectId().hashCode()) & 0xFF) / 255.0 - 0.5) * 0.9;

                        List<Attempt> txAttempts = new ArrayList<>(txCount);
                        for (int ord = 0; ord < txCount; ord++) {
                            Attempt att = genRegularAttempt(rng, sa.mode(), base);
                            txAttempts.add(att);
                            writeScoreRow(out, txAssSeqs[ord], enr.student(), 1, att, null, sa.teacher(), enterTs);
                        }

                        boolean leavePendingMakeup = isOpen && sIdx == 0 && "TOAN".equals(sa.subjectId());
                        Periodic gk = genPeriodic(out, rng, gkSeq, enr.student(), sa, base, enterTs, leavePendingMakeup);
                        Periodic ck = genPeriodic(out, rng, ckSeq, enr.student(), sa, base, enterTs, false);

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
                                .append(isOpen ? "\\N" : lockTs).append('\n');
                    }
                }
            }

            // Compute student term & annual aggregates via Tt22Calculator
            boolean yearSigned = cs.year() < 2026;
            boolean yearCompleteClass = cs.year() < 2026 || cs.grade() >= 11;
            String yLockTs = (cs.year() + 1) + "-05-30 16:00:00+07";
            String signTs = (cs.year() + 1) + "-05-31 16:00:00+07";

            for (EnrollmentSpec enr : roster) {
                Map<String, Result> r1Map = hk1Results.getOrDefault(enr.student(), Map.of());
                Map<String, Result> r2Map = hk2Results.getOrDefault(enr.student(), Map.of());

                List<Result> r1List = cs.subjects().stream().map(s -> r1Map.get(s.subjectId())).toList();
                List<Result> r2List = cs.subjects().stream().map(s -> r2Map.get(s.subjectId())).toList();

                int[] abs1 = absenceCounts.getOrDefault(new AttKey(enr.student(), cs.year(), 1), new int[]{0, 0});
                int[] abs2 = absenceCounts.getOrDefault(new AttKey(enr.student(), cs.year(), 2), new int[]{0, 0});

                Level cond1 = pickConduct(rng, abs1[1]);
                Level cond2 = pickConduct(rng, abs2[1]);
                String cmt1 = pickComment(rng, cond1);
                String cmt2 = pickComment(rng, cond2);

                Level learn1 = Tt22Calculator.learning(r1List, LEARNING_RULES);
                Award award1 = Tt22Calculator.award(learn1, cond1, r1List, AWARD_RULES);
                String t1Lock = (cs.year() + 1) + "-01-15 16:00:00+07";
                stuTermBuf.append(enr.student()).append('\t')
                        .append(cs.year()).append("\t1\t")
                        .append(cs.name()).append('\t')
                        .append(learn1 == null ? "\\N" : learn1.name()).append('\t')
                        .append(cond1.name()).append('\t')
                        .append(abs1[0]).append('\t').append(abs1[1]).append('\t')
                        .append(cmt1).append('\t')
                        .append(award1 == null ? "\\N" : award1.name()).append('\t')
                        .append(yearSigned ? t1Lock : "\\N").append('\n');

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
                        .append(yearSigned ? yLockTs : "\\N").append('\n');

                List<Result> annualSubjList = new ArrayList<>(cs.subjects().size());
                for (SubjAssign sa : cs.subjects()) {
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

                stuYearBuf.append(enr.student()).append('\t')
                        .append(cs.year()).append('\t')
                        .append(cs.name()).append('\t')
                        .append(annualLearn == null ? "\\N" : annualLearn.name()).append('\t')
                        .append(annualCond == null ? "\\N" : annualCond.name()).append('\t')
                        .append(totalExc).append('\t').append(totalUnexc).append('\t')
                        .append(cmt2).append('\t')
                        .append(annualAward == null ? "\\N" : annualAward.name()).append('\t')
                        .append(promo == null ? "\\N" : promo.name()).append('\t')
                        .append(yearSigned ? yLockTs : "\\N").append('\n');

                if (yearSigned) {
                    signoffBuf.append(enr.student()).append('\t')
                            .append(cs.year()).append("\t1\tSIGNED\t").append(signTs).append('\n');
                } else if (yearCompleteClass) {
                    signoffBuf.append(enr.student()).append('\t')
                            .append(cs.year()).append("\t1\tUNSIGNED\t\\N\n");
                }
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

        // 3. Generate Timetables for 2026-2027 HK1 & HK2 using TimetableSolver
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

        // Deterministic teacher unavailability (avoiding Monday P1 and Saturday P5)
        String sampleTeacher1 = currentClasses.get(0).subjects().get(0).teacher();
        String sampleTeacher2 = currentClasses.get(1).subjects().get(1).teacher();
        Set<Unavailable> unavailable = Set.of(
                new Unavailable(teacherIndex.get(sampleTeacher1), new Slot(3, Session.MORNING, 4)),
                new Unavailable(teacherIndex.get(sampleTeacher2), new Slot(5, Session.MORNING, 3))
        );
        Map<String, Integer> weights = Map.of("SPLIT_TWO", 3, "DOUBLE_PERIOD", 3, "TEACHER_GAP", 2, "BALANCE_DAYS", 1);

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

            String genTs = termNo == 1 ? "2026-09-01 08:00:00+07" : "2027-01-12 08:00:00+07";
            String subTs = termNo == 1 ? "2026-09-01 09:00:00+07" : "2027-01-12 09:00:00+07";
            String appTs = termNo == 1 ? "2026-09-01 14:00:00+07" : "2027-01-12 14:00:00+07";
            String pubTs = termNo == 1 ? "2026-09-02 08:00:00+07" : "2027-01-13 08:00:00+07";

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
