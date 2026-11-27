package vn.edu.thptphanvanhon.backend.modules.attendance.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.attendance.entity.AttendanceChange;
import java.util.List;
public interface AttendanceChangeRepository extends JpaRepository<AttendanceChange,Long> {
    List<AttendanceChange> findByRecordIdOrderByChangedAtDesc(Long recordId);
}
