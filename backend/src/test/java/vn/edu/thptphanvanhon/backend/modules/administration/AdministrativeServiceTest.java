package vn.edu.thptphanvanhon.backend.modules.administration;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.administration.service.AdministrativeService;
import vn.edu.thptphanvanhon.backend.modules.administration.repository.*;
import vn.edu.thptphanvanhon.backend.modules.administration.entity.AdministrativeRequest;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.core.security.*;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
@ExtendWith(MockitoExtension.class)
class AdministrativeServiceTest {
    @Test void appointmentAllowsClearingAndUnchangedPastDateButRejectsBackdating() {
        var today=java.time.LocalDate.of(2026,11,12); var sent=today.minusDays(5); var past=today.minusDays(1);
        assertDoesNotThrow(() -> AdministrativeService.appointment(null,today.plusDays(3),sent,today));
        assertDoesNotThrow(() -> AdministrativeService.appointment(past,past,sent,today));
        assertDoesNotThrow(() -> AdministrativeService.appointment(past,null,sent,today));
        assertThrows(AppException.class,() -> AdministrativeService.appointment(null,past,sent,today));
        assertThrows(AppException.class,() -> AdministrativeService.appointment(past,sent.minusDays(1),sent,today));
    }
    @Mock AdministrativeRequestRepository requests; @Mock RequestMessageRepository messages; @Mock StoredFileRepository files;
    @Mock UserRepository users; @Mock AcademicAccess access; @Mock AuditService audit; @Mock OutboxService outbox;
    @InjectMocks AdministrativeService service;
    @Test void missingOrGuessableCodeNeverCallsAListingQuery() {
        for(String value:Arrays.asList(null,"","HS-123456","HS-0001")) assertThrows(AppException.class,() -> service.lookup(value));
        verifyNoInteractions(requests);
    }
    @Test void codesUse192RandomBitsAndAreStoredOnlyAsHash() {
        Set<String> codes=new HashSet<>(); for(int i=0;i<1000;i++) { String code=AdministrativeService.newCode(); assertTrue(code.matches("HS-[A-F0-9]{48}")); assertEquals(64,AdministrativeService.secretHash(code).length()); assertNotEquals(code,AdministrativeService.secretHash(code)); codes.add(code); } assertEquals(1000,codes.size());
    }
    @Test void receiptContainsOnlyOneRequestsStatusAndNoApplicantContact() {
        String code=AdministrativeService.newCode(); var r=AdministrativeRequest.builder().id(1L).fullName("Bí mật").phone("0900000000").email("private@example.org").procedureType("XIN_XAC_NHAN").note("Đang thẩm định").build();
        when(requests.findBySecretHash(AdministrativeService.secretHash(code))).thenReturn(Optional.of(r));
        var receipt=service.lookup(code); assertEquals("PENDING",receipt.status()); assertEquals(code,receipt.requestCode()); assertFalse(receipt.toString().contains("private@example.org")); assertFalse(receipt.toString().contains("0900000000"));
        verify(requests).findBySecretHash(AdministrativeService.secretHash(code)); verifyNoMoreInteractions(requests);
    }
    @Test void technicalAdminCannotListAdministrativePersonalData() {
        assertThrows(AppException.class,() -> service.list(null,1,20,UserPrincipal.builder().id(9L).build())); verifyNoInteractions(requests);
    }
    @Test void workflowRequiresReceptionBeforeCompletionAndCannotReopenFinalState() {
        assertFalse(AdministrativeService.transition("PENDING","APPROVED")); assertTrue(AdministrativeService.transition("PENDING","PROCESSING")); assertTrue(AdministrativeService.transition("PROCESSING","APPROVED")); assertFalse(AdministrativeService.transition("APPROVED","PENDING"));
    }
}
