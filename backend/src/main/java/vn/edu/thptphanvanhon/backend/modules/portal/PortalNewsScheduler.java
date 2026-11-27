package vn.edu.thptphanvanhon.backend.modules.portal;

import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Component
@ConditionalOnProperty(name = "app.portal.news-sync.enabled", havingValue = "true")
class PortalNewsScheduler {

    private static final Logger LOG = LoggerFactory.getLogger(PortalNewsScheduler.class);
    private final ExecutorService workers = Executors.newFixedThreadPool(4);
    private final Set<String> submitted = ConcurrentHashMap.newKeySet();
    private final PortalNewsStore store;
    private final PortalNewsSync sync;

    PortalNewsScheduler(PortalNewsStore store, PortalNewsSync sync) {
        this.store = store;
        this.sync = sync;
    }

    @Scheduled(fixedDelay = 5000)
    void schedule() {
        for (String key : store.dueKeys()) {
            if (submitted.add(key)) {
                workers.execute(() -> refresh(key));
            }
        }
    }

    private void refresh(String key) {
        try {
            sync.refreshIfDue(key);
        } catch (RuntimeException failed) {
            LOG.warn("Portal news source {} could not be synchronized ({})", key, failed.getClass().getSimpleName());
        } finally {
            submitted.remove(key);
        }
    }

    @PreDestroy
    void close() {
        workers.shutdownNow();
    }
}
