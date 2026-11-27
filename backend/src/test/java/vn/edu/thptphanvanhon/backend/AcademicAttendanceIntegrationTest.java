package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.modules.academic.service.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicYearDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.ClassDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.StudentRepository;
import vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService;
import vn.edu.thptphanvanhon.backend.modules.attendance.dto.AttendanceDtos.*;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.time.LocalDate;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;

/** Pending real PostgreSQL gate. No in-memory database or mocked repository substitutes. */
@EnabledIfSystemProperty(named="liveIntegration",matches="true")
@SpringBootTest
class AcademicAttendanceIntegrationTest extends AbstractIntegrationTest {
    @Autowired AcademicService academics;
    @Autowired StudentCsvService csv;
    @Autowired StudentRepository students;
    @Autowired AttendanceService attendance;
    UserPrincipal actor=UserPrincipal.builder().id(7000L).grants(List.of(new GrantDto("principal","GLOBAL","*"))).build();
    String key() { return UUID.randomUUID().toString().replace("-","").substring(0,8); }
    ClassDto schoolClass() {
        var year=academics.createYear(new CreateAcademicYearRequest("T-"+key(),LocalDate.now().minusMonths(1),LocalDate.now().plusMonths(8),false),actor);
        return academics.saveClass(null,new CreateClassRequest(year.getId(),"10-"+key(),10,null,null),actor);
    }
    @Test @Transactional @Timeout(300)
    void validatesAndApplies500StudentsWithoutPartialInvalidImport() {
        var target=schoolClass(); String prefix="CSV"+key(); long before=students.count();
        var content=new StringBuilder("studentCode,fullName,dateOfBirth,gender,email,identityNumber\r\n");
        for(int i=0;i<500;i++) content.append(prefix).append(i).append(",Học sinh ").append(i).append(",2009-01-01,NAM,,\r\n");
        var file=new MockMultipartFile("file","students.csv","text/csv",content.toString().getBytes(StandardCharsets.UTF_8));
        var validation=csv.importCsv(file,target.getAcademicYearId(),target.getId(),"validate",actor);
        assertTrue(validation.valid()); assertEquals(500,validation.acceptedRows()); assertEquals(before,students.count());
        var invalid=new MockMultipartFile("file","bad.csv","text/csv",content.toString().replaceFirst("2009-01-01","bad-date").getBytes(StandardCharsets.UTF_8));
        assertFalse(csv.importCsv(invalid,target.getAcademicYearId(),target.getId(),"apply",actor).valid()); assertEquals(before,students.count());
        assertEquals(500,csv.importCsv(file,target.getAcademicYearId(),target.getId(),"apply",actor).importedCount()); assertEquals(before+500,students.count());
    }
    @Test @Timeout(60)
    void tenConcurrentWritersAllowOneVersionWinnerWithoutLostUpdates() throws Exception {
        // Fixture commits before the writers start; each service call owns its real transaction.
        var target=schoolClass(); String code="C"+key();
        var student=academics.createStudent(new StudentInput(code,"Concurrent student",LocalDate.of(2009,1,1),"NAM","Kinh",null,null,2026,null,target.getAcademicYearId(),target.getId(),null),actor);
        var session=attendance.createSession(new SessionInput(target.getId(),LocalDate.now(),"MORNING"),actor);
        var entry=session.records().getFirst(); var barrier=new CyclicBarrier(10); var pool=Executors.newFixedThreadPool(10);
        var won=new AtomicInteger(); var conflicts=new AtomicInteger(); List<Future<?>> results=new ArrayList<>();
        try {
            for(int i=0;i<10;i++) results.add(pool.submit(() -> {
                try { barrier.await(10,TimeUnit.SECONDS); attendance.saveBatch(session.id(),new BatchInput(session.version(),List.of(new RecordInput(student.id(),"PRESENT",null,entry.version()))),actor); won.incrementAndGet(); }
                catch(AppException e) { if(e.getStatus().value()==409) conflicts.incrementAndGet(); else throw e; }
                catch(org.springframework.orm.ObjectOptimisticLockingFailureException e) { conflicts.incrementAndGet(); }
                catch(InterruptedException e) { Thread.currentThread().interrupt(); throw new RuntimeException(e); }
                catch(Exception e) { throw new RuntimeException(e); }
            }));
            for(var result:results) result.get(40,TimeUnit.SECONDS);
            assertEquals(1,won.get()); assertEquals(9,conflicts.get());
            var actual=attendance.session(session.id(),actor); assertEquals(session.version()+1,actual.version()); assertEquals("PRESENT",actual.records().getFirst().status());
        } finally { pool.shutdownNow(); }
    }
}
