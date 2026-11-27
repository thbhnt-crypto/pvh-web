package vn.edu.thptphanvanhon.backend.modules.library.dto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
public final class LibraryDtos {
    private LibraryDtos() {}
    public record Rule(@NotBlank @Pattern(regexp="PUBLIC|AUTHENTICATED|ROLE|CLASS|DEPARTMENT") String scopeType,@NotBlank @Size(max=64) String scopeId) {}
    public record DocumentInput(@NotBlank @Size(max=200) String title,@NotBlank @Size(max=100) String category,@NotBlank @Size(max=4000) String description,
        UUID fileId,Instant expiresAt,@NotEmpty @Size(max=30) List<@Valid Rule> rules,@Min(0) long version) {}
    public record DocumentDto(Long id,String title,String category,String description,UUID fileId,Long authorId,String status,int revision,Integer approvedRevision,Instant publishedAt,Instant expiresAt,List<Rule> rules,long version,String reviewNotes) {}
    public record DocumentReview(@Min(0) long version,@NotBlank @Pattern(regexp="APPROVE|REJECT") String action,@NotBlank @Size(max=2000) String notes) {}
    public record BorrowInput(@NotNull Long documentId,@Size(max=2000) String notes) {}
    public record BorrowReview(@Min(0) long version,@NotBlank @Pattern(regexp="APPROVED|REJECTED|BORROWED|RETURNED|CANCELLED") String status,@NotBlank @Size(max=2000) String notes,LocalDate dueDate) {}
    public record BorrowDto(Long id,Long documentId,String title,Long requesterId,String requesterName,Instant requestedAt,String status,String notes,LocalDate dueDate,long version) {}
}
