package vn.edu.thptphanvanhon.backend.core.seed;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

/** Synthetic fixtures only. Re-running never restores passwords, grants or revoked links. */
@Slf4j @Component @Profile("demo")
@ConditionalOnProperty(name="app.demo.seed-enabled",havingValue="true")
@RequiredArgsConstructor
public class DemoDataSeeder implements ApplicationRunner {
 private final JdbcTemplate jdbc;
 private final PasswordEncoder passwords;
 private static final String MAIL_DOMAIN="@demo.example.test";

 @Override @Transactional public void run(ApplicationArguments args) {
  // Refuse a mixed identity baseline before creating any known-password privileged account.
  for(String name:List.of("admin","principal","gv_chunhiem","gv_bomon","student","guardian")) {
   var rows=identity(name);
   if(!rows.isEmpty()&&!synthetic(rows.getFirst(),name)) {
    log.warn("Demo seed skipped: reserved identity is not synthetic."); return;
   }
  }
  Set<Long> created=new HashSet<>(); Map<String,Long> ids=new HashMap<>();
  departments();
  ids.put("admin",user("admin","Admin@123456","admin",created));
  ids.put("principal",user("principal","Principal@123","principal",created));
  for(String name:List.of("giao_vu","giam_thi","van_phong","thu_thu","doan_truong")) ids.put(name,user(name,"Staff@123",name,created));
  for(String name:List.of("gv_chunhiem","gv_bomon","gv_van","gv_lop_khac")) ids.put(name,user(name,"Teacher@123","teacher",created));
  ids.put("gv_to_toan",user("gv_to_toan","Teacher@123","",created));
  ids.put("student",user("student","Student@123","student",created));
  ids.put("student_other",user("student_other","Student@123","student",created));
  for(int i=2;i<=40;i++) { String name=String.format(Locale.ROOT,"demo_student_%02d",i); ids.put(name,user(name,"Student@123","student",created)); }
  for(String name:List.of("guardian","guardian_other","guardian_pending","guardian_rejected")) {
   Long id=user(name,"Guardian@123","guardian",created); ids.put(name,id);
   if(id!=null) jdbc.update("insert into guardians(user_id,relationship,occupation,address) values (?,'OTHER','Synthetic demo','Synthetic demo') on conflict(user_id) do nothing",id);
  }
  if(List.of("principal","gv_chunhiem","gv_bomon","student","guardian").stream().anyMatch(n -> ids.get(n)==null)) {
   log.warn("Academic demo fixtures skipped: a required synthetic identity is unavailable."); return;
  }
  Long year=upsertId("insert into academic_years(name,start_date,end_date,is_current) values ('DEMO 2026–2027','2026-09-01','2027-05-31',not exists(select 1 from academic_years where is_current)) on conflict(name) do nothing returning id","select id from academic_years where name='DEMO 2026–2027'");
  Long term=upsertId("insert into terms(academic_year_id,name,term_number,start_date,end_date,is_current) values (?,'DEMO HK1',1,'2026-09-01','2027-01-15',not exists(select 1 from terms where is_current)) on conflict(academic_year_id,term_number) do nothing returning id","select id from terms where academic_year_id=? and term_number=1",year);
  Long first=classroom(year,"DEMO-12A1",ids.get("gv_chunhiem"));
  Long second=classroom(year,"DEMO-12A2",ids.get("gv_lop_khac"));
  newGrant(ids.get("gv_chunhiem"),"gv_chunhiem","CLASS",first.toString(),created);
  newGrant(ids.get("gv_lop_khac"),"gv_chunhiem","CLASS",second.toString(),created);
  newGrant(ids.get("gv_bomon"),"gv_bomon","SUBJECT","TOAN",created);
  newGrant(ids.get("gv_van"),"gv_bomon","SUBJECT","VAN",created);
  newGrant(ids.get("gv_to_toan"),"teacher","DEPARTMENT","TO_TOAN_TIN",created);
  student(ids.get("student"),"DEMO-HS-001",first,year);
  for(int i=2;i<=40;i++) student(ids.get(String.format(Locale.ROOT,"demo_student_%02d",i)),String.format(Locale.ROOT,"DEMO-HS-%03d",i),first,year);
  student(ids.get("student_other"),"DEMO-HS-OTHER",second,year);
  assignment(year,term,first,"TOAN",ids.get("gv_bomon"));
  assignment(year,term,first,"VAN",ids.get("gv_van"));
  assignment(year,term,second,"TOAN",ids.get("gv_lop_khac"));
  assignment(year,term,first,"TIN_HOC",ids.get("gv_to_toan"));
  for(Long classroom:List.of(first,second)) jdbc.update("update classes set student_count=(select count(*) from enrollments where class_id=? and status='STUDYING') where id=?",classroom,classroom);
  link(ids.get("guardian"),ids.get("student"),"VERIFIED",ids.get("principal"));
  link(ids.get("guardian_other"),ids.get("student_other"),"VERIFIED",ids.get("principal"));
  link(ids.get("guardian_pending"),ids.get("student"),"PENDING",ids.get("principal"));
  link(ids.get("guardian_rejected"),ids.get("student"),"REJECTED",ids.get("principal"));
  branch(first,ids.get("demo_student_02"),created);
  branch(second,ids.get("student_other"),created);
  Map<String,String> staff=Map.of("principal","BGH","giao_vu","GIAO_VU","giam_thi","GIAM_THI","van_phong","VAN_PHONG","thu_thu","THU_VIEN","doan_truong","DOAN_TRUONG","gv_bomon","TO_TOAN_TIN","gv_van","TO_VAN","gv_to_toan","TO_TOAN_TIN");
  staff.forEach((name,dept) -> { Long id=ids.get(name); if(id!=null&&created.contains(id)) {
   jdbc.update("insert into department_members(department_id,user_id,role_in_dept) values (?,?,?) on conflict do nothing",dept,id,name.equals("principal")?"HEAD":"MEMBER");
   if(name.equals("principal")) jdbc.update("update departments set leader_id=? where id='BGH' and leader_id is null",id);
  } });
  log.info("Synthetic demo seed checked: two classes, 40 Quiz learners, staff and guardian scopes.");
 }

 private List<Map<String,Object>> identity(String name) { return jdbc.queryForList("select id,username,email,full_name from users where lower(username)=lower(?)",name); }
 private boolean synthetic(Map<String,Object> row,String name) {
  return (name+"@demo.invalid").equals(row.get("email"))&&("DEMO — "+name).equals(row.get("full_name"))
    || (name+MAIL_DOMAIN).equals(row.get("email"))&&("DEMO — "+name).equals(row.get("full_name"));
 }
 private Long user(String name,String password,String role,Set<Long> created) {
  var rows=identity(name);
  if(!rows.isEmpty()) {
   var row=rows.getFirst(); if(!synthetic(row,name)) return null;
   Long id=((Number)row.get("id")).longValue();
   if((name+"@demo.invalid").equals(row.get("email")) && jdbc.queryForObject("select count(*) from users where lower(email)=lower(?) and id<>?",Integer.class,name+MAIL_DOMAIN,id)==0)
    jdbc.update("update users set email=? where id=?",name+MAIL_DOMAIN,id);
   return id;
  }
  if(jdbc.queryForObject("select count(*) from users where lower(email)=lower(?)",Integer.class,name+MAIL_DOMAIN)>0) return null;
  var inserted=jdbc.queryForList("insert into users(username,email,password_hash,full_name,code) values (?,?,?,?,?) on conflict do nothing returning id",name,name+MAIL_DOMAIN,passwords.encode(password),"DEMO — "+name,"DEMO-U-"+name);
  if(inserted.isEmpty()) return null;
  Long id=((Number)inserted.getFirst().get("id")).longValue(); created.add(id);
  newGrant(id,role,"GLOBAL","*",created); return id;
 }
 private void newGrant(Long user,String role,String type,String scope,Set<Long> created) {
  if(user!=null&&!role.isBlank()&&created.contains(user)) jdbc.update("insert into user_role_scopes(user_id,role_id,scope_type,scope_id) values (?,?,?,?) on conflict do nothing",user,role,type,scope);
 }
 private Long upsertId(String insert,String select,Object... args) {
  var inserted=jdbc.queryForList(insert,args);
  return inserted.isEmpty()?jdbc.queryForObject(select,Long.class,args):((Number)inserted.getFirst().get("id")).longValue();
 }
 private Long classroom(Long year,String name,Long teacher) {
  jdbc.update("insert into classes(academic_year_id,name,grade_level,homeroom_teacher_id,room_number) values (?,?,12,?,'DEMO') on conflict(academic_year_id,name) do nothing",year,name,teacher);
  return jdbc.queryForObject("select id from classes where academic_year_id=? and name=?",Long.class,year,name);
 }
 private void student(Long user,String code,Long classroom,Long year) {
  if(user==null) return;
  jdbc.update("insert into students(id,student_code,date_of_birth,gender,enrollment_year) values (?,?,'2009-01-01','NAM',2024) on conflict do nothing",user,code);
  jdbc.update("insert into enrollments(student_id,class_id,academic_year_id) select id,?,? from students where id=? on conflict(student_id,academic_year_id) do nothing",classroom,year,user);
 }
 private void assignment(Long year,Long term,Long classroom,String subject,Long teacher) {
  if(teacher!=null) jdbc.update("insert into teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) values (?,?,?,?,?) on conflict do nothing",year,term,classroom,subject,teacher);
 }
 private void link(Long guardian,Long student,String status,Long reviewer) {
  if(guardian==null||student==null) return;
  jdbc.update("insert into guardian_student_links(guardian_id,student_id,status,relationship,verified_by,verified_at,verification_notes) select id,?,?,'OTHER',case when ?='VERIFIED' then ? else null end,case when ?='VERIFIED' then current_timestamp else null end,'Synthetic demo fixture' from guardians where user_id=? on conflict(guardian_id,student_id) do nothing",student,status,status,reviewer,status,guardian);
 }
 private void branch(Long classroom,Long secretary,Set<Long> created) {
  if(secretary==null) return;
  jdbc.update("insert into youth_branches(class_id,secretary_id,rating) values (?,?,'DEMO') on conflict(class_id) do nothing",classroom,secretary);
  newGrant(secretary,"doan_truong","CLASS",classroom.toString(),created);
  jdbc.update("insert into youth_members(student_id,branch_id,card_code,joined_date,status) select e.student_id,b.id,'DEMO-YOUTH-'||e.student_id,'2026-09-01','ACTIVE' from enrollments e join youth_branches b on b.class_id=e.class_id where e.class_id=? and e.status='STUDYING' and exists(select 1 from users u where u.id=e.student_id and u.email like '%@demo.example.test' and u.full_name like 'DEMO — %') on conflict do nothing",classroom);
 }
 private void departments() {
  for(var entry:Map.of("BGH","Ban Giám Hiệu","GIAO_VU","Phòng Giáo Vụ","GIAM_THI","Tổ Giám Thị","VAN_PHONG","Văn Phòng","THU_VIEN","Thư Viện","DOAN_TRUONG","Đoàn Trường").entrySet())
   jdbc.update("insert into departments(id,code,name,type) values (?,?,?,'ADMINISTRATIVE') on conflict(id) do nothing",entry.getKey(),entry.getKey(),entry.getValue());
 }
}
