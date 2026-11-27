package vn.edu.thptphanvanhon.backend.modules.attendance.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.entity.AttendanceRecord;
import java.util.List;
import java.time.LocalDate;
public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord,Long>,JpaSpecificationExecutor<AttendanceRecord> {
    @Query("select r from AttendanceRecord r join r.session s where r.student.id=:studentId and s.schoolClass.id=:classId and s.sessionDate between :from and :to")
    List<AttendanceRecord> findForLeave(Long studentId,Long classId,LocalDate from,LocalDate to);
}
