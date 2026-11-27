package vn.edu.thptphanvanhon.backend.modules.content;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import vn.edu.thptphanvanhon.backend.modules.content.repository.*;
import vn.edu.thptphanvanhon.backend.modules.content.entity.*;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ContentServiceTest {
    @Mock ContentPostRepository posts;
    @Mock ContentCategoryRepository categories;
    @Mock ContentRevisionRepository revisions;
    @Mock ContentApprovalRepository approvals;
    @Mock GalleryRepository gallery;
    @Mock UserRepository users;
    @Mock StoredFileRepository files;
    @Mock AcademicAccess access;
    @Mock AuditService audit;
    @Mock OutboxService outbox;
    @InjectMocks ContentService service;
    final UserPrincipal actor=UserPrincipal.builder().id(10L).build();
    ContentPost post() { return ContentPost.builder().id(1L).authorId(10L).category(ContentCategory.builder().id("TIN_TUC").name("Tin tức").active(true).build()).channel("ARTICLE").title("Tin trường").slug("tin-truong").summary("Tóm tắt").content("Nội dung").revision(2).approvedRevision(2).status("PUBLISHED").publishedAt(Instant.now().minusSeconds(30)).build(); }
    @Test void publicRequiresCurrentApprovalActiveCategoryAndPastPublishTime() {
        var p=post(); assertTrue(ContentService.visible(p,Instant.now()));
        for(String status:List.of("DRAFT","IN_REVIEW","SCHEDULED","WITHDRAWN","REJECTED")) { p.setStatus(status); assertFalse(ContentService.visible(p,Instant.now())); }
        p.setStatus("PUBLISHED"); p.setApprovedRevision(1); assertFalse(ContentService.visible(p,Instant.now()));
        p.setApprovedRevision(2); p.setPublishedAt(Instant.now().plusSeconds(60)); assertFalse(ContentService.visible(p,Instant.now()));
        p.setPublishedAt(Instant.now().minusSeconds(30)); p.getCategory().setActive(false); assertFalse(ContentService.visible(p,Instant.now()));
    }
    @Test void scheduledPublisherEmitsOnlyOnePublicationEvenOnRepeatedScan() {
        var p=post(); p.setStatus("SCHEDULED"); p.setScheduledAt(Instant.now().minusSeconds(10));
        when(posts.lockDuePosts()).thenReturn(List.of(p));
        assertEquals(1,service.publishDue()); assertEquals(0,service.publishDue());
        verify(outbox,times(1)).publishEvent(eq("CONTENT_PUBLISHED"),eq("CONTENT_POST"),eq("1"),anyString());
    }
    @Test void changedRevisionCancelsScheduledPublication() {
        var p=post(); p.setStatus("SCHEDULED"); p.setScheduledAt(Instant.now().minusSeconds(10)); p.setRevision(3);
        when(posts.lockDuePosts()).thenReturn(List.of(p)); assertEquals(0,service.publishDue()); assertEquals("WITHDRAWN",p.getStatus()); assertNull(p.getApprovedRevision());
        verify(outbox,never()).publishEvent(eq("CONTENT_PUBLISHED"),anyString(),anyString(),anyString());
    }
    @Test void announcementPublicationBroadcastsOnceButArticleDoesNot() {
        var p=post(); p.setChannel("ANNOUNCEMENT"); p.setStatus("SCHEDULED"); p.setScheduledAt(Instant.now().minusSeconds(10));
        when(posts.lockDuePosts()).thenReturn(List.of(p));
        assertEquals(1,service.publishDue()); assertEquals(0,service.publishDue());
        verify(outbox,times(1)).publishEvent("ANNOUNCEMENT_PUBLISHED","CONTENT_POST","1","{\"revision\":2}");
        p.setChannel("ARTICLE"); p.setStatus("SCHEDULED"); assertEquals(1,service.publishDue());
        verify(outbox,times(1)).publishEvent(eq("ANNOUNCEMENT_PUBLISHED"),anyString(),anyString(),anyString());
    }
    @Test void withdrawalImmediatelyHidesReferencedPublicImage() {
        var p=post(); var image=UUID.randomUUID(); p.setImageFileId(image);
        when(posts.findByImageFileId(image)).thenReturn(List.of(p)); when(posts.findForUpdate(1L)).thenReturn(Optional.of(p));
        when(access.global(actor,"admin","principal","giao_vu","doan_truong","van_phong")).thenReturn(true);
        when(users.findById(10L)).thenReturn(Optional.of(User.builder().id(10L).fullName("Tác giả").build()));
        assertTrue(service.publicAsset(image)); service.withdraw(1L,new TransitionInput(0,"Thu hồi do sửa nội dung"),actor);
        assertFalse(service.publicAsset(image)); assertNull(p.getApprovedRevision());
    }
    @Test void publishedPostCannotBeEditedDirectly() {
        var p=post(); when(posts.findForUpdate(1L)).thenReturn(Optional.of(p));
        when(access.global(actor,"admin","principal","giao_vu","doan_truong","van_phong")).thenReturn(true);
        assertThrows(AppException.class,() -> service.save(1L,new PostInput("Tin","tin","Tóm tắt","Bài","TIN_TUC","ARTICLE",null,null,false,"NORMAL",0),actor));
        verifyNoInteractions(revisions);
    }
    @Test void javascriptSourceAndForeignVideoHostRejected() {
        assertThrows(AppException.class,() -> ContentService.sourceUrl("javascript:alert(1)"));
        assertThrows(AppException.class,() -> ContentService.sourceUrl("https://user:pass@example.org/x"));
    }
}
