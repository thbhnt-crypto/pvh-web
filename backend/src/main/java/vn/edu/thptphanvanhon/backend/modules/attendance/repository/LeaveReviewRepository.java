package vn.edu.thptphanvanhon.backend.modules.attendance.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.attendance.entity.LeaveReview;
import java.util.List;
public interface LeaveReviewRepository extends JpaRepository<LeaveReview,Long> {
    List<LeaveReview> findByLeaveRequestIdOrderByReviewedAtDesc(Long id);
}
