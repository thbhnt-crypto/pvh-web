package vn.edu.thptphanvanhon.backend.modules.library;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService;
import vn.edu.thptphanvanhon.backend.modules.library.entity.Document;
import vn.edu.thptphanvanhon.backend.modules.library.entity.BorrowingRequest;
import vn.edu.thptphanvanhon.backend.modules.library.dto.LibraryDtos.BorrowReview;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.library.repository.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
@ExtendWith(MockitoExtension.class)
class LibraryServiceTest {
    @Mock DocumentRepository documents; @Mock DocumentRevisionRepository revisions; @Mock BorrowingRepository borrowings;
    @Mock StoredFileRepository files; @Mock AcademicAccess access; @Mock EnrollmentRepository enrollments; @Mock ClassEntityRepository classes;
    @Mock DepartmentRepository departments; @Mock DepartmentMemberRepository members; @Mock RoleRepository roles; @Mock UserRepository users; @Mock AuditService audit; @Mock OutboxService outbox;
    @InjectMocks LibraryService service;
    Document doc(String scope,String id) { return Document.builder().id(1L).status("PUBLISHED").revision(2).approvedRevision(2).publishedAt(Instant.now().minusSeconds(10)).rules(Set.of(new Document.AccessRule(scope,id))).build(); }
    @Test void anonymousCannotReadAuthenticatedOrRoleRestrictedDocument() {
        assertFalse(service.canRead(doc("AUTHENTICATED","*"),null)); assertFalse(service.canRead(doc("ROLE","teacher"),null)); assertTrue(service.canRead(doc("PUBLIC","*"),null));
    }
    @Test void draftAndExpiredAndOldRevisionNeverReadableEvenWithPublicRule() {
        var d=doc("PUBLIC","*"); d.setStatus("DRAFT"); assertFalse(service.canRead(d,null)); d.setStatus("PUBLISHED"); d.setApprovedRevision(1); assertFalse(service.canRead(d,null)); d.setApprovedRevision(2); d.setExpiresAt(Instant.now().minusSeconds(1)); assertFalse(service.canRead(d,null));
    }
    @Test void technicalAdminDoesNotAutomaticallyReadClassDocument() {
        var p=UserPrincipal.builder().id(10L).build(); when(access.personalStudents(p)).thenReturn(Set.of()); when(access.readableClasses(p,null)).thenReturn(Set.of());
        assertFalse(service.canRead(doc("CLASS","99"),p));
    }
    @Test void downloadChecksCurrentPermissionAndApproval() {
        var file=UUID.randomUUID(); var d=doc("PUBLIC","*"); when(documents.findByFileId(file)).thenReturn(List.of(d));
        assertTrue(service.canDownload(file,null)); d.setStatus("WITHDRAWN"); assertFalse(service.canDownload(file,null));
    }
    @Test void borrowingCannotSkipApprovalOrReopenReturnedLoan() {
        assertTrue(LibraryService.borrowTransition("PENDING","APPROVED")); assertFalse(LibraryService.borrowTransition("PENDING","BORROWED")); assertTrue(LibraryService.borrowTransition("BORROWED","RETURNED")); assertFalse(LibraryService.borrowTransition("RETURNED","BORROWED")); assertFalse(LibraryService.borrowTransition("BORROWED","CANCELLED"));
    }
    @Test void publicDocumentDoesNotExposeEditorialNotes() {
        var d=doc("PUBLIC","*"); d.setReviewNotes("Ghi chú nội bộ"); when(documents.findById(1L)).thenReturn(Optional.of(d));
        assertNull(service.read(1L,null).reviewNotes());
    }
    @Test void returningBookPreservesRecordedDueDate() {
        var p=UserPrincipal.builder().id(10L).build(); var due=LocalDate.now().minusDays(2);
        var b=BorrowingRequest.builder().id(3L).documentId(1L).requesterId(20L).status("BORROWED").dueDate(due).build();
        when(access.global(p,"principal","thu_thu")).thenReturn(true); when(borrowings.findForUpdate(3L)).thenReturn(Optional.of(b));
        when(documents.findById(1L)).thenReturn(Optional.of(doc("PUBLIC","*"))); when(users.findById(20L)).thenReturn(Optional.of(User.builder().id(20L).fullName("Người mượn").build()));
        assertEquals(due,service.reviewBorrow(3L,new BorrowReview(0,"RETURNED","Đã nhận sách",null),p).dueDate());
        assertEquals("RETURNED",b.getStatus());
    }
    @Test void handingOverBookReusesApprovedDueDate() {
        var p=UserPrincipal.builder().id(10L).build(); var due=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(7); var d=doc("PUBLIC","*");
        var b=BorrowingRequest.builder().id(3L).documentId(1L).requesterId(20L).status("APPROVED").dueDate(due).build();
        when(access.global(p,"principal","thu_thu")).thenReturn(true); when(borrowings.findForUpdate(3L)).thenReturn(Optional.of(b));
        when(documents.findForUpdate(1L)).thenReturn(Optional.of(d)); when(documents.findById(1L)).thenReturn(Optional.of(d));
        when(users.findById(20L)).thenReturn(Optional.of(User.builder().id(20L).fullName("Người mượn").build()));
        assertEquals(due,service.reviewBorrow(3L,new BorrowReview(0,"BORROWED","Đã giao sách",null),p).dueDate());
        assertEquals("BORROWED",b.getStatus());
    }
    @Test void withdrawnDocumentCannotBeHandedOver() {
        var p=UserPrincipal.builder().id(10L).build(); var d=doc("PUBLIC","*"); d.setStatus("WITHDRAWN");
        var b=BorrowingRequest.builder().id(3L).documentId(1L).requesterId(20L).status("APPROVED").build();
        when(access.global(p,"principal","thu_thu")).thenReturn(true); when(borrowings.findForUpdate(3L)).thenReturn(Optional.of(b)); when(documents.findForUpdate(1L)).thenReturn(Optional.of(d));
        assertThrows(AppException.class,() -> service.reviewBorrow(3L,new BorrowReview(0,"BORROWED","Đã giao sách",LocalDate.now().plusDays(7)),p));
        assertEquals("APPROVED",b.getStatus()); verify(borrowings,never()).saveAndFlush(any());
    }
}
