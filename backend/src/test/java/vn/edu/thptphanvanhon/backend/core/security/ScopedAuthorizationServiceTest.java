package vn.edu.thptphanvanhon.backend.core.security;

import org.junit.jupiter.api.Test;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import static org.mockito.Mockito.*;

class ScopedAuthorizationServiceTest {
    @Test void delegatesToResourceScopePolicy() {
        var access = mock(AcademicAccess.class);
        var principal = UserPrincipal.builder().id(10L).build();
        var auth = new UsernamePasswordAuthenticationToken(principal, null, java.util.List.of());
        when(access.principal(auth)).thenReturn(principal);
        new ScopedAuthorizationService(access).assertCanAccessStudentRecord(auth, 100L);
        verify(access).readStudent(principal, 100L, null);
    }
}
