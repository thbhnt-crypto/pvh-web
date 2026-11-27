package vn.edu.thptphanvanhon.backend.modules.administration.dto;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
public final class AdministrativeDtos {
    private AdministrativeDtos() {}
    public record StaffOption(Long id,String fullName) {}
    public record RequestInput(@NotBlank @Size(max=200) String fullName,@Size(max=32) String studentCode,@Size(max=32) String studentClass,
        @NotBlank @Pattern(regexp="[+0-9 ()-]{8,32}") String phone,@Email @Size(max=255) String email,
        @NotBlank @Pattern(regexp="XIN_CHUYEN_TRUONG|XIN_CAP_BAN_SAO|XIN_XAC_NHAN|XIN_NGHI_HOC_TAM_THOI|CONTACT") String procedureType,
        @NotBlank @Size(max=4000) String reason,@Size(max=5) List<UUID> attachmentIds) {}
    public record PublicRequestEvent(String status,String note,Instant createdAt,LocalDate appointmentDate) {}
    public record PublicReceipt(String requestCode,String procedureType,String status,Instant submittedAt,String note,LocalDate appointmentDate,String assignedToName,List<PublicRequestEvent> history) {}
    public record StaffRequest(Long id,String fullName,String studentCode,String studentClass,String phone,String email,String procedureType,String reason,String status,Instant submittedAt,Long assignedTo,String note,Set<UUID> attachmentIds,long version,LocalDate appointmentDate) {}
    public record UpdateRequest(@Min(0) long version,@NotBlank @Pattern(regexp="PENDING|PROCESSING|APPROVED|REJECTED") String status,Long assignedTo,@NotBlank @Size(max=2000) String note,LocalDate appointmentDate) {}
}
