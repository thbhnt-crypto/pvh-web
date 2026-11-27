package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.ActivityAttendance;
import java.util.*;
public interface ActivityAttendanceRepository extends JpaRepository<ActivityAttendance,Long>,JpaSpecificationExecutor<ActivityAttendance> { List<ActivityAttendance> findByActivityId(Long id); }
