package vn.edu.thptphanvanhon.backend.modules.learning.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.StudentSubmission;
import java.util.*;
public interface SubmissionRepository extends JpaRepository<StudentSubmission,Long>,JpaSpecificationExecutor<StudentSubmission> { Optional<StudentSubmission> findByAssignmentIdAndStudentId(Long assignmentId,Long studentId); List<StudentSubmission> findByAssignmentId(Long id); List<StudentSubmission> findByFileId(UUID fileId); }
