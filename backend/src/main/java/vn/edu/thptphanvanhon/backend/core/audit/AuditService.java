package vn.edu.thptphanvanhon.backend.core.audit;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import tools.jackson.databind.json.JsonMapper;

import java.time.OffsetDateTime;
import java.util.Map;

/**
 * Shared Audit Logging Service.
 * Participates in the ongoing business transaction (Propagation.REQUIRED) to ensure
 * atomic commit/rollback with business records and outbox events.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;
    private static final JsonMapper JSON = JsonMapper.builder().build();

    /**
     * Records an audit log inside the current active business transaction.
     * If the enclosing transaction fails, this audit log rolls back atomically.
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public AuditLog record(String actorId, String actorRole, String action,
                           String resourceType, String resourceId,
                           String clientIp, String userAgent,
                           String payloadJson, String status) {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            var request = attributes.getRequest();
            if (clientIp == null) clientIp = request.getRemoteAddr();
            if (userAgent == null) userAgent = request.getHeader("User-Agent");
        }
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal
                && principal.getId() != null && principal.getId().toString().equals(actorId) && principal.getGrants() != null) {
            actorRole = principal.getGrants().stream().map(g -> g.getRoleId()).distinct().sorted().collect(java.util.stream.Collectors.joining(","));
        }
        AuditLog auditLog = AuditLog.builder()
                .occurredAt(OffsetDateTime.now())
                .actorId(actorId)
                .actorRole(limit(actorRole, 64))
                .action(action)
                .resourceType(resourceType)
                .resourceId(resourceId)
                .clientIp(limit(clientIp, 45))
                .userAgent(limit(userAgent, 255))
                .payload(payloadJson)
                .status(status != null ? status : "SUCCESS")
                .build();
        return auditLogRepository.save(auditLog);
    }

    private static String limit(String value, int length) { return value == null ? null : value.substring(0, Math.min(length, value.length())); }

    @Transactional(propagation = Propagation.REQUIRED)
    public AuditLog recordChange(String actorId, String actorRole, String action, String resourceType,
                                 String resourceId, Map<String, ?> before, Map<String, ?> after) {
        return record(actorId, actorRole, action, resourceType, resourceId, null, null,
                JSON.writeValueAsString(Map.of("before", before, "after", after)), "SUCCESS");
    }

    /**
     * Synchronous transactional listener executing in BEFORE_COMMIT phase.
     * Enforces that published audit events are committed in the same DB transaction as the trigger.
     */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onAuditRecordEvent(AuditRecordEvent event) {
        record(event.actorId(), event.actorRole(), event.action(),
                event.resourceType(), event.resourceId(),
                event.clientIp(), event.userAgent(),
                event.payload(), event.status());
    }
}
