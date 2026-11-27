package vn.edu.thptphanvanhon.backend.fixture;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class TestBusinessTransactionService {

    private final TestBusinessRepository businessRepository;
    private final AuditService auditService;
    private final OutboxService outboxService;

    @Transactional
    public UUID performSuccessfulBusinessOperation(String recordName) {
        UUID id = UUID.randomUUID();

        // 1. Write business entity
        TestBusinessRecord record = TestBusinessRecord.builder()
                .id(id)
                .recordName(recordName)
                .status("CONFIRMED")
                .build();
        businessRepository.save(record);

        // 2. Write audit log in same transaction
        auditService.record("operator-1", "STAFF", "CREATE_RECORD",
                "BUSINESS_RECORD", id.toString(), "127.0.0.1", "Agent",
                "{\"name\": \"" + recordName + "\"}", "SUCCESS");

        // 3. Write outbox event in same transaction
        outboxService.publishEvent("RECORD_CREATED", "BUSINESS_RECORD", id.toString(),
                "{\"name\": \"" + recordName + "\"}");

        return id;
    }

    @Transactional
    public void performFailingBusinessOperationWithRollback(String recordName) {
        UUID id = UUID.randomUUID();

        // 1. Write business entity
        TestBusinessRecord record = TestBusinessRecord.builder()
                .id(id)
                .recordName(recordName)
                .status("PENDING")
                .build();
        businessRepository.save(record);

        // 2. Write audit log
        auditService.record("operator-1", "STAFF", "CREATE_RECORD",
                "BUSINESS_RECORD", id.toString(), "127.0.0.1", "Agent",
                "{\"name\": \"" + recordName + "\"}", "SUCCESS");

        // 3. Write outbox event
        outboxService.publishEvent("RECORD_CREATED", "BUSINESS_RECORD", id.toString(),
                "{\"name\": \"" + recordName + "\"}");

        // 4. Trigger unexpected error to force transaction rollback
        throw new RuntimeException("Simulated business validation failure to trigger rollback");
    }
}
