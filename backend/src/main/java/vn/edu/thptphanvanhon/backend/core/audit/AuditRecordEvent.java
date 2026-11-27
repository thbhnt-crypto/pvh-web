package vn.edu.thptphanvanhon.backend.core.audit;

public record AuditRecordEvent(
        String actorId,
        String actorRole,
        String action,
        String resourceType,
        String resourceId,
        String clientIp,
        String userAgent,
        String payload,
        String status
) {}
