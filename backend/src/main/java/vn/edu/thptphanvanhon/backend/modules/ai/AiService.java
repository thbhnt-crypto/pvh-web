package vn.edu.thptphanvanhon.backend.modules.ai;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import tools.jackson.databind.ObjectMapper;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;

@Service @RequiredArgsConstructor
public class AiService {
 private final AiGateway ai; private final KnowledgeGuard guard; private final JdbcTemplate jdbc; private final ObjectMapper mapper; private final AcademicAccess access; private final ChatbotPolicy policy;
 @Value("${app.ai.demo-answers:false}") private boolean demoAnswers;
 public record Citation(String chunkId,Long sourceId,int revision,String title,String url) {}
 public record Answer(UUID receiptId,String answer,List<Citation> citations,boolean refused,boolean draft,String status,String answerMode,String policyVersion) {}
 private Answer reply(ChatbotPolicy.Decision decision,boolean draft) { return new Answer(null,decision.message(),List.of(),!decision.status().equals("WELCOME"),draft,decision.status(),"POLICY",policy.version()); }
 public Answer search(String question,UserPrincipal p) {
  var decision=policy.check(question,p); if(decision!=null) return reply(decision,false);
  var found=ai.call("retrieve",Map.of("question",question),p==null?"guest":p.getId().toString(),Map.of(),AiGateway.Search.class);
  var contexts=guard.authorize(found.chunkIds(),p).stream().limit(5).toList();
  if(contexts.isEmpty()) return reply(policy.decision("INSUFFICIENT_EVIDENCE"),false);
  guard.revalidate(contexts,p);
  var citations=contexts.stream().map(c -> new Citation(c.chunkId(),c.sourceId(),c.revision(),c.title(),"/api/v1/public/knowledge/"+c.sourceId()+"/open")).toList();
  String excerpts=contexts.stream().map(c -> c.title()+" · bản "+c.revision()+"\n"+c.text()).collect(java.util.stream.Collectors.joining("\n\n"));
  return new Answer(null,excerpts,citations,false,false,"ANSWERED","SEARCH",policy.version());
 }
 public Answer ask(String question,String mode,UserPrincipal p) {
  if(!mode.equals("ASK")&&!access.global(p,"principal","giao_vu","van_phong")) throw new AppException(HttpStatus.FORBIDDEN,"AI_TOOL_FORBIDDEN","Công cụ soạn thảo dành cho cán bộ được phân quyền");
  var decision=policy.check(question,p); if(decision!=null) return reply(decision,mode.equals("DRAFT"));
  String subject=p==null?"guest":p.getId().toString();
  var found=ai.call("retrieve",Map.of("question",question),subject,Map.of(),AiGateway.Search.class);
  var contexts=guard.authorize(found.chunkIds(),p);
  if(contexts.isEmpty()) return reply(policy.decision("INSUFFICIENT_EVIDENCE"),mode.equals("DRAFT"));
  if(demoAnswers&&mode.equals("ASK")&&contexts.stream().allMatch(c -> c.title().startsWith("DEMO"))) {
   var capabilities=ai.call("capabilities",Map.of(),subject,Map.of(),AiGateway.Capabilities.class);
   if(capabilities.generationEnabled()&&!capabilities.generationConfigured()) throw new AppException(HttpStatus.SERVICE_UNAVAILABLE,"AI_NOT_CONFIGURED","Đã bật API nhưng thiếu key hoặc model. Hãy kiểm tra cấu hình phía máy chủ.");
   if(!capabilities.generationEnabled()) {
    var c=contexts.getFirst(); String excerpt=guard.demoExcerpt(c); guard.revalidate(contexts,p);
    var citation=new Citation(c.chunkId(),c.sourceId(),c.revision(),c.title(),"/api/v1/public/knowledge/"+c.sourceId()+"/open");
    return new Answer(null,"Theo hướng dẫn DEMO (không phải quy định chính thức):\n\n"+excerpt,List.of(citation),false,false,"ANSWERED","DEMO_EXCERPT",policy.version());
   }
  }
  var generated=ai.call("generate",Map.of("question",question,"mode",mode,"contexts",contexts),subject,Map.of("sources",contexts.stream().map(KnowledgeGuard.Context::reference).toList()),AiGateway.Generated.class);
  Set<String> allowed=new HashSet<>(contexts.stream().map(KnowledgeGuard.Context::chunkId).toList());
  if(generated.citationIds()==null||!allowed.containsAll(generated.citationIds())||(!generated.refused()&&generated.citationIds().isEmpty())||generated.answer()==null||generated.answer().length()>15000) throw new AppException(HttpStatus.BAD_GATEWAY,"AI_INVALID_CITATIONS","Câu trả lời không có nguồn hợp lệ");
  // Revalidate every context, including uncited ones that could have influenced the answer.
  guard.revalidate(contexts,p);
  var citations=contexts.stream().filter(c -> generated.citationIds().contains(c.chunkId())).map(c -> new Citation(c.chunkId(),c.sourceId(),c.revision(),c.title(),"/api/v1/public/knowledge/"+c.sourceId()+"/open")).toList();
  UUID receipt=p==null?null:UUID.randomUUID();
  if(receipt!=null) jdbc.update("insert into ai_answer_receipts(id,user_id,mode,source_revisions,outcome) values(?,?,?,?::jsonb,?)",receipt,p.getId(),mode,mapper.writeValueAsString(contexts.stream().map(KnowledgeGuard.Context::reference).toList()),generated.refused()?"REFUSED":"ANSWERED");
  return new Answer(receipt,generated.answer(),citations,generated.refused(),mode.equals("DRAFT"),generated.refused()?"INSUFFICIENT_EVIDENCE":"ANSWERED","GENERATED",policy.version());
 }
}
