package vn.edu.thptphanvanhon.backend.modules.ai;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
@Component @RequiredArgsConstructor @ConditionalOnProperty(name="app.ai.ingestion-enabled",havingValue="true")
public class KnowledgeScheduler {
 private final KnowledgeService knowledge;
 @Scheduled(fixedDelayString="${app.ai.ingestion-delay-ms:15000}") public void dispatch() { knowledge.dispatch(); }
}
