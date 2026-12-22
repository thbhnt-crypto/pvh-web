package vn.edu.thptphanvanhon.backend.modules.timetable;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeout;
import static vn.edu.thptphanvanhon.backend.modules.timetable.TimetableSolver.*;

class TimetableSolverTest {
    private final TimetableSolver solver = new TimetableSolver();

    @Test
    void fitsTwelveClassesWithAllWeeklyPeriodsWithinThirtySlotsAndRepeatsBySeed() {
        Problem problem = school(List.of());
        long started = System.nanoTime();
        Solution result = assertTimeout(Duration.ofSeconds(60), () -> solver.solve(problem, 2711));
        System.out.printf(java.util.Locale.ROOT, "Timetable 12 classes: %.3f seconds%n",
                (System.nanoTime() - started) / 1_000_000_000d);
        assertThat(result.entries()).hasSize(12 * 29);
        assertThat(result.violations()).noneMatch(issue -> issue.severity() == Severity.HARD);
        assertThat(result.entries().stream().filter(entry -> entry.kind() == Kind.SALUTE)).hasSize(12);
        assertThat(result.entries().stream().filter(entry -> entry.kind() == Kind.HOMEROOM)).hasSize(12);
        assertThat(solver.solve(problem, 2711)).isEqualTo(result);
    }

    @Test
    void keepsLockedLessonWhenRegenerating() {
        Solution result = solver.solve(school(List.of()), 1);
        Entry lesson = result.entries().stream().filter(entry -> entry.kind() == Kind.LESSON).findFirst().orElseThrow();
        Entry locked = new Entry(lesson.classId(), lesson.subjectId(), lesson.teacherId(), lesson.roomId(), lesson.slot(),
                lesson.kind(), true);
        var revised = solver.solve(school(List.of(locked)), 2);
        assertThat(revised.entries()).contains(locked).hasSize(348);
        assertThat(revised.violations()).noneMatch(issue -> issue.severity() == Severity.HARD);
    }

    @Test
    void refusesUnavailableTeacherSlotAndReportsUnplacedLessons() {
        var room = new Room(1, "CLASSROOM", 42);
        var classroom = new Classroom(1, Session.MORNING, 1L, 4L, 42);
        var full = new Requirement(1, "TOAN", 7, 30, true, "CLASSROOM");
        Slot busy = new Slot(3, Session.MORNING, 2);
        var unavailable = new Entry(1, "TOAN", 7L, 1L, busy, Kind.LESSON, true);
        var problem = new Problem(List.of(classroom), List.of(room), List.of(full),
                Set.of(new Unavailable(7, busy)), List.of(unavailable), Map.of());
        Solution solution = solver.solve(problem, 52);
        assertThat(solution.entries()).noneMatch(entry -> entry.slot().equals(busy));
        assertThat(solution.violations()).extracting(Violation::constraintKey)
                .contains("LOCKED_TEACHER_OVERLAP_OR_BUSY", "WEEKLY_PERIODS");
    }

    @Test
    void schedulesTwelveFullDayClassesMonToThuAndFriMorningWithoutHardConflicts() {
        var classes = new ArrayList<Classroom>();
        var rooms = new ArrayList<Room>();
        var requirements = new ArrayList<Requirement>();
        String[] subjects = {"TOAN", "VAN", "ANH", "SU", "THE_DUC", "QPAN", "HDTN_HN",
                "GD_DIA_PHUONG", "LY", "HOA", "SINH", "TIN_HOC", "CHUYEN_DE"};
        int[] periods = {3, 3, 3, 2, 2, 1, 3, 1, 2, 2, 2, 2, 3};
        for (int classroom = 1; classroom <= 12; classroom++) {
            classes.add(new Classroom(classroom, ClassSession.BOTH, (long) classroom, classroom + 100L, 42));
            rooms.add(new Room(classroom, "CLASSROOM", 45));
            for (int subject = 0; subject < subjects.length; subject++) {
                requirements.add(new Requirement(classroom, subjects[subject], 200 + subject * 5 + classroom % 4,
                        periods[subject], subject < 2, null));
            }
        }
        var problem = new Problem(classes, rooms, requirements, Set.of(), List.of(), Map.of());
        Solution result = assertTimeout(Duration.ofSeconds(60), () -> solver.solve(problem, 202612));
        assertThat(result.entries()).hasSize(12 * 29);
        assertThat(result.violations()).noneMatch(issue -> issue.severity() == Severity.HARD);
        // No Saturday lessons and no Friday afternoon lessons
        assertThat(result.entries()).noneMatch(e -> e.slot().day() == 6);
        assertThat(result.entries()).noneMatch(e -> e.slot().day() == 5 && e.slot().session() == Session.AFTERNOON);
        assertThat(result.entries()).noneMatch(e -> e.slot().session() == Session.AFTERNOON && e.slot().period() == 5);
        // Fixed SALUTE on Mon Morning P1 and HOMEROOM on Fri Morning P5
        assertThat(result.entries().stream().filter(e -> e.kind() == Kind.SALUTE))
                .hasSize(12)
                .allMatch(e -> e.slot().equals(new Slot(1, Session.MORNING, 1)));
        assertThat(result.entries().stream().filter(e -> e.kind() == Kind.HOMEROOM))
                .hasSize(12)
                .allMatch(e -> e.slot().equals(new Slot(5, Session.MORNING, 5)));
        // Every class has both morning and afternoon lessons
        for (long c = 1; c <= 12; c++) {
            long cid = c;
            assertThat(result.entries().stream().filter(e -> e.classId() == cid && e.slot().session() == Session.MORNING).count())
                    .isGreaterThanOrEqualTo(18);
            assertThat(result.entries().stream().filter(e -> e.classId() == cid && e.slot().session() == Session.AFTERNOON).count())
                    .isGreaterThanOrEqualTo(4);
        }
    }

    private static Problem school(List<Entry> locks) {
        var classes = new ArrayList<Classroom>();
        var rooms = new ArrayList<Room>();
        var requirements = new ArrayList<Requirement>();
        String[] subjects = {"TOAN", "VAN", "ANH", "SU", "THE_DUC", "QPAN", "HDTN_HN",
                "GD_DIA_PHUONG", "LY", "HOA", "SINH", "TIN_HOC", "CHUYEN_DE"};
        int[] periods = {3, 3, 3, 2, 2, 1, 3, 1, 2, 2, 2, 2, 3};
        for (int classroom = 1; classroom <= 12; classroom++) {
            classes.add(new Classroom(classroom, classroom <= 8 ? Session.MORNING : Session.AFTERNOON,
                    (long) classroom, classroom + 100L, 42));
            rooms.add(new Room(classroom, "CLASSROOM", 45));
            for (int subject = 0; subject < subjects.length; subject++) {
                requirements.add(new Requirement(classroom, subjects[subject], 200 + subject * 5 + classroom % 4,
                        periods[subject], subject < 2, null));
            }
        }
        return new Problem(classes, rooms, requirements, Set.of(), locks, Map.of());
    }
}
