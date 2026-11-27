package vn.edu.thptphanvanhon.backend.modules.attendance.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.entity.LeaveRequest;
import java.time.LocalDate;
import java.util.List;
public interface LeaveRequestRepository extends JpaRepository<LeaveRequest,Long>,JpaSpecificationExecutor<LeaveRequest> {
    @Query("select l from LeaveRequest l where l.studentId=:studentId and l.classId=:classId and l.status='APPROVED' and :date between l.fromDate and l.toDate")
    List<LeaveRequest> findApprovedForSession(Long studentId,Long classId,LocalDate date);
    @Query("select count(l)>0 from LeaveRequest l join l.attachmentIds f where f=:fileId and (l.applicantId=:userId)")
    boolean applicantMayDownload(java.util.UUID fileId,Long userId);
    @Query("select l from LeaveRequest l join l.attachmentIds f where f=:fileId")
    List<LeaveRequest> findByAttachment(java.util.UUID fileId);
}
