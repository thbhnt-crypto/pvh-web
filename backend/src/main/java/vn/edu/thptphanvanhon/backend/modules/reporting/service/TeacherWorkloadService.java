package vn.edu.thptphanvanhon.backend.modules.reporting.service;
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
import vn.edu.thptphanvanhon.backend.modules.academic.repository.AcademicYearRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import java.math.*;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;

@Service @RequiredArgsConstructor
public class TeacherWorkloadService {
 private final NamedParameterJdbcTemplate jdbc; private final AcademicAccess access; private final AcademicYearRepository years; private final UserRepository users; private final AuditService audit;
 public record TargetInput(@NotNull @DecimalMin("0.0") @DecimalMax("200.0") @Digits(integer=3,fraction=1) BigDecimal targetPeriods,@NotNull @Min(1) @Max(240) Integer minutesPerPeriod,@Min(0) long version) {}
 public record Comparison(BigDecimal equivalentPeriods,BigDecimal difference,String status) {}
 public static Comparison compare(long scheduledMinutes,BigDecimal targetPeriods,Integer minutesPerPeriod) {
  if(targetPeriods==null||minutesPerPeriod==null) return new Comparison(null,null,"UNCONFIGURED");
  var minutes=BigDecimal.valueOf(scheduledMinutes); var unit=BigDecimal.valueOf(minutesPerPeriod); var equivalent=minutes.divide(unit,3,RoundingMode.HALF_UP);
  int compared=minutes.compareTo(targetPeriods.multiply(unit));
  return new Comparison(equivalent,equivalent.subtract(targetPeriods),compared<0?"UNDER":compared>0?"OVER":"ON_TARGET");
 }
 private void teacher(Long id,Long year,UserPrincipal p) {
  access.manage(p); required(years.findById(year)); var teacher=required(users.findForUpdate(id));
  if(!"ACTIVE".equals(teacher.getStatus())||teacher.getGrants().stream().noneMatch(g -> Set.of("teacher","gv_bomon","gv_chunhiem").contains(g.getRole().getId()))) throw invalid("Cần chọn giáo viên đang hoạt động");
 }
 @Transactional public void save(Long id,Long year,TargetInput input,UserPrincipal p) {
  teacher(id,year,p); var args=Map.<String,Object>of("id",id,"year",year,"target",input.targetPeriods(),"minutes",input.minutesPerPeriod(),"version",input.version());
  int changed=input.version()==0?jdbc.update("insert into teacher_workload_targets(teacher_id,academic_year_id,target_periods,minutes_per_period) values (:id,:year,:target,:minutes) on conflict(teacher_id,academic_year_id) do nothing",args):jdbc.update("update teacher_workload_targets set target_periods=:target,minutes_per_period=:minutes,version=version+1,updated_at=now() where teacher_id=:id and academic_year_id=:year and version=:version",args);
  if(changed!=1) throw new AppException(HttpStatus.CONFLICT,"STALE_VERSION","Định mức đã thay đổi. Tải lại báo cáo trước khi lưu.");
  audit.record(p.getId().toString(),"USER","TEACHER_WORKLOAD_SAVED","WORKLOAD_TARGET",id.toString(),null,null,"{\"academicYearId\":"+year+",\"versionBefore\":"+input.version()+",\"targetPeriods\":"+input.targetPeriods()+",\"minutesPerPeriod\":"+input.minutesPerPeriod()+"}","SUCCESS");
 }
 @Transactional public void clear(Long id,Long year,long version,UserPrincipal p) {
  teacher(id,year,p);
  if(jdbc.update("update teacher_workload_targets set target_periods=null,minutes_per_period=null,version=version+1,updated_at=now() where teacher_id=:id and academic_year_id=:year and version=:version",Map.of("id",id,"year",year,"version",version))!=1) throw new AppException(HttpStatus.CONFLICT,"STALE_VERSION","Định mức đã thay đổi. Tải lại báo cáo trước khi bỏ cấu hình.");
  audit.record(p.getId().toString(),"USER","TEACHER_WORKLOAD_CLEARED","WORKLOAD_TARGET",id.toString(),null,null,"{\"academicYearId\":"+year+"}","SUCCESS");
 }
}
