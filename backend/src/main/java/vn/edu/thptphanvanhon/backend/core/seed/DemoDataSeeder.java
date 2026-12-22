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

/** Initial school baseline seeder. Re-running never restores passwords, grants or revoked links. */
@Slf4j @Component @Profile("demo")
@ConditionalOnProperty(name="app.demo.seed-enabled",havingValue="true")
@RequiredArgsConstructor
public class DemoDataSeeder implements ApplicationRunner {
 private final JdbcTemplate jdbc;
 private final PasswordEncoder passwords;
 private static final String MAIL_DOMAIN="@thptphanvanhon.edu.vn";

 private static final Map<String,String> FULL_NAMES=Map.ofEntries(
  Map.entry("admin","Quản trị hệ thống"),
  Map.entry("principal","Nguyễn Văn Hùng"),
  Map.entry("giao_vu","Trần Thị Minh Hạnh"),
  Map.entry("giam_thi","Lê Quốc Bảo"),
  Map.entry("van_phong","Phạm Thị Thu Hà"),
  Map.entry("thu_thu","Võ Ngọc Lan"),
  Map.entry("doan_truong","Đặng Hoàng Nam"),
  Map.entry("gv_chunhiem","Nguyễn Thị Kim Dung"),
  Map.entry("gv_bomon","Trần Quốc Huy"),
  Map.entry("gv_van","Lê Thị Thanh Tâm"),
  Map.entry("gv_lop_khac","Phạm Văn Dũng"),
  Map.entry("gv_to_toan","Hoàng Minh Tuấn"),
  Map.entry("student","Nguyễn Gia Bảo"),
  Map.entry("student_other","Trần Minh Khôi"),
  Map.entry("guardian","Nguyễn Văn Thành"),
  Map.entry("guardian_other","Trần Thị Bích Ngọc"),
  Map.entry("guardian_pending","Lê Minh Hải"),
  Map.entry("guardian_rejected","Phạm Thị Hoa")
 );

 private static final Map<String,String> USER_CODES=Map.ofEntries(
  Map.entry("admin","QT-001"),
  Map.entry("principal","CB-BGH-01"),
  Map.entry("giao_vu","CB-GVU-01"),
  Map.entry("giam_thi","CB-GTH-01"),
  Map.entry("van_phong","CB-VPH-01"),
  Map.entry("thu_thu","CB-TVN-01"),
  Map.entry("doan_truong","CB-DTN-01"),
  Map.entry("gv_chunhiem","CB-GV-01"),
  Map.entry("gv_bomon","CB-GV-02"),
  Map.entry("gv_van","CB-GV-03"),
  Map.entry("gv_lop_khac","CB-GV-04"),
  Map.entry("gv_to_toan","CB-GV-05"),
  Map.entry("student","HS26-001"),
  Map.entry("student_other","HS26-041"),
  Map.entry("guardian","PH26-001"),
  Map.entry("guardian_other","PH26-002"),
  Map.entry("guardian_pending","PH26-003"),
  Map.entry("guardian_rejected","PH26-004")
 );

 private static final List<String> EXTRA_STUDENT_NAMES=List.of(
  "Lê Ngọc Anh","Phạm Minh Khoa","Hoàng Thảo Vy","Võ Đức Anh","Đặng Quỳnh Như",
  "Bùi Hoàng Phúc","Đỗ Minh Thư","Hồ Quốc Khánh","Ngô Thanh Trúc","Dương Gia Huy",
  "Lý Bảo Ngọc","Trương Tấn Phát","Huỳnh Phương Linh","Phan Nhật Hào","Vũ Mỹ Duyên",
  "Mai Trọng Nghĩa","Đinh Khánh Linh","Cao Tuấn Kiệt","Tạ Ngọc Hân","Lâm Hoàng Long",
  "Nguyễn Bảo Trâm","Trần Chí Thiện","Lê Thị Yến Nhi","Phạm Gia Thịnh","Hoàng Kim Ngân",
  "Võ Minh Trí","Đặng Phương Uyên","Bùi Duy Khang","Đỗ Hải Yến","Hồ Quang Vinh",
  "Ngô Gia Hân","Dương Khắc Việt","Lý Thúy Quỳnh","Trương Hữu Đạt","Huỳnh Lan Anh",
  "Phan Thành Đạt","Vũ Thảo Nguyên","Mai Anh Kiệt","Đinh Minh Châu"
 );

 @Override @Transactional public void run(ApplicationArguments args) {
  // Refuse a mixed identity baseline before creating any known-password privileged account.
  for(String name:List.of("admin","principal","gv_chunhiem","gv_bomon","student","guardian")) {
   var rows=identity(name);
   if(!rows.isEmpty()&&!synthetic(rows.getFirst(),name)) {
    log.warn("Baseline seed skipped: reserved identity is managed externally."); return;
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
  for(int i=2;i<=40;i++) { String name=String.format(Locale.ROOT,"hs26%03d",i); ids.put(name,user(name,"Student@123","student",created)); }
  for(String name:List.of("guardian","guardian_other","guardian_pending","guardian_rejected")) {
   Long id=user(name,"Guardian@123","guardian",created); ids.put(name,id);
   if(id!=null) jdbc.update("insert into guardians(user_id,relationship,occupation,address) values (?,'OTHER','Nhân viên văn phòng','Huyện Hóc Môn, TP. Hồ Chí Minh') on conflict(user_id) do nothing",id);
  }
  if(List.of("principal","gv_chunhiem","gv_bomon","student","guardian").stream().anyMatch(n -> ids.get(n)==null)) {
   log.warn("Academic baseline fixtures skipped: a required identity is unavailable."); return;
  }
  Long year=upsertId("insert into academic_years(name,start_date,end_date,is_current) values ('2026–2027','2026-09-01','2027-05-31',not exists(select 1 from academic_years where is_current)) on conflict(name) do nothing returning id","select id from academic_years where name='2026–2027'");
  Long term=upsertId("insert into terms(academic_year_id,name,term_number,start_date,end_date,is_current) values (?,'HK1 2026–2027',1,'2026-09-01','2027-01-15',not exists(select 1 from terms where is_current)) on conflict(academic_year_id,term_number) do nothing returning id","select id from terms where academic_year_id=? and term_number=1",year);
  Long first=classroom(year,"12A5","P.305",ids.get("gv_chunhiem"));
  Long second=classroom(year,"12A6","P.306",ids.get("gv_lop_khac"));
  newGrant(ids.get("gv_chunhiem"),"gv_chunhiem","CLASS",first.toString(),created);
  newGrant(ids.get("gv_lop_khac"),"gv_chunhiem","CLASS",second.toString(),created);
  newGrant(ids.get("gv_bomon"),"gv_bomon","SUBJECT","TOAN",created);
  newGrant(ids.get("gv_van"),"gv_bomon","SUBJECT","VAN",created);
  newGrant(ids.get("gv_to_toan"),"teacher","DEPARTMENT","TO_TOAN_TIN",created);
  student(ids.get("student"),"HS26-001",first,year);
  for(int i=2;i<=40;i++) student(ids.get(String.format(Locale.ROOT,"hs26%03d",i)),String.format(Locale.ROOT,"HS26-%03d",i),first,year);
  student(ids.get("student_other"),"HS26-041",second,year);
  assignment(year,term,first,"TOAN",ids.get("gv_bomon"));
  assignment(year,term,first,"VAN",ids.get("gv_van"));
  assignment(year,term,second,"TOAN",ids.get("gv_lop_khac"));
  assignment(year,term,first,"TIN_HOC",ids.get("gv_to_toan"));
  for(Long classroom:List.of(first,second)) jdbc.update("update classes set student_count=(select count(*) from enrollments where class_id=? and status='STUDYING') where id=?",classroom,classroom);
  link(ids.get("guardian"),ids.get("student"),"VERIFIED",ids.get("principal"));
  link(ids.get("guardian_other"),ids.get("student_other"),"VERIFIED",ids.get("principal"));
  link(ids.get("guardian_pending"),ids.get("student"),"PENDING",ids.get("principal"));
  link(ids.get("guardian_rejected"),ids.get("student"),"REJECTED",ids.get("principal"));
  branch(first,ids.get("hs26002"),created);
  branch(second,ids.get("student_other"),created);
  Map<String,String> staff=Map.of("principal","BGH","giao_vu","GIAO_VU","giam_thi","GIAM_THI","van_phong","VAN_PHONG","thu_thu","THU_VIEN","doan_truong","DOAN_TRUONG","gv_bomon","TO_TOAN_TIN","gv_van","TO_VAN","gv_to_toan","TO_TOAN_TIN");
  staff.forEach((name,dept) -> { Long id=ids.get(name); if(id!=null&&created.contains(id)) {
   jdbc.update("insert into department_members(department_id,user_id,role_in_dept) values (?,?,?) on conflict do nothing",dept,id,name.equals("principal")?"HEAD":"MEMBER");
   if(name.equals("principal")) jdbc.update("update departments set leader_id=? where id='BGH' and leader_id is null",id);
  } });
  log.info("School baseline seed checked: classes 12A5/12A6, staff, students and guardian scopes.");
 }

 private String fullNameFor(String name) {
  if(FULL_NAMES.containsKey(name)) return FULL_NAMES.get(name);
  if(name.startsWith("hs26") && name.length()==7) {
   int idx=Integer.parseInt(name.substring(4))-2;
   if(idx>=0 && idx<EXTRA_STUDENT_NAMES.size()) return EXTRA_STUDENT_NAMES.get(idx);
  }
  return name;
 }

 private String codeFor(String name) {
  if(USER_CODES.containsKey(name)) return USER_CODES.get(name);
  if(name.startsWith("hs26") && name.length()==7) return "HS26-"+name.substring(4);
  return "U-"+name.toUpperCase(Locale.ROOT);
 }

 private List<Map<String,Object>> identity(String name) { return jdbc.queryForList("select id,username,email,full_name from users where lower(username)=lower(?)",name); }
 private boolean synthetic(Map<String,Object> row,String name) {
  String email=Objects.toString(row.get("email"),"");
  String fullName=Objects.toString(row.get("full_name"),"");
  String expectedName=fullNameFor(name);
  return ((name+"@demo.invalid").equals(email) || (name+"@demo.example.test").equals(email)) && ("DEMO — "+name).equals(fullName)
    || (name+MAIL_DOMAIN).equals(email) && expectedName.equals(fullName);
 }
 private Long user(String name,String password,String role,Set<Long> created) {
  var rows=identity(name);
  if(!rows.isEmpty()) {
   var row=rows.getFirst(); if(!synthetic(row,name)) return null;
   Long id=((Number)row.get("id")).longValue();
   String email=Objects.toString(row.get("email"),"");
   if(((name+"@demo.invalid").equals(email) || (name+"@demo.example.test").equals(email))
     && jdbc.queryForObject("select count(*) from users where lower(email)=lower(?) and id<>?",Integer.class,name+MAIL_DOMAIN,id)==0)
    jdbc.update("update users set email=?,full_name=? where id=?",name+MAIL_DOMAIN,fullNameFor(name),id);
   return id;
  }
  if(jdbc.queryForObject("select count(*) from users where lower(email)=lower(?)",Integer.class,name+MAIL_DOMAIN)>0) return null;
  var inserted=jdbc.queryForList("insert into users(username,email,password_hash,full_name,code) values (?,?,?,?,?) on conflict do nothing returning id",name,name+MAIL_DOMAIN,passwords.encode(password),fullNameFor(name),codeFor(name));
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
 private Long classroom(Long year,String name,String room,Long teacher) {
  jdbc.update("insert into classes(academic_year_id,name,grade_level,homeroom_teacher_id,room_number) values (?,?,12,?,?) on conflict(academic_year_id,name) do nothing",year,name,teacher,room);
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
  jdbc.update("insert into guardian_student_links(guardian_id,student_id,status,relationship,verified_by,verified_at,verification_notes) select id,?,?,'OTHER',case when ?='VERIFIED' then ? else null end,case when ?='VERIFIED' then current_timestamp else null end,'Đã xác minh hồ sơ phụ huynh' from guardians where user_id=? on conflict(guardian_id,student_id) do nothing",student,status,status,reviewer,status,guardian);
 }
 private void branch(Long classroom,Long secretary,Set<Long> created) {
  if(secretary==null) return;
  jdbc.update("insert into youth_branches(class_id,secretary_id,rating) values (?,?,'Vững mạnh') on conflict(class_id) do nothing",classroom,secretary);
  newGrant(secretary,"doan_truong","CLASS",classroom.toString(),created);
  jdbc.update("insert into youth_members(student_id,branch_id,card_code,joined_date,status) select e.student_id,b.id,'DTN-2026-'||e.student_id,'2026-09-01','ACTIVE' from enrollments e join youth_branches b on b.class_id=e.class_id where e.class_id=? and e.status='STUDYING' and exists(select 1 from users u where u.id=e.student_id and u.email like '%@thptphanvanhon.edu.vn') on conflict do nothing",classroom);
 }
 private void departments() {
  for(var entry:Map.of("BGH","Ban Giám Hiệu","GIAO_VU","Phòng Giáo Vụ","GIAM_THI","Tổ Giám Thị","VAN_PHONG","Văn Phòng","THU_VIEN","Thư Viện","DOAN_TRUONG","Đoàn Trường").entrySet())
   jdbc.update("insert into departments(id,code,name,type) values (?,?,?,'ADMINISTRATIVE') on conflict(id) do nothing",entry.getKey(),entry.getKey(),entry.getValue());
 }
}
