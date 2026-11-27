package vn.edu.thptphanvanhon.backend.modules.learning.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.GameQuestion;
import java.util.*;
public interface GameQuestionRepository extends JpaRepository<GameQuestion,Long>,JpaSpecificationExecutor<GameQuestion> { List<GameQuestion> findByRoomIdOrderByPositionAsc(Long id); Optional<GameQuestion> findByRoomIdAndPosition(Long roomId,int position); }
