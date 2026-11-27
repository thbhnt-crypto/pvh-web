package vn.edu.thptphanvanhon.backend.modules.content.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
@Component @RequiredArgsConstructor
@ConditionalOnProperty(name="app.content.scheduler-enabled",havingValue="true",matchIfMissing=true)
public class PublicationScheduler {
    private final ContentService content;
    @Scheduled(fixedDelayString="${app.content.publication-poll-ms:30000}")
    public void publishDue() { content.publishDue(); }
}
