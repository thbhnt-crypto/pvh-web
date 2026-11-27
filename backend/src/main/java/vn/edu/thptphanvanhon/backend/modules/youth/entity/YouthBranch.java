package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="youth_branches") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class YouthBranch { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; private Long classId; private Long secretaryId; private String rating; @Version private long version; }
