package vn.edu.thptphanvanhon.backend.modules.timetable;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

public final class TimetableSolver {
    private static final int SEARCH_LIMIT = 80_000;
    private static final int LOCAL_MOVES = 1_200;
    private static final String ACTIVITIES = "HDTN_HN";
    private static final Comparator<Slot> SLOT_ORDER = Comparator.comparingInt(Slot::day).thenComparing(Slot::session)
            .thenComparingInt(Slot::period);
    private static final Comparator<Entry> ENTRY_ORDER = Comparator.comparingLong(Entry::classId).thenComparing(Entry::slot, SLOT_ORDER);
    private static final List<String> SOFT_KEYS = List.of("SPLIT_TWO", "DOUBLE_PERIOD", "TEACHER_GAP", "BALANCE_DAYS", "TEACHER_MAX_PER_DAY");

    public enum Session { MORNING, AFTERNOON }

    public enum ClassSession {
        MORNING, AFTERNOON, BOTH;

        public static ClassSession from(Session session) {
            return session == Session.AFTERNOON ? AFTERNOON : MORNING;
        }

        public static ClassSession parse(String raw) {
            if (raw == null || raw.isBlank()) {
                return MORNING;
            }
            return ClassSession.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        }
    }

    public enum Kind { LESSON, SALUTE, HOMEROOM }

    public enum Severity { HARD, SOFT }

    public record Slot(int day, Session session, int period) {
        public Slot {
            if (day < 1 || day > 6 || period < 1 || period > 5 || session == null) {
                throw new IllegalArgumentException("Ô tiết không hợp lệ");
            }
        }
    }

    public record Classroom(long id, ClassSession classSession, Long roomId, Long homeroomTeacherId, int size) {
        public Classroom(long id, Session session, Long roomId, Long homeroomTeacherId, int size) {
            this(id, ClassSession.from(session), roomId, homeroomTeacherId, size);
        }

        public Session session() {
            return classSession == ClassSession.AFTERNOON ? Session.AFTERNOON : Session.MORNING;
        }

        public boolean isBoth() {
            return classSession == ClassSession.BOTH;
        }
    }

    public record Room(long id, String type, int capacity) {
    }

    public record Requirement(long classId, String subjectId, long teacherId, int periodsPerWeek,
                              boolean preferDouble, String roomType) {
        Key key() {
            return new Key(classId, subjectId);
        }
    }

    private record Key(long classId, String subjectId) {
    }

    public record Entry(long classId, String subjectId, Long teacherId, Long roomId, Slot slot, Kind kind, boolean locked) {
        Key key() {
            return new Key(classId, subjectId);
        }
    }

    public record Unavailable(long teacherId, Slot slot) {
    }

    public record Violation(String constraintKey, Severity severity, String message, Map<String, Object> details) {
    }

    public record Problem(List<Classroom> classrooms, List<Room> rooms, List<Requirement> requirements,
                          Set<Unavailable> unavailable, List<Entry> locked, Map<String, Integer> weights,
                          Map<String, Map<String, Object>> constraintParams) {
        public Problem(List<Classroom> classrooms, List<Room> rooms, List<Requirement> requirements,
                       Set<Unavailable> unavailable, List<Entry> locked, Map<String, Integer> weights) {
            this(classrooms, rooms, requirements, unavailable, locked, weights, Map.of());
        }
    }

    public record Solution(List<Entry> entries, List<Violation> violations) {
    }

    public static boolean isSlotAllowed(Classroom classroom, Slot slot) {
        if (classroom == null || slot == null) {
            return false;
        }
        return switch (classroom.classSession()) {
            case MORNING -> slot.session() == Session.MORNING;
            case AFTERNOON -> slot.session() == Session.AFTERNOON;
            case BOTH -> (slot.session() == Session.MORNING && slot.day() >= 1 && slot.day() <= 5)
                    || (slot.session() == Session.AFTERNOON && slot.day() >= 1 && slot.day() <= 4 && slot.period() <= 4);
        };
    }

    public static List<Slot> allowedSlots(Classroom classroom) {
        var slots = new ArrayList<Slot>(41);
        if (classroom.isBoth()) {
            for (int day = 1; day <= 5; day++) {
                for (int period = 1; period <= 5; period++) {
                    slots.add(new Slot(day, Session.MORNING, period));
                }
            }
            for (int day = 1; day <= 4; day++) {
                for (int period = 1; period <= 4; period++) {
                    slots.add(new Slot(day, Session.AFTERNOON, period));
                }
            }
        } else {
            Session session = classroom.session();
            for (int day = 1; day <= 6; day++) {
                for (int period = 1; period <= 5; period++) {
                    slots.add(new Slot(day, session, period));
                }
            }
        }
        return slots;
    }

    public static Slot fixedSlot(Classroom classroom, Kind kind) {
        if (classroom.isBoth()) {
            return kind == Kind.SALUTE
                    ? new Slot(1, Session.MORNING, 1)
                    : new Slot(5, Session.MORNING, 5);
        }
        return kind == Kind.SALUTE
                ? new Slot(1, classroom.session(), 1)
                : new Slot(6, classroom.session(), 5);
    }

    public Solution solve(Problem input, int seed) {
        var school = new School(input);
        var occupancy = new Occupancy(school);
        var violations = new ArrayList<Violation>();
        attachLocked(input.locked(), occupancy, violations);
        addFixedLessons(school, occupancy);
        var counts = occupancy.entries.stream().collect(Collectors.groupingBy(Entry::key, Collectors.counting()));
        var load = input.requirements().stream().collect(Collectors.groupingBy(Requirement::teacherId,
                Collectors.summingInt(Requirement::periodsPerWeek)));
        var assignments = school.requirements.values().stream()
                .sorted(Comparator.<Requirement>comparingInt(req -> school.allowedRooms(req).size())
                        .thenComparing(req -> -load.get(req.teacherId()))
                        .thenComparing(req -> -req.periodsPerWeek())
                        .thenComparingLong(Requirement::classId).thenComparing(Requirement::subjectId))
                .flatMap(req -> IntStream.range(0, Math.max(0,
                        Math.min(availableSlots(occupancy, req), req.periodsPerWeek() - counts.getOrDefault(req.key(), 0L).intValue()))).mapToObj(ignored -> req))
                .toList();
        Random random = new Random(seed);
        var search = new Search(occupancy, assignments, random);
        search.place(0);
        var optimized = new Occupancy(school);
        search.best.forEach(optimized::add);
        var finish = new Search(optimized, List.of(), random);
        for (Requirement requirement : school.requirements.values()) {
            long placed = optimized.entries.stream().filter(entry -> entry.key().equals(requirement.key())).count();
            finish.roomOptions.put(requirement, school.allowedRooms(requirement));
            while (placed < requirement.periodsPerWeek()) {
                List<Candidate> options = finish.options(requirement);
                if (options.isEmpty()) {
                    break;
                }
                optimized.add(options.getFirst().entry());
                placed++;
            }
        }
        improve(optimized, random);
        var entries = optimized.entries.stream().sorted(ENTRY_ORDER).toList();
        violations.addAll(violations(input, entries));
        return new Solution(entries, List.copyOf(violations));
    }

    public List<Violation> violations(Problem input, List<Entry> entries) {
        var school = new School(input);
        var state = new Occupancy(school);
        var found = new ArrayList<Violation>();
        for (Entry entry : entries.stream().sorted(ENTRY_ORDER).toList()) {
            String error = state.conflict(entry);
            if (error != null) {
                found.add(hard(error, "Tiết xung đột", Map.of("classId", entry.classId(), "slot", entry.slot())));
            }
            state.add(entry);
        }
        for (Classroom classroom : input.classrooms()) {
            if (classroomHasNoRequirements(school, classroom.id()) && entries.stream().noneMatch(e -> e.classId() == classroom.id())) {
                continue;
            }
            for (Kind kind : List.of(Kind.SALUTE, Kind.HOMEROOM)) {
                Slot expected = fixedSlot(classroom, kind);
                boolean exists = entries.stream().anyMatch(entry -> entry.classId() == classroom.id()
                        && kind == entry.kind() && expected.equals(entry.slot()));
                if (!exists) {
                    found.add(hard(kind.name(), "Thiếu tiết cố định", Map.of("classId", classroom.id(), "slot", expected)));
                }
            }
        }
        Map<Key, Long> counts = entries.stream().collect(Collectors.groupingBy(Entry::key, Collectors.counting()));
        for (Requirement requirement : school.requirements.values()) {
            long actual = counts.getOrDefault(requirement.key(), 0L);
            if (actual != requirement.periodsPerWeek()) {
                found.add(hard("WEEKLY_PERIODS", "Số tiết không khớp yêu cầu",
                        Map.of("classId", requirement.classId(), "subjectId", requirement.subjectId(),
                                "expected", requirement.periodsPerWeek(), "actual", actual)));
            }
        }
        found.addAll(softViolations(school, entries));
        return List.copyOf(found);
    }

    private static boolean classroomHasNoRequirements(School school, long classId) {
        return school.requirements.keySet().stream().noneMatch(k -> k.classId() == classId);
    }

    private static int availableSlots(Occupancy state, Requirement requirement) {
        List<Long> rooms = state.school.allowedRooms(requirement);
        Classroom classroom = state.school.classrooms.get(requirement.classId());
        int count = 0;
        for (Slot slot : allowedSlots(classroom)) {
            if (rooms.stream().anyMatch(room -> state.conflict(new Entry(requirement.classId(), requirement.subjectId(),
                    requirement.teacherId(), room, slot, Kind.LESSON, false)) == null)) {
                count++;
            }
        }
        return count;
    }

    private static void attachLocked(List<Entry> locks, Occupancy state, List<Violation> violations) {
        for (Entry entry : locks.stream().sorted(ENTRY_ORDER).toList()) {
            String error = state.conflict(entry);
            if (error == null) {
                state.add(entry);
            } else {
                violations.add(hard("LOCKED_" + error, "Tiết khóa đang xung đột với đầu vào",
                        Map.of("classId", entry.classId(), "slot", entry.slot())));
            }
        }
    }

    private static void addFixedLessons(School school, Occupancy state) {
        for (Classroom classroom : school.classrooms.values()) {
            if (classroomHasNoRequirements(school, classroom.id())) {
                continue;
            }
            for (Kind kind : List.of(Kind.SALUTE, Kind.HOMEROOM)) {
                Slot slot = fixedSlot(classroom, kind);
                if (state.classes.containsKey(new Use(classroom.id(), slot))) {
                    continue;
                }
                var requirement = school.requirements.get(new Key(classroom.id(), ACTIVITIES));
                Long teacher = classroom.homeroomTeacherId();
                if (teacher == null && requirement != null) {
                    teacher = requirement.teacherId();
                }
                Entry fixed = new Entry(classroom.id(), ACTIVITIES, teacher, classroom.roomId(), slot, kind, true);
                if (state.conflict(fixed) == null) {
                    state.add(fixed);
                }
            }
        }
    }

    private static Violation hard(String key, String message, Map<String, Object> details) {
        return new Violation(key, Severity.HARD, message, details);
    }

    private static Violation soft(String key, String message, Map<String, Object> details) {
        return new Violation(key, Severity.SOFT, message, details);
    }

    private static List<Violation> softViolations(School school, List<Entry> entries) {
        var result = new ArrayList<Violation>();
        var lessons = entries.stream().filter(entry -> entry.kind() == Kind.LESSON)
                .collect(Collectors.groupingBy(Entry::key, LinkedHashMap::new, Collectors.toList()));
        lessons.forEach((key, values) -> {
            Requirement requirement = school.requirements.get(key);
            if (requirement == null) {
                return;
            }
            if (requirement.periodsPerWeek() == 2 && values.size() == 2
                    && values.get(0).slot().day() == values.get(1).slot().day()) {
                result.add(soft("SPLIT_TWO", "Môn hai tiết được xếp cùng ngày", Map.of("classId", key.classId(), "subjectId", key.subjectId())));
            }
            if (requirement.preferDouble() && values.size() >= 2
                    && values.stream().noneMatch(a -> values.stream().anyMatch(b -> consecutive(a.slot(), b.slot())))) {
                result.add(soft("DOUBLE_PERIOD", "Môn ưu tiên tiết đôi chưa có tiết liền", Map.of("classId", key.classId(), "subjectId", key.subjectId())));
            }
        });
        record TeacherDay(long teacherId, int day, Session session) {
        }
        entries.stream().filter(entry -> entry.teacherId() != null)
                .collect(Collectors.groupingBy(entry -> new TeacherDay(entry.teacherId(), entry.slot().day(), entry.slot().session()),
                        LinkedHashMap::new, Collectors.toList())).forEach((key, values) -> {
                    int first = values.stream().mapToInt(entry -> entry.slot().period()).min().orElseThrow();
                    int last = values.stream().mapToInt(entry -> entry.slot().period()).max().orElseThrow();
                    int gaps = last - first + 1 - values.size();
                    if (gaps > 0) {
                        result.add(soft("TEACHER_GAP", "Giáo viên có tiết trống trong buổi",
                                Map.of("teacherId", key.teacherId(), "dayOfWeek", key.day(), "session", key.session(), "gaps", gaps)));
                    }
                    int maxSession = school.maxTeacherPeriodsPerSession();
                    if (values.size() > maxSession) {
                        result.add(soft("TEACHER_MAX_PER_DAY", "Giáo viên dạy quá " + maxSession + " tiết trong buổi",
                                Map.of("teacherId", key.teacherId(), "dayOfWeek", key.day(), "session", key.session(),
                                        "periods", values.size(), "maxPerSession", maxSession)));
                    }
                });
        record TeacherWholeDay(long teacherId, int day) {
        }
        int maxPerDay = school.maxTeacherPeriodsPerDay();
        entries.stream().filter(entry -> entry.teacherId() != null)
                .collect(Collectors.groupingBy(entry -> new TeacherWholeDay(entry.teacherId(), entry.slot().day()),
                        LinkedHashMap::new, Collectors.toList())).forEach((key, values) -> {
                    if (values.size() > maxPerDay) {
                        result.add(soft("TEACHER_MAX_PER_DAY", "Giáo viên dạy quá " + maxPerDay + " tiết trong ngày",
                                Map.of("teacherId", key.teacherId(), "dayOfWeek", key.day(),
                                        "periods", values.size(), "maxPerDay", maxPerDay)));
                    }
                });
        entries.stream().collect(Collectors.groupingBy(Entry::classId, LinkedHashMap::new, Collectors.toList()))
                .forEach((classId, values) -> {
                    Classroom classroom = school.classrooms.get(classId);
                    if (classroom != null && classroom.isBoth()) {
                        int[] fullDays = new int[4]; // Mon-Thu
                        values.forEach(entry -> {
                            int d = entry.slot().day();
                            if (d >= 1 && d <= 4) {
                                fullDays[d - 1]++;
                            }
                        });
                        int min = IntStream.of(fullDays).min().orElseThrow();
                        int max = IntStream.of(fullDays).max().orElseThrow();
                        if (max - min > 2) {
                            result.add(soft("BALANCE_DAYS", "Số tiết chênh lệch giữa các ngày Thứ 2–Thứ 5",
                                    Map.of("classId", classId, "min", min, "max", max)));
                        }
                    } else {
                        int[] days = new int[6];
                        values.forEach(entry -> days[entry.slot().day() - 1]++);
                        int min = IntStream.of(days).min().orElseThrow();
                        int max = IntStream.of(days).max().orElseThrow();
                        if (max - min > 2) {
                            result.add(soft("BALANCE_DAYS", "Số tiết chênh lệch giữa các ngày", Map.of("classId", classId, "min", min, "max", max)));
                        }
                    }
                });
        return result.stream().filter(violation -> school.weight(violation.constraintKey()) > 0).toList();
    }

    private static int classLayoutPenalty(School school, List<Entry> entries) {
        int penalty = 0;
        record ClassSessionDay(long classId, int day, Session session) {
        }
        Map<ClassSessionDay, List<Integer>> byClassSession = new LinkedHashMap<>();
        for (Entry e : entries) {
            Classroom classroom = school.classrooms.get(e.classId());
            if (classroom == null || !classroom.isBoth()) {
                continue;
            }
            byClassSession.computeIfAbsent(new ClassSessionDay(e.classId(), e.slot().day(), e.slot().session()),
                    ignored -> new ArrayList<>()).add(e.slot().period());
        }
        // Compactness inside each session (no holes starting from period 1)
        for (var entry : byClassSession.entrySet()) {
            List<Integer> periods = entry.getValue();
            int maxPeriod = periods.stream().mapToInt(Integer::intValue).max().orElse(0);
            int holes = maxPeriod - periods.size();
            if (holes > 0) {
                penalty += holes * 15;
            }
            if (entry.getKey().session() == Session.AFTERNOON && periods.size() > 3) {
                penalty += (periods.size() - 3) * 6;
            }
        }
        // Encourage every Mon-Thu afternoon to have at least 1-2 lessons so all 4 days are true full-days
        for (Classroom classroom : school.classrooms.values()) {
            if (!classroom.isBoth() || classroomHasNoRequirements(school, classroom.id())) {
                continue;
            }
            for (int day = 1; day <= 4; day++) {
                int afternoonCount = byClassSession.getOrDefault(new ClassSessionDay(classroom.id(), day, Session.AFTERNOON), List.of()).size();
                if (afternoonCount == 0) {
                    penalty += 12;
                }
            }
        }
        return penalty;
    }

    private static boolean consecutive(Slot first, Slot second) {
        return first.day() == second.day() && first.session() == second.session()
                && Math.abs(first.period() - second.period()) == 1;
    }

    private static void improve(Occupancy state, Random random) {
        var movable = state.entries.stream().filter(entry -> !entry.locked()).collect(Collectors.toCollection(ArrayList::new));
        if (movable.isEmpty()) {
            return;
        }
        Map<Long, List<Slot>> classSlots = new LinkedHashMap<>();
        for (Classroom c : state.school.classrooms.values()) {
            classSlots.put(c.id(), allowedSlots(c));
        }
        int best = cost(state);
        for (int iteration = 0; iteration < LOCAL_MOVES && best > 0; iteration++) {
            int index = random.nextInt(movable.size());
            Entry previous = movable.get(index);
            List<Slot> slots = classSlots.get(previous.classId());
            if (slots == null || slots.isEmpty()) {
                continue;
            }
            state.remove(previous);
            var slot = slots.get(random.nextInt(slots.size()));
            var next = new Entry(previous.classId(), previous.subjectId(), previous.teacherId(), previous.roomId(), slot, Kind.LESSON, false);
            if (state.conflict(next) == null) {
                state.add(next);
                int cost = cost(state);
                if (cost < best) {
                    best = cost;
                    movable.set(index, next);
                    continue;
                }
                state.remove(next);
            }
            state.add(previous);
        }
    }

    private static int cost(Occupancy occupancy) {
        int soft = softViolations(occupancy.school, occupancy.entries).stream()
                .mapToInt(violation -> occupancy.school.weight(violation.constraintKey())).sum();
        return soft + classLayoutPenalty(occupancy.school, occupancy.entries);
    }

    private record Use(long resource, Slot slot) {
    }

    private static class Occupancy {
        final School school;
        final List<Entry> entries = new ArrayList<>();
        final Map<Use, Entry> classes = new LinkedHashMap<>();
        final Map<Use, Entry> teachers = new LinkedHashMap<>();
        final Map<Use, Entry> rooms = new LinkedHashMap<>();

        Occupancy(School school) {
            this.school = school;
        }

        String conflict(Entry entry) {
            var classroom = school.classrooms.get(entry.classId());
            if (classroom == null || !isSlotAllowed(classroom, entry.slot())) {
                return "CLASS_SESSION";
            }
            Kind fixedKind = reserved(classroom, entry.slot());
            if (entry.kind() != fixedKind) {
                return "FIXED_PERIOD";
            }
            if (classes.containsKey(new Use(entry.classId(), entry.slot()))) {
                return "CLASS_OVERLAP";
            }
            if (entry.teacherId() != null && (teachers.containsKey(new Use(entry.teacherId(), entry.slot()))
                    || school.input.unavailable().contains(new Unavailable(entry.teacherId(), entry.slot())))) {
                return "TEACHER_OVERLAP_OR_BUSY";
            }
            Requirement requirement = school.requirements.get(entry.key());
            if (entry.kind() == Kind.LESSON && (requirement == null || !Objects.equals(requirement.teacherId(), entry.teacherId()))) {
                return "REQUIREMENT";
            }
            if (entry.roomId() != null) {
                Room room = school.rooms.get(entry.roomId());
                if (room == null || room.capacity() < classroom.size()
                        || entry.kind() == Kind.LESSON && requirement.roomType() != null && !requirement.roomType().equals(room.type())) {
                    return "ROOM_TYPE_OR_CAPACITY";
                }
                if (rooms.containsKey(new Use(entry.roomId(), entry.slot()))) {
                    return "ROOM_OVERLAP";
                }
            } else if (entry.kind() == Kind.LESSON && requirement.roomType() != null) {
                return "ROOM_REQUIRED";
            }
            return null;
        }

        void add(Entry entry) {
            entries.add(entry);
            index(classes, entry.classId(), entry, true);
            index(teachers, entry.teacherId(), entry, true);
            index(rooms, entry.roomId(), entry, true);
        }

        void remove(Entry entry) {
            entries.remove(entry);
            index(classes, entry.classId(), entry, false);
            index(teachers, entry.teacherId(), entry, false);
            index(rooms, entry.roomId(), entry, false);
        }

        private void index(Map<Use, Entry> map, Long id, Entry entry, boolean add) {
            if (id != null) {
                Use key = new Use(id, entry.slot());
                if (add) {
                    map.put(key, entry);
                } else {
                    map.remove(key);
                }
            }
        }

        private static Kind reserved(Classroom classroom, Slot slot) {
            if (slot.equals(fixedSlot(classroom, Kind.SALUTE))) {
                return Kind.SALUTE;
            }
            return slot.equals(fixedSlot(classroom, Kind.HOMEROOM)) ? Kind.HOMEROOM : Kind.LESSON;
        }
    }

    private static class School {
        final Problem input;
        final Map<Long, Classroom> classrooms = new LinkedHashMap<>();
        final Map<Long, Room> rooms = new LinkedHashMap<>();
        final Map<Key, Requirement> requirements = new LinkedHashMap<>();

        School(Problem input) {
            this.input = input;
            input.classrooms().stream().sorted(Comparator.comparingLong(Classroom::id)).forEach(row -> classrooms.put(row.id(), row));
            input.rooms().stream().sorted(Comparator.comparingLong(Room::id)).forEach(row -> rooms.put(row.id(), row));
            input.requirements().stream().sorted(Comparator.comparingLong(Requirement::classId).thenComparing(Requirement::subjectId))
                    .forEach(row -> requirements.put(row.key(), row));
        }

        List<Long> allowedRooms(Requirement requirement) {
            Classroom classroom = classrooms.get(requirement.classId());
            if (requirement.roomType() == null) {
                return java.util.Collections.singletonList(classroom.roomId());
            }
            return rooms.values().stream().filter(room -> requirement.roomType().equals(room.type()) && room.capacity() >= classroom.size())
                    .map(Room::id).sorted(Comparator.comparing(id -> !id.equals(classroom.roomId()))).toList();
        }

        int weight(String key) {
            return input.weights().getOrDefault(key, SOFT_KEYS.contains(key) ? 1 : 0);
        }

        int maxTeacherPeriodsPerDay() {
            Map<String, Object> p = input.constraintParams() == null ? null : input.constraintParams().get("TEACHER_MAX_PER_DAY");
            if (p != null && p.get("maxPerDay") instanceof Number n && n.intValue() > 0) {
                return n.intValue();
            }
            return 7;
        }

        int maxTeacherPeriodsPerSession() {
            Map<String, Object> p = input.constraintParams() == null ? null : input.constraintParams().get("TEACHER_MAX_PER_DAY");
            if (p != null && p.get("maxPerSession") instanceof Number n && n.intValue() > 0) {
                return n.intValue();
            }
            return 5;
        }
    }

    private static class Search {
        final Occupancy state;
        final List<Requirement> units;
        final Random random;
        final Map<Requirement, List<Long>> roomOptions = new LinkedHashMap<>();
        List<Entry> best;
        int visited;

        Search(Occupancy state, List<Requirement> units, Random random) {
            this.state = state;
            this.units = units;
            this.random = random;
            this.best = List.copyOf(state.entries);
            units.forEach(requirement -> roomOptions.computeIfAbsent(requirement, state.school::allowedRooms));
        }

        boolean place(int index) {
            if (state.entries.size() > best.size()) {
                best = List.copyOf(state.entries);
            }
            if (index == units.size()) {
                return true;
            }
            if (++visited > SEARCH_LIMIT) {
                return false;
            }
            Requirement unit = units.get(index);
            List<Candidate> options = options(unit);
            for (Candidate candidate : options) {
                state.add(candidate.entry());
                if (place(index + 1)) {
                    return true;
                }
                state.remove(candidate.entry());
                if (visited > SEARCH_LIMIT) {
                    return false;
                }
            }
            return false;
        }

        List<Candidate> options(Requirement unit) {
            Classroom classroom = state.school.classrooms.get(unit.classId());
            var options = new ArrayList<Candidate>();
            for (Slot slot : allowedSlots(classroom)) {
                for (Long roomId : roomOptions.get(unit)) {
                    var entry = new Entry(unit.classId(), unit.subjectId(), unit.teacherId(), roomId, slot, Kind.LESSON, false);
                    if (state.conflict(entry) == null) {
                        options.add(new Candidate(entry, penalty(unit, slot, classroom), random.nextInt()));
                        break;
                    }
                }
            }
            options.sort(Comparator.comparingInt(Candidate::penalty).thenComparingInt(Candidate::tie));
            return options;
        }

        private int penalty(Requirement unit, Slot slot, Classroom classroom) {
            int value = 0;
            int teacherSameDay = 0;
            int classSameSession = 0;
            int classAfternoonTotal = 0;
            boolean hasPrevPeriodInSession = slot.period() == 1;
            for (Entry entry : state.entries) {
                if (unit.classId() == entry.classId()) {
                    if (entry.slot().session() == Session.AFTERNOON) {
                        classAfternoonTotal++;
                    }
                    if (entry.slot().day() == slot.day()) {
                        value += state.school.weight("BALANCE_DAYS");
                        if (entry.slot().session() == slot.session()) {
                            classSameSession++;
                            if (entry.slot().period() == slot.period() - 1) {
                                hasPrevPeriodInSession = true;
                            }
                        }
                        if (entry.subjectId().equals(unit.subjectId())) {
                            if (unit.periodsPerWeek() == 2) {
                                value += 5 * state.school.weight("SPLIT_TWO");
                            }
                            if (unit.preferDouble() && consecutive(entry.slot(), slot)) {
                                value -= 9 * state.school.weight("DOUBLE_PERIOD");
                            }
                        }
                    }
                }
                if (Objects.equals(entry.teacherId(), unit.teacherId())) {
                    if (entry.slot().day() == slot.day()) {
                        teacherSameDay++;
                    }
                    if (consecutive(entry.slot(), slot)) {
                        value -= 2 * state.school.weight("TEACHER_GAP");
                    }
                }
            }
            if (classroom.isBoth()) {
                // Keep each session compact from period 1 upwards (avoid mid-session gaps for students)
                if (!hasPrevPeriodInSession) {
                    value += 20 + slot.period() * 4;
                }
                if (slot.session() == Session.AFTERNOON) {
                    // Spread ~8 afternoon periods nicely across Mon-Thu (2 per afternoon, periods 1-2 first)
                    if (classSameSession == 0) {
                        value -= 6;
                    } else if (classSameSession == 1) {
                        value -= 3;
                    } else if (classSameSession >= 2) {
                        value += 10 * (classSameSession - 1);
                    }
                    if (classAfternoonTotal >= 8) {
                        value += 6;
                    }
                    if (slot.period() >= 4) {
                        value += 14;
                    }
                } else {
                    // Morning: encourage filling periods 1-4 on Fri so SHL at period 5 has no gap
                    if (slot.day() == 5 && slot.period() <= 4) {
                        value -= 3;
                    }
                    if (slot.period() == 5 && classSameSession < 4) {
                        value += 12;
                    }
                }
            }
            int maxPerDay = state.school.maxTeacherPeriodsPerDay();
            if (teacherSameDay >= maxPerDay) {
                value += 8 * state.school.weight("TEACHER_MAX_PER_DAY") * (teacherSameDay - maxPerDay + 1);
            }
            return value;
        }
    }

    private record Candidate(Entry entry, int penalty, int tie) {
    }
}
