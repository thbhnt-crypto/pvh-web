package vn.edu.thptphanvanhon.backend.modules.administration.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
@Entity @Table(name="administrative_requests") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class AdministrativeRequest {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @Column(length=64) private String secretHash;
    @Column(length=200) private String fullName;
    private String studentCode; private String studentClass; private String phone; private String email; private String procedureType;
    @Column(length=4000) private String reason;
    @Builder.Default private String status="PENDING";
    @Builder.Default private Instant submittedAt=Instant.now();
    private Long assignedTo; @Column(length=2000) private String note;
    private LocalDate appointmentDate;
    @ElementCollection @CollectionTable(name="administrative_attachments",joinColumns=@JoinColumn(name="request_id")) @Column(name="file_id")
    @Builder.Default private Set<UUID> attachments=new HashSet<>();
    @Version private long version;
}
