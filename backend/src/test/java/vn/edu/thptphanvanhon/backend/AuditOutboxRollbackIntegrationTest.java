package vn.edu.thptphanvanhon.backend;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.output.MigrateResult;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import vn.edu.thptphanvanhon.backend.core.audit.AuditLog;
import vn.edu.thptphanvanhon.backend.core.audit.AuditLogRepository;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxEvent;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxEventRepository;
import vn.edu.thptphanvanhon.backend.fixture.TestBusinessRecord;
import vn.edu.thptphanvanhon.backend.fixture.TestBusinessRepository;
import vn.edu.thptphanvanhon.backend.fixture.TestBusinessTransactionService;

import javax.sql.DataSource;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Real PostgreSQL integration test verifying:
 * 1. Shared Testcontainers wiring with pgvector image recognized as compatible postgres substitute.
 * 2. Atomic commit of business entity, audit log, and outbox event in one transaction.
 * 3. Atomic rollback of all three when a transaction encounters failure (no partial writes).
 * 4. Idempotent Flyway migration on repeated startup preserving existing rows and history.
 */
@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest
class AuditOutboxRollbackIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private TestBusinessTransactionService transactionService;

    @Autowired
    private TestBusinessRepository businessRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private DataSource dataSource;

    @Test
    @DisplayName("Atomic Commit: Business mutation, audit log, and outbox event commit together in one transaction")
    void testAtomicCommitSuccess() {
        String testName = "Test-Commit-" + UUID.randomUUID();
        UUID businessId = transactionService.performSuccessfulBusinessOperation(testName);

        // Verify business entity persisted
        Optional<TestBusinessRecord> businessRecord = businessRepository.findById(businessId);
        assertTrue(businessRecord.isPresent(), "Business record must be committed");
        assertEquals("CONFIRMED", businessRecord.get().getStatus());

        // Verify audit log persisted
        List<AuditLog> auditLogs = auditLogRepository.findAll().stream()
                .filter(a -> businessId.toString().equals(a.getResourceId()))
                .toList();
        assertEquals(1, auditLogs.size(), "Audit log must be committed in same transaction");
        assertEquals("CREATE_RECORD", auditLogs.getFirst().getAction());
        assertEquals("SUCCESS", auditLogs.getFirst().getStatus());

        // Verify outbox event persisted
        List<OutboxEvent> outboxEvents = outboxEventRepository.findByAggregateTypeAndAggregateId("BUSINESS_RECORD", businessId.toString());
        assertEquals(1, outboxEvents.size(), "Outbox event must be committed in same transaction");
        assertEquals("PENDING", outboxEvents.getFirst().getStatus());
    }

    @Test
    @DisplayName("Atomic Rollback: Simulated business failure rolls back business row, audit log, and outbox event")
    void testAtomicRollbackFailure() {
        String testName = "Test-Rollback-" + UUID.randomUUID();

        assertThrows(RuntimeException.class, () ->
                transactionService.performFailingBusinessOperationWithRollback(testName)
        );

        // Verify business record rolled back
        List<TestBusinessRecord> records = businessRepository.findAll().stream()
                .filter(r -> testName.equals(r.getRecordName()))
                .toList();
        assertTrue(records.isEmpty(), "Business record should have been rolled back completely");

        // Verify audit log rolled back
        List<AuditLog> audits = auditLogRepository.findAll().stream()
                .filter(a -> a.getPayload() != null && a.getPayload().contains(testName))
                .toList();
        assertTrue(audits.isEmpty(), "Audit log must roll back atomically with business transaction");

        // Verify outbox event rolled back
        List<OutboxEvent> outboxList = outboxEventRepository.findAll().stream()
                .filter(o -> o.getPayload() != null && o.getPayload().contains(testName))
                .toList();
        assertTrue(outboxList.isEmpty(), "Outbox event must roll back atomically with business transaction");
    }

    @Test
    @DisplayName("Flyway repeat-start verification: Repeated migration preserves existing rows and schema history")
    void testFlywayRepeatStartPreservesData() {
        // 1. Insert a pre-existing audit log before triggering second migration
        AuditLog initialLog = AuditLog.builder()
                .action("PRE_MIGRATION_CHECK")
                .resourceType("SYSTEM")
                .resourceId("sys-001")
                .status("SUCCESS")
                .payload("{\"version\": 1}")
                .build();
        initialLog = auditLogRepository.save(initialLog);
        Long initialId = initialLog.getId();
        assertNotNull(initialId);

        // 2. Configure Flyway pointing to same datasource and trigger repeat migrate
        Flyway flyway = Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .load();

        MigrateResult result = flyway.migrate();
        assertNotNull(result);
        assertEquals(0, result.migrationsExecuted, "Subsequent migration on existing DB must execute 0 new migrations");
        assertTrue(result.success, "Repeated Flyway validation must succeed");

        // 3. Assert pre-existing data was preserved intact
        Optional<AuditLog> retrievedLog = auditLogRepository.findById(initialId);
        assertTrue(retrievedLog.isPresent(), "Pre-existing rows must be preserved across repeat Flyway runs");
        assertEquals("PRE_MIGRATION_CHECK", retrievedLog.get().getAction());
    }
}
