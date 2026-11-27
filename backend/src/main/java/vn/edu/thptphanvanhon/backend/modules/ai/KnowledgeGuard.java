package vn.edu.thptphanvanhon.backend.modules.ai;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService;
import vn.edu.thptphanvanhon.backend.modules.library.repository.DocumentRepository;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentPostRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import java.time.Instant;
import java.util.*;

@Service @RequiredArgsConstructor
public class KnowledgeGuard {
 private final JdbcTemplate jdbc; private final LibraryService library; private final DocumentRepository documents; private final ContentPostRepository posts; private final UserRepository users;
 public record Context(String chunkId,Long sourceId,int revision,String title,String text) {
  public Map<String,Object> reference() { return Map.of("chunkId",chunkId,"sourceId",sourceId,"revision",revision); }
 }
 @Transactional(readOnly=true) public String demoExcerpt(Context context) {
  var rows=jdbc.queryForList("select p.summary from knowledge_sources s join content_posts p on s.source_type='CONTENT' and p.id=s.source_id where s.id=? and s.enabled and s.revision=? and p.revision=s.revision and p.approved_revision=p.revision and p.status='PUBLISHED' and p.slug like 'chatbot-demo-v1-%'",String.class,context.sourceId(),context.revision());
  return rows.isEmpty()?context.text():rows.getFirst();
 }
 private UserPrincipal current(UserPrincipal original) {
  if(original==null) return null;
  var user=users.findById(original.getId()).orElseThrow(KnowledgeGuard::revoked);
  if(!"ACTIVE".equals(user.getStatus())||user.getSecurityVersion()!=original.getSecurityVersion()) throw revoked();
  return UserPrincipal.create(user);
 }
 private boolean readable(String type,Long id,int revision,UserPrincipal p) {
  if(type.equals("DOCUMENT")) return documents.findById(id).filter(d -> d.getRevision()==revision&&library.canRead(d,p)).isPresent();
  if(type.equals("CONTENT")) return posts.findById(id).filter(d -> d.getRevision()==revision&&ContentService.visible(d,Instant.now())).isPresent();
  return false;
 }
 @Transactional(readOnly=true) public List<Context> authorize(List<UUID> ids,UserPrincipal original) {
  var p=current(original); var result=new ArrayList<Context>();
  for(var id:ids.stream().distinct().limit(20).toList()) {
   jdbc.query("select c.id,c.source_id,c.revision,c.content,s.title,s.source_type,s.source_id as origin_id from knowledge_chunks c join knowledge_sources s on s.id=c.source_id where c.id=? and s.enabled and s.revision=c.revision and s.ingest_status='READY'",(org.springframework.jdbc.core.RowCallbackHandler) r -> {
    if(result.size()<8&&readable(r.getString("source_type"),r.getLong("origin_id"),r.getInt("revision"),p)) result.add(new Context(r.getString("id"),r.getLong("source_id"),r.getInt("revision"),r.getString("title"),r.getString("content")));
   },id);
  }
  return result;
 }
 // A fresh transaction is used after generation; no persistence-context snapshot crosses the LLM call.
 @Transactional public void revalidate(List<Context> contexts,UserPrincipal original) {
  var p=current(original);
  for(var context:contexts) {
   var rows=jdbc.queryForList("select source_type,source_id,revision,enabled from knowledge_sources where id=? for share",context.sourceId());
   if(rows.size()!=1) throw revoked(); var row=rows.getFirst();
   if(!Boolean.TRUE.equals(row.get("enabled"))||((Number)row.get("revision")).intValue()!=context.revision()) throw revoked();
   String type=row.get("source_type").toString(); Long id=((Number)row.get("source_id")).longValue();
   if(type.equals("DOCUMENT")) jdbc.queryForList("select id from documents where id=? for share",id);
   else if(type.equals("CONTENT")) jdbc.queryForList("select id from content_posts where id=? for share",id);
   if(!readable(type,id,context.revision(),p)) throw revoked();
  }
 }
 public static AppException revoked() { return new AppException(HttpStatus.CONFLICT,"AI_SOURCE_REVOKED","Quyền hoặc nguồn đã thay đổi khi xử lý. Câu trả lời đã được giữ lại; hãy gửi lại câu hỏi."); }
}
