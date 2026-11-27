package vn.edu.thptphanvanhon.backend.modules.attendance.dto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;

public final class AttendanceDtos {
    private AttendanceDtos() {}
    public record SessionInput(@NotNull Long classId,@NotNull LocalDate sessionDate,@NotBlank @Pattern(regexp="MORNING|AFTERNOON") String sessionType) {}
    public record RecordDto(Long id,Long studentId,String studentCode,String fullName,String status,String reason,long version) {}
    public record SessionDto(Long id,Long classId,String className,LocalDate sessionDate,String sessionType,boolean isLocked,long version,List<RecordDto> records) {}
    public record RecordInput(@NotNull Long studentId,@NotBlank @Pattern(regexp="PRESENT|EXCUSED_ABSENCE|UNEXCUSED_ABSENCE|LATE") String status,@Size(max=2000) String reason,Long version) {}
    public record BatchInput(@Min(0) long version,@NotEmpty @Size(max=100) List<@Valid RecordInput> records) {}
    public record VersionInput(@Min(0) long version) {}
    public record CorrectionInput(@Min(0) long version,@NotBlank @Pattern(regexp="PRESENT|EXCUSED_ABSENCE|UNEXCUSED_ABSENCE|LATE") String status,@NotBlank @Size(max=2000) String editReason) {}
    public record RecordHistoryDto(Long id,Long sessionId,Long classId,LocalDate sessionDate,String sessionType,Long studentId,String studentCode,String fullName,String status,String reason,long version) {}
    public record ChangeDto(Long id,Long actorId,String oldStatus,String newStatus,String reason,Instant changedAt) {}
    public record SummaryDto(Long studentId,String studentCode,String fullName,long present,long excusedAbsence,long unexcusedAbsence,long late,long unrecorded) {}
    public record LeaveInput(@NotNull Long studentId,@NotBlank @Pattern(regexp="ABSENCE|LATE") String requestType,@NotNull LocalDate fromDate,@NotNull LocalDate toDate,
        @NotBlank @Pattern(regexp="MORNING|AFTERNOON|ALL_DAY") String sessionType,@NotBlank @Size(max=2000) String reason,@Size(max=5) Set<UUID> attachmentIds) {}
    public record ReviewInput(@Min(0) long version,@NotBlank @Pattern(regexp="APPROVED|REJECTED") String status,@NotBlank @Size(max=2000) String reviewNotes) {}
    public record ReviewDto(Long reviewerId,String status,String notes,Instant reviewedAt) {}
    public record LeaveDto(Long id,Long applicantId,Long studentId,String studentName,Long classId,String requestType,LocalDate fromDate,LocalDate toDate,String sessionType,
        String reason,String status,String reviewNotes,Long reviewerId,Instant reviewedAt,Set<UUID> attachmentIds,long version,List<ReviewDto> history) {}
    public record FileDto(UUID id,String name,long size,String contentType) {}
}
