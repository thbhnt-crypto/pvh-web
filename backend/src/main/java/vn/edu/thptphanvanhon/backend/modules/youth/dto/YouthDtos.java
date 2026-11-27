package vn.edu.thptphanvanhon.backend.modules.youth.dto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
public final class YouthDtos {
 private YouthDtos() {}
 public record BranchInput(@NotNull Long classId,Long secretaryId,@Size(max=100) String rating,@Min(0) long version) {}
 public record BranchDto(Long id,Long classId,String className,int gradeLevel,Long academicYearId,Long secretaryId,String secretaryName,String rating,long memberCount,long version) {}
 public record MemberInput(@NotNull Long studentId,@NotNull Long branchId,@NotBlank @Pattern(regexp="[A-Z0-9-]{3,64}") String cardCode,@NotNull LocalDate joinedDate,@NotBlank @Pattern(regexp="ACTIVE|TRANSFERRED|INACTIVE") String status,@Min(0) long version) {}
 public record MemberDto(Long id,Long studentId,String studentCode,String fullName,Long branchId,String className,String cardCode,LocalDate joinedDate,String status,long version) {}
 public record ActivityInput(@NotBlank @Size(max=200) String title,@NotBlank @Size(max=8000) String description,@NotNull Instant startsAt,@NotNull Instant endsAt,@NotBlank @Size(max=300) String location,@NotEmpty @Size(max=100) List<Long> branchIds,@Min(0) long version) {}
 public record ActivityDto(Long id,Long authorId,String title,String description,Instant startsAt,Instant endsAt,String location,String status,Set<Long> branchIds,Long secretaryReviewer,Long principalReviewer,String reviewNotes,long version) {}
 public record ActivityReview(@Min(0) long version,@NotBlank @Pattern(regexp="SUBMIT|SECRETARY_APPROVE|APPROVE|REJECT|CANCEL") String action,@NotBlank @Size(max=2000) String notes) {}
 public record AttendanceInput(@NotNull Long memberId,@NotBlank @Pattern(regexp="PRESENT|ABSENT|EXCUSED") String status,@Size(max=1000) String notes,@Min(0) long version) {}
 public record AttendanceBatch(@Min(0) long version,@NotEmpty @Size(max=500) List<@Valid AttendanceInput> records) {}
 public record AttendanceDto(Long memberId,String studentCode,String fullName,Long branchId,String status,String notes,long version) {}
 public record ActivityRoster(long version,List<AttendanceDto> records) {}
 public record EmulationInput(@NotNull Long classId,@NotNull LocalDate weekStart,@Min(-100) @Max(100) int points,@NotBlank @Size(max=2000) String reason,@NotNull UUID requestId) {}
 public record Ranking(Long classId,String className,int rank,int basePoints,long adjustment,long total) {}
 public record NomineeInput(@NotNull Long studentId,@NotBlank @Size(max=2000) String reason,@Min(1) @Max(1000) int rank) {}
 public record HonorInput(@NotNull Long academicYearId,@NotBlank @Size(max=200) String title,@NotBlank @Size(max=200) String awardTitle,@NotEmpty @Size(max=500) List<@Valid NomineeInput> nominees,@Min(0) long version) {}
 public record NomineeDto(Long studentId,String studentCode,String fullName,String reason,int rank) {}
 public record HonorDto(Long id,Long academicYearId,String title,String awardTitle,String status,Long authorId,Long reviewerId,String reviewNotes,Instant publishedAt,List<NomineeDto> nominees,long version) {}
 public record HonorReview(@Min(0) long version,@NotBlank @Pattern(regexp="SUBMIT|APPROVE|REJECT|PUBLISH|WITHDRAW") String action,@NotBlank @Size(max=2000) String notes) {}
 public record AchievementInput(@NotBlank @Size(max=200) String title,@NotBlank @Size(max=4000) String description,@NotNull LocalDate awardedOn,@Min(0) long version) {}
 public record AchievementDto(Long id,String title,String description,LocalDate awardedOn,boolean withdrawn,long version) {}
 public record Overview(long branches,long activeMembers,long pendingActivities,long approvedActivities,Map<Integer,Long> membersByGrade,Map<String,Long> activityAttendance) {}
}
