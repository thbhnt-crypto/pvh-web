package vn.edu.thptphanvanhon.backend.modules.learning.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.Question;
import java.util.*;
public interface QuestionRepository extends JpaRepository<Question,Long>,JpaSpecificationExecutor<Question> {  }
