package vn.edu.thptphanvanhon.backend.core.security;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

@Service
@RequiredArgsConstructor
public class ScopedAuthorizationService {
    private final AcademicAccess access;
    public void assertCanAccessStudentRecord(Authentication authentication, Long studentId) {
        access.readStudent(access.principal(authentication), studentId, null);
    }
}
