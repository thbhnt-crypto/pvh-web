package vn.edu.thptphanvanhon.backend.modules.attendance.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;

@Entity @Table(name="leave_requests") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class LeaveRequest {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @Column(nullable=false) private Long studentId;
    @Column(nullable=false) private Long classId;
    @Column(nullable=false) private Long applicantId;
    @Column(nullable=false,length=16) private String requestType;
    @Column(nullable=false) private LocalDate fromDate;
    @Column(nullable=false) private LocalDate toDate;
    @Column(nullable=false,length=16) private String sessionType;
    @Column(nullable=false,length=2000) private String reason;
    @Column(nullable=false,length=16) @Builder.Default private String status="PENDING";
    @Column(length=2000) private String reviewNotes;
    private Long reviewerId;
    private Instant reviewedAt;
    @Builder.Default private Instant createdAt=Instant.now();
    @Version private long version;
    @ElementCollection @CollectionTable(name="leave_request_attachments",joinColumns=@JoinColumn(name="leave_request_id"))
    @Column(name="file_id") @Builder.Default private Set<UUID> attachmentIds=new HashSet<>();
}
