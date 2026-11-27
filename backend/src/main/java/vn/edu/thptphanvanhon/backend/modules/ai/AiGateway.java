package vn.edu.thptphanvanhon.backend.modules.ai;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.security.ServiceContextTokenService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.net.*;
import java.net.http.*;
import java.time.Duration;
import java.util.*;

@Component
public class AiGateway {
 private final ServiceContextTokenService tokens; private final ObjectMapper mapper; private final URI endpoint;
 private final HttpClient client=HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build();
 public AiGateway(ServiceContextTokenService tokens,ObjectMapper mapper,@Value("${app.ai.endpoint:http://localhost:8000}") String endpoint) { this.tokens=tokens; this.mapper=mapper; this.endpoint=URI.create(endpoint); }
 public record Search(List<UUID> chunkIds) {}
 public record Generated(String answer,List<String> citationIds,boolean refused) {}
 public record Capabilities(boolean generationEnabled,boolean generationConfigured) {}
 public <T> T call(String action,Object body,String subject,Map<String,Object> context,Class<T> responseType) {
  try {
   String path="/internal/ai/"+action; byte[] bytes=mapper.writeValueAsBytes(body); Map<String,Object> claims=new HashMap<>(context); claims.put("scope",action);
   String token=tokens.generateServiceTokenForSubject("POST",path,bytes,subject,claims);
   var request=HttpRequest.newBuilder(endpoint.resolve(path)).timeout(Duration.ofSeconds(action.equals("generate")?15:10)).header("Content-Type","application/json").header("Authorization","Bearer "+token).POST(HttpRequest.BodyPublishers.ofByteArray(bytes)).build();
   var response=client.send(request,HttpResponse.BodyHandlers.ofByteArray());
   if(response.statusCode()<200||response.statusCode()>=300||response.body().length>250000) throw unavailable();
   return mapper.readValue(response.body(),responseType);
  } catch(InterruptedException e) { Thread.currentThread().interrupt(); throw unavailable(); } catch(Exception e) { throw unavailable(); }
 }
 private static AppException unavailable() { return new AppException(HttpStatus.SERVICE_UNAVAILABLE,"AI_UNAVAILABLE","Dịch vụ AI chưa sẵn sàng. Các chức năng học vụ vẫn dùng độc lập; không có câu trả lời AI được phát hành."); }
}
