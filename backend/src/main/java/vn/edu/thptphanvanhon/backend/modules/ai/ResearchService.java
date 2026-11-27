package vn.edu.thptphanvanhon.backend.modules.ai;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import tools.jackson.databind.ObjectMapper;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
@Service @RequiredArgsConstructor
public class ResearchService {
 public static final Set<String> LABELS=Set.of("TUYEN_SINH","GIAO_VU","CHUYEN_CAN","CHUYEN_MON","THU_VIEN","VAN_PHONG","BAN_GIAM_HIEU","TAI_KHOAN");
 private final JdbcTemplate jdbc; private final AiGateway ai; private final AcademicAccess access; private final AuditService audit; private final ObjectMapper mapper;
 private void manage(UserPrincipal p) { if(!access.global(p,"admin","principal")) throw new AppException(HttpStatus.FORBIDDEN,"RESEARCH_FORBIDDEN","Cần quyền quản lý nghiên cứu AI"); }
 public record ModelCatalog(List<Map<String,Object>> models,boolean datasetReady,String detail) {}
 public ModelCatalog models(UserPrincipal p) { manage(p); return ai.call("models",Map.of(),p.getId().toString(),Map.of(),ModelCatalog.class); }
 @Transactional public void activate(String version,UserPrincipal p) {
  manage(p); var report=models(p).models().stream().filter(m -> version.equals(m.get("version"))).findFirst().orElseThrow(() -> invalid("Không có báo cáo đo thực cho phiên bản này"));
  if(!Boolean.TRUE.equals(report.get("selectedOnValidation"))&&jdbc.queryForObject("select count(*) from ai_model_releases where version=?",Long.class,version)==0) throw invalid("Chỉ kích hoạt checkpoint được chọn bằng validation hoặc rollback bản đã duyệt");
  String sha=Objects.toString(report.get("checkpointSha256"),""); if(!sha.matches("[0-9a-f]{64}")) throw invalid("Checkpoint thiếu SHA-256");
  jdbc.queryForList("select pg_advisory_xact_lock(7121314)"); jdbc.update("update ai_model_releases set active=false where active");
  jdbc.update("insert into ai_model_releases(version,checkpoint_sha256,report,active,activated_by) values(?,?,?::jsonb,true,?) on conflict(version) do update set active=true,activated_by=excluded.activated_by,activated_at=now()",version,sha,mapper.writeValueAsString(report),p.getId());
  audit.record(p.getId().toString(),"RESEARCH","MODEL_ACTIVATED","MODEL",version,null,null,null,"SUCCESS");
 }
 public List<Map<String,Object>> releases(UserPrincipal p) { manage(p); return jdbc.queryForList("select version,checkpoint_sha256,active,activated_by,activated_at from ai_model_releases order by activated_at desc"); }
 public record Suggestion(String suggestion,Double confidence,Double threshold,boolean refused,String modelVersion,Double latencyMs,boolean calibratedProbability) {}
 public Suggestion route(String text,UserPrincipal p) {
  var active=jdbc.queryForList("select version,checkpoint_sha256 from ai_model_releases where active"); if(active.isEmpty()) throw new AppException(HttpStatus.SERVICE_UNAVAILABLE,"ROUTER_NOT_READY","Chưa có mô hình định tuyến đã đo và được duyệt. Bạn vẫn chọn bộ phận và gửi hồ sơ bình thường.");
  var model=active.getFirst(); var result=ai.call("route",Map.of("text",text,"version",model.get("version"),"checkpointSha256",model.get("checkpoint_sha256")),p==null?"guest":p.getId().toString(),Map.of(),Suggestion.class);
  if(result.suggestion()!=null&&!LABELS.contains(result.suggestion())) throw invalid("AI trả về nhãn không hợp lệ"); return result;
 }
 @Transactional public void feedback(UUID receipt,boolean helpful,String notes,String trainingText,boolean consent,UserPrincipal p) {
  if(receipt!=null&&jdbc.queryForObject("select count(*) from ai_answer_receipts where id=? and user_id=?",Long.class,receipt,p.getId())!=1) throw new AppException(HttpStatus.FORBIDDEN,"FEEDBACK_FORBIDDEN","Không có quyền phản hồi câu trả lời này");
  if(trainingText!=null&&(!consent||trainingText.isBlank())) throw invalid("Nội dung học cần đồng ý rõ ràng và không được trống");
  jdbc.update("insert into ai_feedback(receipt_id,user_id,helpful,notes,training_text,consent) values(?,?,?,?,?,?) on conflict(receipt_id,user_id) where receipt_id is not null do update set helpful=excluded.helpful,notes=excluded.notes,training_text=excluded.training_text,consent=excluded.consent,status='PENDING',label=null,group_id=null,reviewer_id=null",receipt,p.getId(),helpful,notes,trainingText,consent);
 }
 public List<Map<String,Object>> feedback(String status,int page,UserPrincipal p) { manage(p); if(!Set.of("PENDING","APPROVED","REJECTED").contains(status)||page<1) throw invalid("Bộ lọc không hợp lệ"); return jdbc.queryForList("select id,user_id,helpful,notes,training_text,consent,label,group_id,status,reviewer_id,review_notes,created_at from ai_feedback where status=? order by id desc limit 50 offset ?",status,(page-1)*50); }
 @Transactional public void review(Long id,String status,String label,String groupId,String notes,UserPrincipal p) {
  manage(p); var rows=jdbc.queryForList("select * from ai_feedback where id=? for update",id); if(rows.isEmpty()) throw invalid("Phản hồi không tồn tại"); var f=rows.getFirst(); if(!"PENDING".equals(f.get("status"))) throw invalid("Phản hồi đã được xử lý");
  if(((Number)f.get("user_id")).longValue()==p.getId()) throw invalid("Người gửi không tự duyệt phản hồi của mình");
  if(!Set.of("APPROVED","REJECTED").contains(status)) throw invalid("Quyết định không hợp lệ");
  if("APPROVED".equals(status)&&(!Boolean.TRUE.equals(f.get("consent"))||f.get("training_text")==null||label==null||!LABELS.contains(label)||groupId==null||groupId.isBlank())) throw invalid("Duyệt dữ liệu học cần consent, văn bản đã kiểm tra, nhãn và nhóm tình huống");
  jdbc.update("update ai_feedback set status=?,label=?,group_id=?,reviewer_id=?,review_notes=? where id=?",status,label,groupId,p.getId(),notes,id);
  audit.record(p.getId().toString(),"RESEARCH","FEEDBACK_"+status,"AI_FEEDBACK",id.toString(),null,null,null,"SUCCESS");
 }
 public List<Map<String,Object>> export(UserPrincipal p) { manage(p); return jdbc.queryForList("select 'feedback-' || id as id,training_text as text,label,group_id as \"groupId\",true as reviewed from ai_feedback where status='APPROVED' and consent and training_text is not null order by id"); }
}
