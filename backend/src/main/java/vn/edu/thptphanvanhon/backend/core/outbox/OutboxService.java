package vn.edu.thptphanvanhon.backend.core.outbox;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class OutboxService {

    private final OutboxEventRepository outboxEventRepository;

    /**
     * Publishes an event within the caller's ongoing database transaction.
     * Guaranteed atomic with business entity mutations.
     */
    @Transactional
    public OutboxEvent publishEvent(String eventType, String aggregateType, String aggregateId, String payloadJson) {
        OutboxEvent event = OutboxEvent.builder()
                .id(UUID.randomUUID())
                .createdAt(OffsetDateTime.now())
                .eventType(eventType)
                .aggregateType(aggregateType)
                .aggregateId(aggregateId)
                .payload(payloadJson)
                .status("PENDING")
                .retryCount(0)
                .build();
        return outboxEventRepository.save(event);
    }

    @Transactional(readOnly = true)
    public List<OutboxEvent> pollPendingEvents(int limit) {
        return outboxEventRepository.findPendingEvents("PENDING", PageRequest.of(0, limit));
    }

    @Transactional
    public void markPublished(UUID eventId) {
        outboxEventRepository.findById(eventId).ifPresent(event -> {
            event.setStatus("PUBLISHED");
            event.setLastAttemptAt(OffsetDateTime.now());
            outboxEventRepository.save(event);
        });
    }

    @Transactional
    public void markFailed(UUID eventId, String errorMessage) {
        outboxEventRepository.findById(eventId).ifPresent(event -> {
            event.setStatus("FAILED");
            event.setRetryCount(event.getRetryCount() + 1);
            event.setLastAttemptAt(OffsetDateTime.now());
            event.setErrorMessage(errorMessage);
            outboxEventRepository.save(event);
        });
    }
}
