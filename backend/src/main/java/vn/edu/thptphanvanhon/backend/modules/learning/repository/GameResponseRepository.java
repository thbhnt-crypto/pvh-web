package vn.edu.thptphanvanhon.backend.modules.learning.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.GameResponse;
import java.util.*;
public interface GameResponseRepository extends JpaRepository<GameResponse,Long>,JpaSpecificationExecutor<GameResponse> { boolean existsByRoomIdAndStudentIdAndQuestionIndex(Long roomId,Long studentId,int questionIndex); List<GameResponse> findByRoomId(Long id); }
