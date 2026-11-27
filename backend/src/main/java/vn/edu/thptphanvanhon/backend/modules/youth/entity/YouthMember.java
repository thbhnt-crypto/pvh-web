package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="youth_members") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class YouthMember { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; private Long studentId; private Long branchId; private String cardCode; private LocalDate joinedDate; private String status; @Version private long version; }
