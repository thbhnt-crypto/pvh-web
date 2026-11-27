package vn.edu.thptphanvanhon.backend.modules.attendance;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService;
import vn.edu.thptphanvanhon.backend.modules.attendance.entity.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.repository.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.dto.AttendanceDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import java.time.LocalDate;
import java.util.*;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

@ExtendWith(MockitoExtension.class)
class AttendanceServiceTest {
    @Mock AttendanceSessionRepository sessions;
    @Mock AttendanceRecordRepository records;
    @Mock AttendanceChangeRepository changes;
    @Mock LeaveRequestRepository leaves;
    @Mock LeaveReviewRepository reviews;
    @Mock ClassEntityRepository classes;
    @Mock EnrollmentRepository enrollments;
    @Mock StudentRepository students;
    @Mock StoredFileRepository files;
    @Mock AcademicAccess access;
    @Mock AuditService audit;
    @Mock OutboxService outbox;
    @InjectMocks AttendanceService service;
    UserPrincipal actor=UserPrincipal.builder().id(7L).build();
    AttendanceSession session;
    AttendanceRecord record;
    @BeforeEach void setup() {
        session=AttendanceSession.builder().id(1L).schoolClass(ClassEntity.builder().id(10L).name("10A1").build()).sessionDate(LocalDate.now()).sessionType("MORNING").version(2).build();
        record=AttendanceRecord.builder().id(20L).session(session).student(Student.builder().id(100L).studentCode("S100").user(User.builder().id(100L).fullName("An").build()).build()).status("PRESENT").version(3).build();
        session.getRecords().add(record);
    }
    @Test void staleSessionCannotWrite() {
        when(sessions.findById(1L)).thenReturn(Optional.of(session));
        var ex=assertThrows(AppException.class,() -> service.saveBatch(1L,new BatchInput(1,List.of(new RecordInput(100L,"LATE",null,3L))),actor));
        assertEquals(409,ex.getStatus().value()); assertEquals("PRESENT",record.getStatus()); verify(sessions,never()).saveAndFlush(any());
    }
    @Test void entireBatchIsValidatedBeforeAnyRecordIsMutated() {
        when(sessions.findById(1L)).thenReturn(Optional.of(session));
        assertThrows(AppException.class,() -> service.saveBatch(1L,new BatchInput(2,List.of(new RecordInput(100L,"LATE",null,3L),new RecordInput(999L,"LATE",null,0L))),actor));
        assertEquals("PRESENT",record.getStatus()); verify(sessions,never()).saveAndFlush(any());
    }
    @Test void lockedRegisterRejectsNormalBatchAndUnrecordedRosterCannotBeLocked() {
        when(sessions.findById(1L)).thenReturn(Optional.of(session)); session.setLocked(true);
        assertThrows(AppException.class,() -> service.saveBatch(1L,new BatchInput(2,List.of(new RecordInput(100L,"LATE",null,3L))),actor));
        session.setLocked(false); record.setStatus(null);
        assertThrows(AppException.class,() -> service.lock(1L,new VersionInput(2),actor));
        assertFalse(session.isLocked());
    }
    @Test void afterLockCorrectionRequiresReasonAndKeepsBeforeAfterActor() {
        session.setLocked(true); when(records.findById(20L)).thenReturn(Optional.of(record));
        assertThrows(AppException.class,() -> service.correct(20L,new CorrectionInput(3,"LATE"," "),actor));
        service.correct(20L,new CorrectionInput(3,"LATE","Bổ sung xác nhận"),actor);
        var captor=ArgumentCaptor.forClass(AttendanceChange.class); verify(changes).save(captor.capture());
        assertEquals("PRESENT",captor.getValue().getOldStatus()); assertEquals("LATE",captor.getValue().getNewStatus()); assertEquals(7L,captor.getValue().getActorId());
    }
}
