package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.core.audit.AuditLog;
import vn.edu.thptphanvanhon.backend.core.audit.AuditLogRepository;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxEvent;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxEventRepository;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;

import java.util.Optional;
import java.util.UUID;
import java.util.Map;
import java.util.List;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuditOutboxUnitTest {

    @Mock
    private AuditLogRepository auditLogRepository;

    @InjectMocks
    private AuditService auditService;

    @Mock
    private OutboxEventRepository outboxEventRepository;

    @InjectMocks
    private OutboxService outboxService;

    @Test
    @DisplayName("AuditService records audit event properly")
    void testAuditServiceRecord() {
        when(auditLogRepository.save(any(AuditLog.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AuditLog log = auditService.record(
                "teacher-01", "TEACHER", "UPDATE_GRADE",
                "GRADE_RECORD", "rec-123",
                "127.0.0.1", "Mozilla/5.0",
                "{\"score\": 9.5}", "SUCCESS"
        );

        assertNotNull(log);
        assertEquals("teacher-01", log.getActorId());
        assertEquals("UPDATE_GRADE", log.getAction());
        assertEquals("SUCCESS", log.getStatus());
        verify(auditLogRepository, times(1)).save(any(AuditLog.class));
    }

    @Test void changeAuditEscapesNotesAndUsesTrustedConnectionContext() {
        when(auditLogRepository.save(any(AuditLog.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var request=new MockHttpServletRequest(); request.setRemoteAddr("127.0.0.1"); request.addHeader("X-Forwarded-For","8.8.8.8"); request.addHeader("User-Agent","x".repeat(300));
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        var actor=UserPrincipal.builder().id(10L).grants(List.of(new GrantDto("principal","GLOBAL","*"))).build();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(actor,null,List.of()));
        try {
            var log=auditService.recordChange("10","USER","SCORE_CHANGE_APPROVED","GRADING","1",Map.of("value",8),Map.of("value",9,"notes","Có \"dấu\"\nxuống dòng"));
            assertEquals("127.0.0.1",log.getClientIp()); assertEquals("principal",log.getActorRole()); assertEquals(255,log.getUserAgent().length());
            var data=JsonMapper.builder().build().readTree(log.getPayload()); assertEquals(8,data.get("before").get("value").asInt()); assertEquals("Có \"dấu\"\nxuống dòng",data.get("after").get("notes").asText());
        } finally { RequestContextHolder.resetRequestAttributes(); SecurityContextHolder.clearContext(); }
    }

    @Test
    @DisplayName("OutboxService publishes pending event with UUID")
    void testOutboxPublishEvent() {
        when(outboxEventRepository.save(any(OutboxEvent.class))).thenAnswer(invocation -> invocation.getArgument(0));

        OutboxEvent event = outboxService.publishEvent(
                "GRADE_UPDATED", "STUDENT_GRADE", "stu-456", "{\"subject\": \"MATH\", \"grade\": 9.0}"
        );

        assertNotNull(event);
        assertNotNull(event.getId());
        assertEquals("PENDING", event.getStatus());
        assertEquals(0, event.getRetryCount());
        verify(outboxEventRepository, times(1)).save(any(OutboxEvent.class));
    }

    @Test
    @DisplayName("OutboxService marks event as published or failed")
    void testOutboxMarkPublishedAndFailed() {
        UUID eventId = UUID.randomUUID();
        OutboxEvent event = OutboxEvent.builder().id(eventId).status("PENDING").retryCount(0).build();
        when(outboxEventRepository.findById(eventId)).thenReturn(Optional.of(event));

        outboxService.markPublished(eventId);
        assertEquals("PUBLISHED", event.getStatus());
        assertNotNull(event.getLastAttemptAt());

        outboxService.markFailed(eventId, "Connection timeout");
        assertEquals("FAILED", event.getStatus());
        assertEquals(1, event.getRetryCount());
        assertEquals("Connection timeout", event.getErrorMessage());
    }
}
