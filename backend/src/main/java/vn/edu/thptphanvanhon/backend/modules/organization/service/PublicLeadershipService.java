package vn.edu.thptphanvanhon.backend.modules.organization.service;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class PublicLeadershipService {
 private final NamedParameterJdbcTemplate jdbc; private final AcademicAccess access; private final UserRepository users; private final AuditService audit;
 public record Profile(@NotBlank @Size(max=128) String displayName,@NotBlank @Size(max=128) String title,
  @Email @Size(max=255) String publicEmail,@Pattern(regexp="[0-9+(). -]{0,32}") String publicPhone,@Size(max=1000) String officeHours,boolean published,@Min(0) long version) {}
 public record PublicProfile(String displayName,String title,String publicEmail,String publicPhone,String officeHours) {}
 private void manager(UserPrincipal p) { if(!access.global(p,"principal")) throw new AppException(HttpStatus.FORBIDDEN,"PUBLIC_PROFILE_FORBIDDEN","Chỉ BGH được cập nhật hồ sơ công vụ của chính mình"); }
 private static String clean(String value) { return value==null||value.isBlank()?null:value.trim(); }
 public Profile own(UserPrincipal p) {
  manager(p);
  return jdbc.query("select * from public_leadership_profiles where user_id=:id",Map.of("id",p.getId()),(r,i) -> new Profile(r.getString("display_name"),r.getString("title"),r.getString("public_email"),r.getString("public_phone"),r.getString("office_hours"),r.getBoolean("published"),r.getLong("version"))).stream().findFirst().orElseGet(() -> new Profile(Objects.toString(p.getFullName(),""),"",null,null,null,false,0));
 }
 @Transactional public Profile save(Profile input,UserPrincipal p) {
  manager(p); required(users.findForUpdate(p.getId())); var before=own(p);
  Map<String,Object> args=new HashMap<>(); args.put("id",p.getId()); args.put("name",input.displayName().trim()); args.put("title",input.title().trim()); args.put("email",clean(input.publicEmail())); args.put("phone",clean(input.publicPhone())); args.put("hours",clean(input.officeHours())); args.put("published",input.published()); args.put("version",input.version());
  int changed=input.version()==0?jdbc.update("insert into public_leadership_profiles(user_id,display_name,title,public_email,public_phone,office_hours,published) values (:id,:name,:title,:email,:phone,:hours,:published) on conflict(user_id) do nothing",args):jdbc.update("update public_leadership_profiles set display_name=:name,title=:title,public_email=:email,public_phone=:phone,office_hours=:hours,published=:published,version=version+1,updated_at=now() where user_id=:id and version=:version",args);
  if(changed!=1) throw new AppException(HttpStatus.CONFLICT,"STALE_VERSION","Hồ sơ công vụ đã thay đổi. Tải lại trước khi lưu.");
  var saved=own(p); audit.recordChange(p.getId().toString(),"principal","PUBLIC_PROFILE_SAVED","PUBLIC_PROFILE",p.getId().toString(),Map.of("published",before.published(),"version",before.version()),Map.of("published",saved.published(),"version",saved.version()));
  return saved;
 }
 public List<PublicProfile> published() {
  return jdbc.query("select p.display_name,p.title,p.public_email,p.public_phone,p.office_hours from public_leadership_profiles p join users u on u.id=p.user_id where p.published and u.status='ACTIVE' and exists(select 1 from user_role_scopes g where g.user_id=u.id and g.role_id='principal' and g.scope_type='GLOBAL' and g.scope_id='*') order by p.display_name",Map.of(),(r,i) -> new PublicProfile(r.getString("display_name"),r.getString("title"),r.getString("public_email"),r.getString("public_phone"),r.getString("office_hours")));
 }
}
