package vn.edu.thptphanvanhon.backend.modules.grading.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.ScoreChangeRequest;
import java.util.*;
public interface ScoreChangeRequestRepository extends JpaRepository<ScoreChangeRequest,Long>,JpaSpecificationExecutor<ScoreChangeRequest> {
    boolean existsByScoreIdAndStatus(Long scoreId,String status);
    boolean existsByEvidenceFileId(UUID evidenceFileId);
}
