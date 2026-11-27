package vn.edu.thptphanvanhon.backend.modules.grading;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.*;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.ChangeInput;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.core.storage.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.math.BigDecimal;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ScoreEvidenceTest {
 @Mock AssessmentRepository assessments; @Mock ScoreRepository scores; @Mock ScoreChangeRequestRepository requests;
 @Mock ClassEntityRepository classes; @Mock TermRepository terms; @Mock SubjectRepository subjects; @Mock EnrollmentRepository enrollments;
 @Mock AcademicAccess access; @Mock AuditService audit; @Mock OutboxService outbox; @Mock StoredFileRepository files;
 @InjectMocks GradeService service;
 final UserPrincipal actor=UserPrincipal.builder().id(10L).build();
 @Test void foreignOrPublicFileCannotBeAttachedToScoreChange() {
  var a=Assessment.builder().id(1L).published(true).schoolClass(vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity.builder().id(2L).build()).subject(vn.edu.thptphanvanhon.backend.modules.academic.entity.Subject.builder().id("TOAN").build()).term(vn.edu.thptphanvanhon.backend.modules.academic.entity.Term.builder().id(3L).build()).build();
  var score=Score.builder().id(4L).assessment(a).value(new BigDecimal("8.0")).build();
  when(scores.findById(4L)).thenReturn(Optional.of(score)); when(assessments.findForUpdate(1L)).thenReturn(Optional.of(a));
  var id=UUID.randomUUID(); var file=StoredFile.builder().id(id).uploadedBy("99").contentType("image/png").build(); when(files.findById(id)).thenReturn(Optional.of(file));
  var input=new ChangeInput(4L,0,new BigDecimal("9"),"Đối soát",id);
  assertThrows(AppException.class,() -> service.requestChange(input,actor));
  file.setUploadedBy("10"); file.setPublic(true); assertThrows(AppException.class,() -> service.requestChange(input,actor));
  verify(requests,never()).saveAndFlush(any()); verifyNoInteractions(outbox);
 }
 @Test void onlySchoolReviewerGetsAdditionalEvidenceAccess() {
  var id=UUID.randomUUID(); assertFalse(service.canDownloadEvidence(id,actor)); verifyNoInteractions(requests);
  when(access.schoolReader(actor)).thenReturn(true); when(requests.existsByEvidenceFileId(id)).thenReturn(true);
  assertTrue(service.canDownloadEvidence(id,actor));
 }
}
