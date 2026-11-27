package vn.edu.thptphanvanhon.backend.modules.grading.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.SchoolSchedule;
import java.util.*;
import java.time.Instant;
public interface SchoolScheduleRepository extends JpaRepository<SchoolSchedule,Long>,JpaSpecificationExecutor<SchoolSchedule> {
    @Query("select count(s)>0 from SchoolSchedule s where (:id is null or s.id<>:id) and s.kind in ('TEACHING','PROCTORING') and s.startAt<:end and s.endAt>:start and (s.teacherId=:teacherId or (:classId is not null and s.classId=:classId))")
    boolean conflicts(Long id,Long teacherId,Long classId,Instant start,Instant end);
    List<SchoolSchedule> findByFileId(UUID fileId);
}
