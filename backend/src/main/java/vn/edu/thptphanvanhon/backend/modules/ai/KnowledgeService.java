package vn.edu.thptphanvanhon.backend.modules.ai;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.storage.*;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.library.repository.DocumentRepository;
import vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentPostRepository;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import java.time.Instant;
import java.nio.charset.StandardCharsets;
import java.util.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;

@Service @RequiredArgsConstructor
public class KnowledgeService {
 private final JdbcTemplate jdbc; private final AcademicAccess access; private final DocumentRepository documents; private final ContentPostRepository posts; private final LibraryService library;
 private final StoredFileRepository files; private final FileStorageService storage; private final AiGateway ai; private final AuditService audit; private final UserRepository users;
 private void manage(UserPrincipal p) { if(!access.global(p,"principal","thu_thu")) throw new AppException(HttpStatus.FORBIDDEN,"KNOWLEDGE_FORBIDDEN","Cần BGH hoặc thủ thư quản lý tri thức"); }
 @Transactional(readOnly=true) public List<Map<String,Object>> list(UserPrincipal p) { manage(p); return jdbc.queryForList("select id,source_type,source_id,revision,title,enabled,ingest_status,ingest_error from knowledge_sources order by id desc limit 200"); }
 @Transactional public Map<String,Object> approve(String type,Long origin,boolean noPersonalData,UserPrincipal p) {
  manage(p); if(!noPersonalData) throw invalid("Phải xác nhận đây là tri thức nhà trường, không chứa hồ sơ cá nhân/điểm/chuyên cần");
  var payload=payload(type,origin,p);
  Long id=jdbc.queryForObject("insert into knowledge_sources(source_type,source_id,revision,title,classification,approved_by) values(?,?,?,?,'SCHOOL_KNOWLEDGE',?) on conflict(source_type,source_id,revision) do update set enabled=true,ingest_status='PENDING',ingest_error=null returning id",Long.class,type,origin,payload.revision(),payload.title(),p.getId());
  audit.record(p.getId().toString(),"KNOWLEDGE","KNOWLEDGE_APPROVED",type,origin.toString(),null,null,null,"SUCCESS"); return Map.of("id",id,"status","PENDING");
 }
 private record Payload(int revision,String title,byte[] bytes,String mime) {}
 private Payload payload(String type,Long origin,UserPrincipal p) {
  int revision; String title; byte[] bytes; String mime;
  if("DOCUMENT".equals(type)) {
   var d=required(documents.findForUpdate(origin)); if(!library.canRead(d,p)||!Set.of("SCHOOL_POLICY","PROCEDURE","PUBLIC_NOTICE").contains(d.getCategory())) throw invalid("Chỉ quy định, thủ tục hoặc thông báo thuộc danh mục tri thức đã duyệt mới được nhập");
   revision=d.getRevision(); title=d.getTitle(); var file=required(files.findById(d.getFileId())); mime=file.getContentType();
   if(!Set.of("application/pdf","application/vnd.openxmlformats-officedocument.wordprocessingml.document").contains(mime)||file.getFileSize()>10*1024*1024) throw invalid("Tệp tri thức phải là PDF hoặc DOCX, tối đa 10 MB");
   try(var input=storage.getFileContent(d.getFileId())) { bytes=input.readNBytes(10*1024*1024+1); if(bytes.length>10*1024*1024) throw invalid("Tệp quá lớn"); } catch(java.io.IOException e) { throw invalid("Không đọc được tệp"); }
  } else if("CONTENT".equals(type)) {
   if(!access.global(p,"principal")) throw new AppException(HttpStatus.FORBIDDEN,"KNOWLEDGE_FORBIDDEN","BGH xác nhận nội dung công khai đưa vào tri thức");
   var d=required(posts.findById(origin)); if(!ContentService.visible(d,Instant.now())) throw invalid("Bài viết chưa được duyệt công khai"); revision=d.getRevision(); title=d.getTitle(); bytes=d.getContent().getBytes(StandardCharsets.UTF_8); mime="text/html";
  } else throw invalid("Nguồn không được hỗ trợ; không nhập bảng học vụ vào corpus");
  return new Payload(revision,title,bytes,mime);
 }
 public record Ingested(String jobId,String status) {}
 // Durable enqueue is idempotent by source/revision; transient failures remain pending for the next poll.
 @Transactional public void dispatch() {
  for(var row:jdbc.queryForList("select * from knowledge_sources where enabled and ingest_status='PENDING' order by id limit 2 for update skip locked")) {
   Long id=((Number)row.get("id")).longValue();
   try {
    var user=required(users.findById(((Number)row.get("approved_by")).longValue())); if(!"ACTIVE".equals(user.getStatus())) throw invalid("Approver inactive"); var p=UserPrincipal.create(user); manage(p);
    var payload=payload(row.get("source_type").toString(),((Number)row.get("source_id")).longValue(),p);
    if(payload.revision()!=((Number)row.get("revision")).intValue()) throw invalid("Source changed");
    Ingested result;
    try {
     result=ai.call("ingest",Map.of("sourceId",id,"revision",payload.revision(),"data",Base64.getEncoder().encodeToString(payload.bytes()),"mime",payload.mime()),p.getId().toString(),Map.of(),Ingested.class);
     if(result.jobId()==null||!Set.of("QUEUED","READY").contains(result.status())) throw new IllegalStateException("Invalid queue response");
    } catch(Exception e) {
     jdbc.update("update knowledge_sources set ingest_error=? where id=? and ingest_status='PENDING'",e.getClass().getSimpleName(),id);
     continue;
    }
    jdbc.update("update knowledge_sources set ingest_status=?,ingest_error=null where id=? and ingest_status='PENDING'",result.status(),id);
   } catch(Exception e) { jdbc.update("update knowledge_sources set ingest_status='FAILED',ingest_error=? where id=?",e.getClass().getSimpleName(),id); }
  }
 }
 @Transactional public void disable(Long id,UserPrincipal p) { manage(p); jdbc.update("update knowledge_sources set enabled=false where id=?",id); jdbc.update("delete from knowledge_chunks where source_id=?",id); jdbc.update("update ai_ingestion_jobs set status='CANCELLED',data=null,lease_token=null,lease_until=null,updated_at=clock_timestamp() where source_id=?",id); audit.record(p.getId().toString(),"KNOWLEDGE","KNOWLEDGE_DISABLED","KNOWLEDGE_SOURCE",id.toString(),null,null,null,"SUCCESS"); }
}
