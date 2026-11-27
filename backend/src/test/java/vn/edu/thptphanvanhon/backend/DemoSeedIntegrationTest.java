package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.seed.DemoDataSeeder;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MailQueue;
import java.time.Duration;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfSystemProperty(named="liveIntegration",matches="true")
@SpringBootTest @Transactional
class DemoSeedIntegrationTest extends AbstractIntegrationTest {
 @Autowired JdbcTemplate jdbc;
 @Autowired PasswordEncoder passwords;
 @Autowired UserRepository users;
 @Autowired AcademicAccess access;
 @Autowired MailQueue mail;
 @jakarta.persistence.PersistenceContext jakarta.persistence.EntityManager entities;
 void seed() { new DemoDataSeeder(jdbc,passwords).run(null); }
 Long id(String name) { return jdbc.queryForObject("select id from users where username=?",Long.class,name); }
 UserPrincipal actor(String name) { return UserPrincipal.create(users.findByUsername(name).orElseThrow()); }
 Long year() { return jdbc.queryForObject("select id from academic_years where name='DEMO 2026–2027'",Long.class); }
 Long classroom(String name) { return jdbc.queryForObject("select id from classes where academic_year_id=? and name=?",Long.class,year(),name); }
 Map<String,Long> counts() {
  Map<String,Long> result=new HashMap<>();
  for(String table:List.of("users","user_role_scopes","departments","department_members","academic_years","terms","classes","students","enrollments","teaching_assignments","guardians","guardian_student_links","youth_branches","youth_members")) result.put(table,jdbc.queryForObject("select count(*) from "+table,Long.class));
  return result;
 }

 @Test void twoRunsPreserveFixtureIdsCountsPasswordsAndRevokedGrants() {
  seed(); var first=counts(); Long teacher=id("gv_chunhiem"); Long student=id("student");
  assertEquals(40,jdbc.queryForObject("select count(*) from enrollments where class_id=? and status='STUDYING'",Integer.class,classroom("DEMO-12A1")));
  assertEquals(1,jdbc.queryForObject("select count(*) from enrollments where class_id=? and status='STUDYING'",Integer.class,classroom("DEMO-12A2")));
  assertEquals(2,jdbc.queryForObject("select count(*) from youth_branches b join classes c on c.id=b.class_id where c.academic_year_id=?",Integer.class,year()));
  assertEquals(41,jdbc.queryForObject("select count(*) from youth_members m join youth_branches b on b.id=m.branch_id join classes c on c.id=b.class_id where c.academic_year_id=?",Integer.class,year()));
  seed(); assertEquals(first,counts()); assertEquals(teacher,id("gv_chunhiem")); assertEquals(student,id("student"));
  jdbc.update("update users set password_hash='changed-by-user',status='DISABLED' where id=?",teacher);
  jdbc.update("delete from user_role_scopes where user_id=?",teacher);
  jdbc.update("update guardian_student_links set status='REJECTED' where student_id=? and guardian_id=(select id from guardians where user_id=?)",student,id("guardian"));
  var revoked=counts(); seed();
  assertEquals(revoked,counts());
  assertEquals("changed-by-user",jdbc.queryForObject("select password_hash from users where id=?",String.class,teacher));
  assertEquals("DISABLED",jdbc.queryForObject("select status from users where id=?",String.class,teacher));
  assertEquals("REJECTED",jdbc.queryForObject("select status from guardian_student_links where student_id=? and guardian_id=(select id from guardians where user_id=?)",String.class,student,id("guardian")));
 }

 @Test void personasRespectClassSubjectGuardianAndTechnicalAdminBoundaries() {
  seed(); Long year=year(),first=classroom("DEMO-12A1"),second=classroom("DEMO-12A2");
  Long term=jdbc.queryForObject("select id from terms where academic_year_id=? and term_number=1",Long.class,year);
  access.attendanceClass(actor("gv_chunhiem"),first);
  assertThrows(AppException.class,() -> access.attendanceClass(actor("gv_chunhiem"),second));
  access.teachSubject(actor("gv_bomon"),first,"TOAN",term);
  assertThrows(AppException.class,() -> access.teachSubject(actor("gv_bomon"),first,"VAN",term));
  access.teachSubject(actor("gv_van"),first,"VAN",term);
  access.teachSubject(actor("gv_to_toan"),first,"TIN_HOC",term);
  assertThrows(AppException.class,() -> access.teachSubject(actor("gv_to_toan"),first,"VAN",term));
  assertFalse(access.global(actor("gv_to_toan"),"teacher"));
  access.readStudent(actor("guardian"),id("student"),year);
  for(String name:List.of("guardian_other","guardian_pending","guardian_rejected","admin")) assertThrows(AppException.class,() -> access.readStudent(actor(name),id("student"),year),name);
  access.readStudent(actor("guardian_other"),id("student_other"),year);
  for(String name:List.of("giao_vu","giam_thi","van_phong","thu_thu","doan_truong")) assertTrue(access.global(actor(name),name));
  assertFalse(access.global(actor("demo_student_02"),"doan_truong"));
  assertTrue(actor("demo_student_02").getGrants().stream().anyMatch(g -> g.getRoleId().equals("doan_truong")&&g.getScopeType().equals("CLASS")&&g.getScopeId().equals(first.toString())));
  String email=users.findByUsername("guardian").orElseThrow().getEmail();
  mail.enqueue(email,"Synthetic seed mail","Synthetic fixture only",Duration.ofMinutes(5));
  entities.flush();
  assertEquals(1,jdbc.queryForObject("select count(*) from mail_deliveries where recipient=? and subject='Synthetic seed mail'",Integer.class,email));
 }

 @Test void reservedRealIdentityPreventsAllKnownPasswordSeeding() {
  jdbc.update("insert into users(username,email,password_hash,full_name) values ('admin','existing-admin@example.test','keep-hash','Existing operator')");
  var before=counts(); seed(); assertEquals(before,counts());
  assertEquals("keep-hash",jdbc.queryForObject("select password_hash from users where username='admin'",String.class));
 }

 @Test void oldSyntheticEmailCanUpgradeWithoutChangingCredentialsOrGrants() {
  jdbc.update("insert into users(username,email,password_hash,full_name,status) values ('student','student@demo.invalid','keep-hash','DEMO — student','DISABLED')");
  seed();
  assertEquals("student@demo.example.test",jdbc.queryForObject("select email from users where username='student'",String.class));
  assertEquals("keep-hash",jdbc.queryForObject("select password_hash from users where username='student'",String.class));
  assertEquals("DISABLED",jdbc.queryForObject("select status from users where username='student'",String.class));
  assertEquals(0,jdbc.queryForObject("select count(*) from user_role_scopes where user_id=?",Integer.class,id("student")));
 }
}
