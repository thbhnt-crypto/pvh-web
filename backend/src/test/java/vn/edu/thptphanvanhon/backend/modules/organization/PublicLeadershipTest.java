package vn.edu.thptphanvanhon.backend.modules.organization;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.mockito.ArgumentMatchers;
import vn.edu.thptphanvanhon.backend.modules.organization.service.PublicLeadershipService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class PublicLeadershipTest {
 @Test void nonPrincipalCannotReadOrSavePrivateDraft() {
  var jdbc=mock(NamedParameterJdbcTemplate.class); var access=mock(AcademicAccess.class); var users=mock(UserRepository.class); var audit=mock(AuditService.class); var service=new PublicLeadershipService(jdbc,access,users,audit); var actor=UserPrincipal.builder().id(10L).build();
  assertThrows(AppException.class,() -> service.own(actor));
  assertThrows(AppException.class,() -> service.save(new PublicLeadershipService.Profile("DEMO","BGH",null,null,null,false,0),actor)); verifyNoInteractions(jdbc,users,audit);
 }
 @Test void stalePublicProfileDoesNotCreateAuditOrOverwriteCurrentDraft() {
  var jdbc=mock(NamedParameterJdbcTemplate.class); var access=mock(AcademicAccess.class); var users=mock(UserRepository.class); var audit=mock(AuditService.class); var service=new PublicLeadershipService(jdbc,access,users,audit); var actor=UserPrincipal.builder().id(10L).build();
  when(access.global(actor,"principal")).thenReturn(true); when(users.findForUpdate(10L)).thenReturn(Optional.of(User.builder().id(10L).build()));
  when(jdbc.query(anyString(),anyMap(),ArgumentMatchers.<RowMapper<PublicLeadershipService.Profile>>any())).thenReturn(List.of(new PublicLeadershipService.Profile("Current","BGH",null,null,null,false,2)));
  var error=assertThrows(AppException.class,() -> service.save(new PublicLeadershipService.Profile("Old","BGH",null,null,null,true,1),actor));
  assertEquals(409,error.getStatus().value()); verifyNoInteractions(audit);
 }
}
