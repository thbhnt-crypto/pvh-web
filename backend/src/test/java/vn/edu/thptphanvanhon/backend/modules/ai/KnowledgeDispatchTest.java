package vn.edu.thptphanvanhon.backend.modules.ai;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentPost;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentCategory;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentPostRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import tools.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

class KnowledgeDispatchTest {
 final JdbcTemplate jdbc=mock(JdbcTemplate.class);
 final AcademicAccess access=mock(AcademicAccess.class);
 final ContentPostRepository posts=mock(ContentPostRepository.class);
 final UserRepository users=mock(UserRepository.class);
 final AiGateway ai=mock(AiGateway.class);
 final KnowledgeService service=new KnowledgeService(jdbc,access,null,posts,null,null,null,ai,null,users);

 @BeforeEach void source() {
  when(jdbc.queryForList(anyString())).thenReturn(List.of(Map.of("id",10L,"approved_by",20L,"source_type","CONTENT","source_id",30L,"revision",1)));
  when(users.findById(20L)).thenReturn(Optional.of(User.builder().id(20L).status("ACTIVE").build()));
  when(access.global(any(),any(String[].class))).thenReturn(true);
  when(posts.findById(30L)).thenReturn(Optional.of(ContentPost.builder().id(30L).revision(1).approvedRevision(1).title("Policy").content("Approved policy").status("PUBLISHED").publishedAt(Instant.now().minusSeconds(1)).category(ContentCategory.builder().active(true).build()).build()));
 }

 @Test void completedIdempotentJobRestoresReadyInsteadOfQueued() {
  var response=new ObjectMapper().readValue("{\"jobId\":\"existing-id\",\"status\":\"READY\"}",KnowledgeService.Ingested.class);
  when(ai.call(eq("ingest"),any(),anyString(),anyMap(),eq(KnowledgeService.Ingested.class))).thenReturn(response);
  service.dispatch();
  verify(jdbc).update("update knowledge_sources set ingest_status=?,ingest_error=null where id=? and ingest_status='PENDING'","READY",10L);
 }

 @Test void transientEnqueueFailureKeepsPendingForNextPoll() {
  when(ai.call(eq("ingest"),any(),anyString(),anyMap(),eq(KnowledgeService.Ingested.class))).thenThrow(new RuntimeException("connection dropped"));
  service.dispatch();
  verify(jdbc).update("update knowledge_sources set ingest_error=? where id=? and ingest_status='PENDING'","RuntimeException",10L);
  verify(jdbc,never()).update(contains("set ingest_status="),any(),any());
 }

 @Test void changedSourceIsRejectedBeforeEnqueue() {
  posts.findById(30L).orElseThrow().setRevision(2);
  service.dispatch();
  verifyNoInteractions(ai);
  verify(jdbc).update("update knowledge_sources set ingest_status='FAILED',ingest_error=? where id=?","AppException",10L);
 }
}
