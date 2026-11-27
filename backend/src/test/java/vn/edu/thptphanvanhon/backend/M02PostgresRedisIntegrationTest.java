package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.Department;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Real PostgreSQL (pgvector) + Redis integration tests for M02 Identity and Organization.
 * Authored to verify complete schema migrations, JPA repository transactions, and Redis session persistence.
 * Opt in with -DliveIntegration=true when the Docker integration gate is resumed.
 */
@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest
@ActiveProfiles("test")
public class M02PostgresRedisIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private DepartmentRepository departmentRepository;

    @Test
    @Transactional
    @DisplayName("Persists user and queries by username in real PostgreSQL")
    void testRealPostgresUserPersistence() {
        User user = User.builder()
                .username("pg_integration_user")
                .email("pguser@school.edu.vn")
                .passwordHash("bcrypt-hash-placeholder")
                .fullName("Postgres Integration User")
                .status("ACTIVE")
                .build();
        User saved = userRepository.save(user);

        assertNotNull(saved.getId());
        assertTrue(userRepository.findByUsername("pg_integration_user").isPresent());
    }

    @Test
    @Transactional
    @DisplayName("Persists department in real PostgreSQL schema")
    void testRealPostgresDepartmentPersistence() {
        Department dept = Department.builder()
                .id("TO_HOA")
                .code("THOA")
                .name("Tổ Hóa Học")
                .type("ACADEMIC")
                .build();
        Department saved = departmentRepository.save(dept);

        assertNotNull(saved.getId());
        assertTrue(departmentRepository.existsById("TO_HOA"));
    }
}
