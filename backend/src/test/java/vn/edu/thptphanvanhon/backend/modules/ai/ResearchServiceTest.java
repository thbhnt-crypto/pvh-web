package vn.edu.thptphanvanhon.backend.modules.ai;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import tools.jackson.databind.ObjectMapper;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ResearchServiceTest {
 @Test void unlabelledFeedbackCannotBeApprovedOrWritten() {
  var jdbc=mock(JdbcTemplate.class); var access=mock(AcademicAccess.class); var p=UserPrincipal.builder().id(2L).build();
  when(access.global(p,"admin","principal")).thenReturn(true);
  when(jdbc.queryForList("select * from ai_feedback where id=? for update",9L)).thenReturn(List.of(Map.of("user_id",1L,"status","PENDING","consent",true,"training_text","Synthetic fixture")));
  var service=new ResearchService(jdbc,mock(AiGateway.class),access,mock(AuditService.class),new ObjectMapper());
  assertThrows(AppException.class,()->service.review(9L,"APPROVED",null,"group","review",p));
  verify(jdbc,never()).update(anyString(),any(Object[].class));
 }
 @Test void feedbackAuthorCannotApproveTheirOwnTrainingData() {
  var jdbc=mock(JdbcTemplate.class); var access=mock(AcademicAccess.class); var p=UserPrincipal.builder().id(1L).build();
  when(access.global(p,"admin","principal")).thenReturn(true);
  when(jdbc.queryForList("select * from ai_feedback where id=? for update",9L)).thenReturn(List.of(Map.of("user_id",1L,"status","PENDING")));
  var service=new ResearchService(jdbc,mock(AiGateway.class),access,mock(AuditService.class),new ObjectMapper());
  assertThrows(AppException.class,()->service.review(9L,"APPROVED","TAI_KHOAN","group","review",p));
  verify(jdbc,never()).update(anyString(),any(Object[].class));
 }
}
