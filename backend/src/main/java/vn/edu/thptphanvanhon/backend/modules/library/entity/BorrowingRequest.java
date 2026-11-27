package vn.edu.thptphanvanhon.backend.modules.library.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
@Entity @Table(name="borrowing_requests") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class BorrowingRequest {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long documentId; private Long requesterId;
    @Builder.Default private Instant requestedAt=Instant.now();
    @Builder.Default private String status="PENDING";
    @Column(length=2000) private String notes; private Long reviewerId; private LocalDate dueDate;
    @Version private long version;
}
