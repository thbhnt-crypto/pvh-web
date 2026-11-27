package vn.edu.thptphanvanhon.backend.fixture;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.*;

import java.util.UUID;

@Entity
@Table(name = "test_business_records")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TestBusinessRecord {

    @Id
    private UUID id;

    private String recordName;

    private String status;
}
