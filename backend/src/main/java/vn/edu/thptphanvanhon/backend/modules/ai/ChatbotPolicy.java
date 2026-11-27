package vn.edu.thptphanvanhon.backend.modules.ai;

import java.io.IOException;
import java.text.Normalizer;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;

@Component
public class ChatbotPolicy {
 public record Config(String version,List<String> greetings,List<String> topics,List<String> outside,List<String> bypass,List<String> personal,Map<String,String> messages) {}
 public record Decision(String status,String message) {}
 private final Config config;
 public ChatbotPolicy(ObjectMapper mapper) throws IOException {
  try(var input=new ClassPathResource("chatbot-policy.json").getInputStream()) { config=mapper.readValue(input,Config.class); }
 }
 public String version() { return config.version(); }
 public Decision decision(String status) { return new Decision(status,Objects.requireNonNull(config.messages().get(status))); }
 static String normalized(String text) { return Normalizer.normalize(text,Normalizer.Form.NFD).replaceAll("\\p{M}","").toLowerCase(Locale.ROOT).replace('đ','d').replaceAll("[^a-z0-9]+"," ").trim().replaceAll(" +"," "); }
 private boolean contains(String text,List<String> phrases) { return phrases.stream().anyMatch(p -> (" "+text+" ").contains(" "+p+" ")); }
 public Decision check(String question,UserPrincipal user) {
  String text=normalized(question);
  if(contains(text,config.bypass())) return decision("POLICY_REFUSAL");
  if(contains(text,config.outside())) return decision("OUT_OF_SCOPE");
  if(config.greetings().contains(text)) return decision("WELCOME");
  if(contains(text,List.of("hoc phi","chi tieu","diem chuan","ngay tuyen sinh","thoi gian tuyen sinh"))) return decision("INSUFFICIENT_EVIDENCE");
  if(contains(text,config.personal())) return decision(user==null?"AUTH_REQUIRED":"PERSONAL_TOOL_REQUIRED");
  if(contains(text,config.topics())) return null;
  if(text.isBlank()||text.split(" ").length<4||contains(text,List.of("truong phan van hon","truong minh","cho em hoi","cai nay","the con"))) return decision("CLARIFY");
  return decision("OUT_OF_SCOPE");
 }
}
