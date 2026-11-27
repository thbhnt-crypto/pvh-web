package vn.edu.thptphanvanhon.backend.modules.library;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Map;

@Slf4j
@Component
@ConditionalOnProperty(name = "app.library.daily-job.enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class LibraryDailyScheduler {

    private final PhysicalLibraryService service;

    @Scheduled(cron = "${app.library.daily-job.cron:0 5 0 * * *}", zone = "Asia/Ho_Chi_Minh")
    public void runScheduledMaintenance() {
        try {
            Map<String, Object> result = service.runDailyMaintenance();
            log.info("Library daily maintenance completed: {}", result);
        } catch (Exception ex) {
            log.error("Library daily maintenance failed", ex);
        }
    }
}
