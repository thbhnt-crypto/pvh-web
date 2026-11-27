package vn.edu.thptphanvanhon.backend.modules.learning.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.GameRoom;
import java.util.*;
public interface GameRoomRepository extends JpaRepository<GameRoom,Long>,JpaSpecificationExecutor<GameRoom> { @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select r from GameRoom r where r.id=:id") Optional<GameRoom> findForUpdate(Long id); @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) Optional<GameRoom> findByPin(String pin); }
