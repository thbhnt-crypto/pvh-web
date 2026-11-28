package vn.edu.thptphanvanhon.backend.modules.examsession;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class ExamSessionDtos {
    private ExamSessionDtos() {}

    // =========================================================================
    // Kỳ thi & Ca thi / Lịch thi
    // =========================================================================

    public record CreateExamSessionInput(
            @Size(max = 64) String code,
            @NotBlank @Size(max = 200) String name,
            @NotBlank @Pattern(regexp = "(?i)GK|CK|MIDTERM|FINAL") String examType,
            @NotNull @Positive Long academicYearId,
            @NotNull @Positive Long termId,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate,
            @Min(1) @Max(60) Integer maxStudentsPerRoom,
            @Size(max = 16) String status,
            @Size(max = 1000) String notes,
            @Min(0) Long version) {}

    public record UpdateExamSessionInput(
            @Size(max = 64) String code,
            @Size(max = 200) String name,
            @Pattern(regexp = "(?i)GK|CK|MIDTERM|FINAL") String examType,
            @Positive Long academicYearId,
            @Positive Long termId,
            LocalDate startDate,
            LocalDate endDate,
            @Min(1) @Max(60) Integer maxStudentsPerRoom,
            @Size(max = 16) String status,
            @Size(max = 1000) String notes,
            @Min(0) Long version) {}

    public record ExamSessionDto(
            Long id,
            String code,
            String name,
            String examType,
            String examTypeLabel,
            Long academicYearId,
            String academicYearName,
            Long termId,
            int termNumber,
            String termName,
            String status,
            String statusLabel,
            LocalDate startDate,
            LocalDate endDate,
            int maxStudentsPerRoom,
            int subjectCount,
            int slotCount,
            int scheduleCount,
            int roomCount,
            int candidateCount,
            int invigilationCount,
            int assignedProctorCount,
            String notes,
            long version,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt) {}

    public record UpsertExamSlotInput(
            @Min(10) @Max(12) Integer gradeLevel,
            @Min(10) @Max(12) Integer grade,
            @NotBlank @Size(max = 32) String subjectId,
            @NotNull LocalDate examDate,
            @NotBlank @Size(max = 16) String shift,
            @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$") String startTime,
            @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$") String endTime,
            @Min(15) @Max(240) Integer durationMinutes,
            @Min(15) @Max(240) Integer durationMin,
            @Min(0) Long version) {}

    public record UpdateExamSchedulesInput(
            @NotNull @Size(max = 120) List<@Valid UpsertExamSlotInput> schedules) {}

    public record ExamSlotDto(
            Long id,
            Long examId,
            Long sessionId,
            int gradeLevel,
            int grade,
            String subjectId,
            String subjectName,
            String evaluationMode,
            String evaluationModeLabel,
            boolean compulsory,
            LocalDate examDate,
            int dayOfWeek,
            String dayLabel,
            String shift,
            String shiftLabel,
            String startTime,
            String endTime,
            int durationMinutes,
            int durationMin,
            int roomCount,
            int candidateCount,
            int proctorAssignedCount,
            int scoredCount,
            int syncedCount,
            long version) {}

    public record ExamSessionStatsDto(
            int totalSchedules,
            int totalRooms,
            int totalRegistrations,
            int totalCandidateSlots,
            int assignedProctorSlots,
            int requiredProctorSlots,
            int scoredCandidateSlots,
            int syncedCandidateSlots) {}

    public record ExamSessionDetailDto(
            ExamSessionDto session,
            List<ExamSlotDto> schedules,
            List<ExamSlotDto> slots,
            ExamSessionStatsDto stats) {}

    // =========================================================================
    // Phòng thi & Sơ đồ chỗ ngồi 4x6
    // =========================================================================

    public record ExamRoomClassCountDto(
            String className,
            int count) {}

    public record ExamProctorDto(
            int proctorSlot,
            String slotLabel,
            Long teacherId,
            String teacherCode,
            String teacherName,
            boolean manual,
            String notes) {}

    public record ExamCandidateSeatDto(
            Long candidateId,
            Long studentId,
            String studentCode,
            String studentName,
            String fullName,
            LocalDate dateOfBirth,
            Long classId,
            String className,
            int gradeLevel,
            String sbd,
            String registrationNo,
            Long roomId,
            String roomCode,
            String roomName,
            int seatNo,
            String seatCode,
            String seatLabel,
            int seatRow,
            int seatCol,
            String attendanceStatus,
            String attendanceStatusLabel) {}

    public record ExamRoomDto(
            Long id,
            Long roomId,
            Long examRoomId,
            Long physicalRoomId,
            Long sessionId,
            Long scheduleId,
            Long slotId,
            int gradeLevel,
            int grade,
            String subjectId,
            String subjectName,
            String evaluationMode,
            String evaluationModeLabel,
            LocalDate examDate,
            String dayLabel,
            String shift,
            String shiftLabel,
            String startTime,
            String endTime,
            int durationMinutes,
            int durationMin,
            String roomCode,
            String roomName,
            int roomOrder,
            String roomLabel,
            int capacity,
            int maxCapacity,
            int seatRows,
            int seatCols,
            int studentCount,
            int candidateCount,
            int scoredCount,
            int syncedCount,
            List<ExamRoomClassCountDto> classBreakdown,
            List<ExamProctorDto> proctors,
            List<ExamCandidateSeatDto> candidates,
            long version) {}

    public record ExamCandidateDto(
            Long candidateId,
            Long studentId,
            String studentCode,
            String studentName,
            String fullName,
            LocalDate dateOfBirth,
            Long classId,
            String className,
            int gradeLevel,
            String sbd,
            String registrationNo,
            int seatNo,
            int seatRow,
            int seatCol,
            String seatCode,
            String seatLabel,
            String attendanceStatus,
            String attendanceStatusLabel,
            String absenceReason,
            BigDecimal scoreValue,
            String commentValue,
            String commentLabel,
            boolean makeupNeeded,
            boolean syncedToGradebook,
            OffsetDateTime syncedAt,
            boolean canEditScore,
            long version) {}

    public record ExamRoomDetailDto(
            Long id,
            Long roomId,
            Long examRoomId,
            Long physicalRoomId,
            Long sessionId,
            Long scheduleId,
            Long slotId,
            int gradeLevel,
            int grade,
            String subjectId,
            String subjectName,
            String evaluationMode,
            String evaluationModeLabel,
            LocalDate examDate,
            String dayLabel,
            String shift,
            String shiftLabel,
            String startTime,
            String endTime,
            int durationMinutes,
            int durationMin,
            String roomCode,
            String roomName,
            int roomOrder,
            String roomLabel,
            int capacity,
            int maxCapacity,
            int seatRows,
            int seatCols,
            int studentCount,
            int candidateCount,
            List<ExamRoomClassCountDto> classBreakdown,
            List<ExamProctorDto> proctors,
            List<ExamCandidateDto> candidates,
            long version) {}

    public record AutoAssignExamRoomsInput(
            @Min(1) @Max(60) Integer maxStudentsPerRoom,
            @Min(10) @Max(12) Integer gradeLevel,
            @Min(10) @Max(12) Integer grade,
            Boolean mixClasses) {}

    public record AutoAssignExamRoomsResultDto(
            Long sessionId,
            String status,
            String statusLabel,
            int totalRooms,
            int totalCandidates,
            int maxStudentsPerRoom,
            int registrationCount,
            int scheduleCount,
            int roomCount,
            int candidateSeatCount,
            List<ExamRoomDto> rooms) {}

    public record SwapExamSeatInput(
            @NotNull @Positive Long roomId,
            @NotNull @Positive Long firstCandidateId,
            @Positive Long secondCandidateId,
            @Min(1) @Max(60) Integer targetSeatNo,
            @Min(1) @Max(15) Integer targetSeatRow,
            @Min(1) @Max(10) Integer targetSeatCol) {}

    public record MoveExamCandidateInput(
            @NotNull @Positive Long candidateId,
            @Positive Long fromRoomId,
            @NotNull @Positive Long targetRoomId,
            @Min(1) @Max(60) Integer targetSeatNo) {}

    public record MoveExamCandidateResultDto(
            List<ExamRoomDto> rooms) {}

    public record SeatingMoveItemInput(
            @NotNull @Positive Long candidateId,
            @NotNull @Positive Long targetExamRoomId,
            @NotNull @Min(1) @Max(60) Integer seatNo) {}

    public record UpdateRoomSeatingInput(
            @NotEmpty @Size(max = 60) List<@Valid SeatingMoveItemInput> moves) {}

    // =========================================================================
    // Phân công coi thi
    // =========================================================================

    public record ExamInvigilationDto(
            Long id,
            Long slotId,
            Long examRoomId,
            String roomCode,
            String roomName,
            String roomLabel,
            LocalDate examDate,
            String dayLabel,
            String shift,
            String shiftLabel,
            String startTime,
            String endTime,
            String subjectId,
            String subjectName,
            int gradeLevel,
            int grade,
            Long proctor1Id,
            String proctor1Name,
            Long proctor2Id,
            String proctor2Name,
            String conflictWarning,
            long version) {}

    public record TeacherInvigilationBalanceDto(
            Long teacherId,
            String teacherCode,
            String teacherName,
            String departmentName,
            String subjectId,
            String subjectName,
            String mainSubjectName,
            int dutyCount,
            int assignedShifts,
            int manualShifts) {}

    public record ExamInvigilationOverviewDto(
            Long sessionId,
            int roomCount,
            int assignedSlotCount,
            int minLoad,
            int maxLoad,
            List<ExamInvigilationDto> assignments,
            List<TeacherInvigilationBalanceDto> teacherBalances,
            List<TeacherInvigilationBalanceDto> teacherLoadSummary) {}

    public record UpdateInvigilationProctorsInput(
            @Positive Long proctor1Id,
            @Positive Long proctor2Id,
            @Size(max = 500) String notes) {}

    // =========================================================================
    // Nhập điểm thi, Excel Import/Export & Đồng bộ Sổ điểm TT22
    // =========================================================================

    public record ExamScoreEntryRowDto(
            Long candidateId,
            Long studentId,
            String sbd,
            String studentCode,
            String studentName,
            String fullName,
            Long classId,
            String className,
            String roomName,
            BigDecimal score,
            String commentValue,
            String commentLabel,
            String absenceType,
            String absenceTypeLabel,
            String absenceReason,
            boolean syncedToGradebook,
            boolean makeupEligible,
            Long version) {}

    public record ExamScoreSheetDto(
            Long examId,
            String examType,
            String examTypeLabel,
            Long termId,
            Long slotId,
            Long examRoomId,
            String roomName,
            Long classId,
            String className,
            String subjectId,
            String subjectName,
            String evaluationMode,
            String evaluationModeLabel,
            boolean locked,
            List<ExamScoreEntryRowDto> rows) {}

    public record ExamScoreSyncItemInput(
            @Positive Long candidateId,
            @NotNull @Positive Long studentId,
            @Positive Long classId,
            @Min(1) @Max(2) Integer attempt,
            @DecimalMin("0.0") @DecimalMax("10.0") BigDecimal score,
            @Pattern(regexp = "(?i)DAT|CHUA_DAT") String commentValue,
            @Pattern(regexp = "(?i)NONE|PRESENT|EXCUSED|UNEXCUSED") String absenceType,
            @Size(max = 500) String absenceReason) {}

    public record SyncExamScoresInput(
            @Positive Long slotId,
            @Positive Long examRoomId,
            @Positive Long classId,
            @Size(max = 32) String subjectId,
            Boolean overwrite,
            Boolean makeupAttempt,
            @NotEmpty @Size(max = 300) List<@Valid ExamScoreSyncItemInput> items) {}

    public record ScoreSyncConflictDto(
            Long studentId,
            String studentCode,
            String studentName,
            String sbd,
            Long classId,
            String className,
            String subjectId,
            BigDecimal existingScore,
            String existingCommentValue,
            String existingAbsenceType,
            String existingAbsenceTypeLabel,
            String existingValue,
            BigDecimal newScore,
            String newCommentValue,
            String newAbsenceType,
            String newAbsenceTypeLabel,
            String newValue) {}

    public record SyncExamScoresResultDto(
            int syncedCount,
            int skippedConflictCount,
            int conflictCount,
            boolean requiresOverwriteConfirmation,
            boolean requiresConfirmation,
            List<ScoreSyncConflictDto> conflicts,
            List<ScoreSyncConflictDto> differences,
            int makeupMarkedCount,
            int makeupFlaggedCount,
            int affectedGradebooksCount,
            String gradebookColumn,
            List<ExamScoreEntryRowDto> rows) {}

    public record RoomScoreEntryInput(
            @NotNull @Positive Long candidateId,
            @NotBlank @Pattern(regexp = "PRESENT|EXCUSED|UNEXCUSED") String attendanceStatus,
            @DecimalMin("0.0") @DecimalMax("10.0") @Digits(integer = 2, fraction = 1) BigDecimal scoreValue,
            @Pattern(regexp = "DAT|CHUA_DAT") String commentValue,
            @Size(max = 500) String absenceReason) {}

    public record SaveRoomScoresInput(
            @NotEmpty @Size(max = 60) List<@Valid RoomScoreEntryInput> entries) {}

    public record ExamScoreImportPreviewRowDto(
            int rowNumber,
            Long candidateId,
            Long studentId,
            String sbd,
            String studentCode,
            String studentName,
            String className,
            BigDecimal score,
            String commentValue,
            String absenceType,
            String absenceTypeLabel,
            String absenceReason,
            boolean valid,
            boolean changed,
            List<String> errors) {}

    public record ExamScoreImportPreviewDto(
            boolean valid,
            boolean canImport,
            String previewToken,
            long version,
            int totalRows,
            int validRowCount,
            int errorRowCount,
            List<String> fileErrors,
            List<ExamScoreImportPreviewRowDto> rows) {}

    public record ExamScoreImportConfirmResultDto(
            int importedRows,
            int syncedCount,
            int makeupMarkedCount,
            String gradebookColumn,
            List<ExamScoreEntryRowDto> rows) {}

    // =========================================================================
    // Tra cứu cá nhân Giáo viên, Học sinh & Phụ huynh
    // =========================================================================

    public record MyInvigilationDutyDto(
            Long id,
            Long examId,
            Long sessionId,
            String examName,
            String sessionName,
            String examType,
            String examTypeLabel,
            Long slotId,
            Long scheduleId,
            LocalDate examDate,
            String dayLabel,
            String shift,
            String shiftLabel,
            String startTime,
            String endTime,
            int durationMinutes,
            int durationMin,
            Long examRoomId,
            String roomLabel,
            String roomCode,
            String roomName,
            int gradeLevel,
            int grade,
            String subjectId,
            String subjectName,
            String roleInRoom,
            String roleInRoomLabel,
            int proctorSlot,
            String proctorRoleLabel,
            String coProctorName,
            int candidateCount) {}

    public record MyInvigilationsDto(
            Long teacherId,
            String teacherName,
            Long termId,
            int totalShifts,
            List<MyInvigilationDutyDto> duties) {}

    public record StudentExamScheduleItemDto(
            Long sessionId,
            String sessionName,
            String examType,
            String examTypeLabel,
            Long slotId,
            Long scheduleId,
            String subjectId,
            String subjectName,
            String evaluationMode,
            String evaluationModeLabel,
            LocalDate examDate,
            String dayLabel,
            String shift,
            String shiftLabel,
            String startTime,
            String endTime,
            int durationMinutes,
            int durationMin,
            Long roomId,
            Long examRoomId,
            String roomLabel,
            String roomCode,
            String roomName,
            String registrationNo,
            int seatNo,
            String seatCode,
            String seatLabel,
            int seatRow,
            int seatCol,
            String attendanceStatus,
            String attendanceStatusLabel,
            boolean makeupNeeded,
            boolean scorePublished,
            BigDecimal scoreValue,
            String commentValue,
            String commentLabel) {}

    public record StudentExamCardDto(
            Long examId,
            String examCode,
            String examName,
            String examType,
            String examTypeLabel,
            String status,
            String statusLabel,
            String academicYearName,
            Long termId,
            String termName,
            Long studentId,
            String studentCode,
            String studentName,
            String fullName,
            LocalDate dateOfBirth,
            Long classId,
            String className,
            Integer gradeLevel,
            Integer grade,
            String sbd,
            String registrationNo,
            String primaryRoomCode,
            String primaryRoomName,
            Integer primarySeatNo,
            String primarySeatCode,
            Integer primarySeatRow,
            Integer primarySeatCol,
            int roomCapacity,
            List<StudentExamScheduleItemDto> items,
            List<StudentExamScheduleItemDto> exams) {}
}
