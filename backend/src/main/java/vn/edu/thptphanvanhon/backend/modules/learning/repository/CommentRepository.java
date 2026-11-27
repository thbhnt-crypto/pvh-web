package vn.edu.thptphanvanhon.backend.modules.learning.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.TeacherComment;
import java.util.*;
public interface CommentRepository extends JpaRepository<TeacherComment,Long>,JpaSpecificationExecutor<TeacherComment> {  }
