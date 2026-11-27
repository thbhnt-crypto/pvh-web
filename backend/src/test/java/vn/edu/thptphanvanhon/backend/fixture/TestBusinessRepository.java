package vn.edu.thptphanvanhon.backend.fixture;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface TestBusinessRepository extends JpaRepository<TestBusinessRecord, UUID> {
}
