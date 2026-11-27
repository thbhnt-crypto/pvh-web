package vn.edu.thptphanvanhon.backend.modules.attendance.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.entity.AttendanceSession;
import java.time.LocalDate;
public interface AttendanceSessionRepository extends JpaRepository<AttendanceSession,Long>,JpaSpecificationExecutor<AttendanceSession> {
    boolean existsBySchoolClassIdAndSessionDateAndSessionType(Long classId,LocalDate date,String type);
}
