package vn.edu.thptphanvanhon.backend.modules.administration.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.time.LocalDate;
@Entity @Table(name="administrative_request_messages") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class RequestMessage {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long requestId; private Long actorId; private String action;
    @Column(length=2000) private String message; private Long assignedTo;
    private LocalDate appointmentDate;
    @Builder.Default private Instant createdAt=Instant.now();
}
