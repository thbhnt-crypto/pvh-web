package vn.edu.thptphanvanhon.backend.core.outbox;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface OutboxEventRepository extends JpaRepository<OutboxEvent, UUID> {

    @Query("SELECT e FROM OutboxEvent e WHERE e.status = :status ORDER BY e.createdAt ASC")
    List<OutboxEvent> findPendingEvents(@Param("status") String status, Pageable pageable);

    List<OutboxEvent> findByAggregateTypeAndAggregateId(String aggregateType, String aggregateId);
    @Query(value="select e.* from outbox_events e where e.event_type in ('PROCTORING_ASSIGNED','ANNOUNCEMENT_PUBLISHED','ASSIGNMENT_CREATED','ASSIGNMENT_CANCELLED','SUBMISSION_GRADED','SCORES_PUBLISHED','SCORE_CHANGE_APPROVED','LEAVE_APPROVED','LEAVE_REJECTED','USER_UPDATED','USER_ROLES_UPDATED','USER_PASSWORD_CHANGED','USER_PASSWORD_RESET_BY_ADMIN','USER_PASSWORD_RESET_CONFIRMED','USER_DEACTIVATED','USER_EMAIL_VERIFIED','ATTENDANCE_LOCKED','ATTENDANCE_CORRECTED','ADMIN_REQUEST_UPDATED') and not exists(select 1 from notification_event_receipts n where n.event_id=e.id) order by e.created_at limit 30 for update skip locked",nativeQuery=true)
    List<OutboxEvent> lockNotificationEvents();
}
