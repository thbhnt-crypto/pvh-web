package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.SchoolAchievement;
import java.util.*;
public interface AchievementRepository extends JpaRepository<SchoolAchievement,Long>,JpaSpecificationExecutor<SchoolAchievement> {  }
