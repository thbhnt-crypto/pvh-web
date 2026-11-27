package vn.edu.thptphanvanhon.backend.modules.learning.dto;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.math.BigDecimal;
import java.util.*;
public final class LearningDtos {
 private LearningDtos() {}
 public record AssignmentInput(@NotNull Long classId,@NotNull Long termId,@NotBlank String subjectId,@NotBlank @Size(max=200) String title,@NotBlank @Size(max=50000) String instructions,@NotNull Instant dueAt,UUID fileId) {}
 public record AssignmentDto(Long id,Long classId,String className,Long termId,String subjectId,String subjectName,String title,String instructions,Instant dueAt,UUID fileId,boolean cancelled,Long teacherId,int studentCount,int submittedCount,int gradedCount,SubmissionDto mySubmission,long version) {}
 public record SubmissionInput(@Size(max=50000) String answer,UUID fileId,@Min(0) long version) {}
 public record SubmissionDto(Long id,Long assignmentId,Long studentId,String studentName,String studentCode,String answer,UUID fileId,Instant submittedAt,BigDecimal grade,String feedback,Instant gradedAt,long version) {}
 public record AssignmentStudentDto(Long studentId,String studentName,String studentCode,SubmissionDto submission) {}
 public record GradeInput(@NotNull @DecimalMin("0.0") @DecimalMax("10.0") BigDecimal grade,@NotBlank @Size(max=4000) String feedback,@Min(0) long version) {}
 public record CommentInput(@NotNull Long studentId,@NotNull Long classId,@NotNull Long termId,@NotBlank @Pattern(regexp="ACADEMIC|CONDUCT|GENERAL") String category,@NotBlank @Size(max=4000) String content,boolean visibleToStudent,@Min(0) long version) {}
 public record CommentDto(Long id,Long studentId,String studentName,Long classId,Long termId,Long authorId,String category,String content,boolean visibleToStudent,Instant updatedAt,long version) {}
 public record QuestionInput(@NotNull Long classId,@NotNull Long termId,@NotBlank String subjectId,@NotBlank @Size(max=4000) String question,@Size(min=2,max=6) @NotNull List<@NotBlank @Size(max=1000) String> options,@Min(0) @Max(5) int correctIndex,@Size(max=4000) String explanation,@Min(0) long version) {}
 public record QuestionDto(Long id,String subjectId,String question,List<String> options,int correctIndex,String explanation,long version) {}
 public record RoomInput(@NotNull Long classId,@NotNull Long termId,@NotBlank String subjectId,@NotEmpty @Size(max=50) List<Long> questionIds,@Min(10) @Max(300) int secondsPerQuestion) {}
 public record JoinInput(@NotBlank @Pattern(regexp="PVH-[A-Z2-9]{8}") String pin) {}
 public record AnswerInput(@Min(0) int questionIndex,@Min(0) @Max(5) int answerIndex) {}
 public record QuestionView(int position,String question,List<String> options) {}
 public record Leader(Long studentId,String name,long correct,int answered) {}
 public record Result(int position,int correctIndex,String explanation) {}
 public record RoomDto(Long id,String pin,String status,boolean host,int currentIndex,int totalQuestions,int participantCount,Instant closesAt,QuestionView question,boolean answered,List<Leader> leaders,List<Result> results,long version) {}
 public record RosterStudent(Long id,String studentCode,String fullName) {}
}
