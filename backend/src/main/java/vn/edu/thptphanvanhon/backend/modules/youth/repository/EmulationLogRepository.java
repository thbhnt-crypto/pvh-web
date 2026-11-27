package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.EmulationLog;
import java.util.*;
public interface EmulationLogRepository extends JpaRepository<EmulationLog,Long>,JpaSpecificationExecutor<EmulationLog> { List<EmulationLog> findByClassIdAndWeekStart(Long classId,java.time.LocalDate weekStart); Optional<EmulationLog> findByActorIdAndRequestId(Long actorId,UUID requestId); }
