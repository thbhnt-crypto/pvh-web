package vn.edu.thptphanvanhon.backend.modules.timetable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public final class TimetableDtos {
    private TimetableDtos() {}

    public record PeriodDto(String session, int periodNo, String startTime, String endTime) {}

    public record ClassConfigDto(Long id, String name, int grade, String session, Long roomId) {}

    public record TeacherConfigDto(Long id, String name) {}

    public record RoomDto(Long id, String code, String name, String type, int capacity) {}

    public record RequirementDto(
            Long classId, String subjectId, Long teacherId,
            int periodsPerWeek, boolean preferDouble, String roomType) {}

    public record UnavailabilityDto(
            Long teacherId, int dayOfWeek, String session, int periodNo, String reason) {}

    public record ConstraintDto(
            String key, boolean isHard, int weight, Map<String, Object> params) {}

    public record ConfigDto(
            Long termId,
            List<PeriodDto> periods,
            List<ClassConfigDto> classes,
            List<TeacherConfigDto> teachers,
            List<RoomDto> rooms,
            List<RequirementDto> requirements,
            List<UnavailabilityDto> unavailability,
            List<ConstraintDto> constraints) {}

    public record RefreshRequirementsInput(@NotNull @Positive Long termId) {}

    public record RequirementItemInput(
            @NotNull @Positive Long classId,
            @NotBlank String subjectId,
            @NotNull @Positive Long teacherId,
            @Min(1) @Max(30) int periodsPerWeek,
            boolean preferDouble,
            @Pattern(regexp = "CLASSROOM|LAB|GYM|LIBRARY") String roomType) {}

    public record UpdateRequirementsInput(
            @NotNull @Positive Long termId,
            @NotNull @Size(max = 500) List<@Valid RequirementItemInput> items) {}

    public record UnavailabilitySlotInput(
            @Min(1) @Max(6) int dayOfWeek,
            @NotBlank @Pattern(regexp = "MORNING|AFTERNOON") String session,
            @Min(1) @Max(5) int periodNo,
            @Size(max = 500) String reason) {}

    public record UpdateUnavailabilityInput(
            @NotNull @Positive Long termId,
            @NotNull @Size(max = 60) List<@Valid UnavailabilitySlotInput> slots) {}

    public record ConstraintItemInput(
            @NotBlank @Size(max = 40) String key,
            @Min(0) @Max(100) int weight,
            Map<String, Object> params) {}

    public record UpdateConstraintsInput(
            @NotNull @Positive Long termId,
            @NotNull @Size(max = 30) List<@Valid ConstraintItemInput> items) {}

    public record UpdateClassSessionInput(
            @NotBlank @Pattern(regexp = "MORNING|AFTERNOON|BOTH") String session) {}

    public record GenerateTimetableInput(
            @NotNull @Positive Long termId,
            @NotBlank @Size(max = 128) String name,
            @NotNull Integer seed,
            @Positive Long baseVersionId) {}

    public record UpdateEntryInput(
            @Min(0) long version,
            @Min(1) @Max(6) int dayOfWeek,
            @NotBlank @Pattern(regexp = "MORNING|AFTERNOON") String session,
            @Min(1) @Max(5) int periodNo,
            @Positive Long roomId,
            @NotNull Boolean isLocked) {}

    public record VersionActionInput(@Min(0) long version) {}

    public record VersionPermissionsDto(
            boolean canEdit,
            boolean canSubmit,
            boolean canApprove,
            boolean canPublish,
            boolean canDelete) {}

    public record VersionDto(
            Long id,
            Long termId,
            String name,
            String status,
            long version,
            int seed,
            int violationCount,
            OffsetDateTime generatedAt,
            OffsetDateTime submittedAt,
            Long approvedBy,
            OffsetDateTime approvedAt,
            OffsetDateTime publishedAt,
            VersionPermissionsDto permissions) {}

    public record EntryDto(
            Long id,
            Long classId,
            String className,
            String subjectId,
            String subjectName,
            Long teacherId,
            String teacherName,
            Long roomId,
            String roomName,
            String kind,
            int dayOfWeek,
            String session,
            int periodNo,
            boolean isLocked) {}

    public record ViolationDto(
            String constraintKey,
            String severity,
            String message,
            Map<String, Object> details) {}

    public record GenerateResultDto(
            Long versionId,
            VersionDto version,
            List<ViolationDto> violations) {}

    public record VersionDetailDto(
            VersionDto version,
            List<PeriodDto> periods,
            List<EntryDto> entries,
            List<ViolationDto> violations) {}

    public record EntryUpdateResultDto(
            VersionDto version,
            EntryDto entry,
            List<ViolationDto> violations) {}

    public record MyTimetableDto(
            VersionDto version,
            List<PeriodDto> periods,
            List<EntryDto> entries) {}
}
