package vn.edu.thptphanvanhon.backend.modules.portal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalNewsStore.StoredItem;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalSourceLoader.LoadedFeeds;

import java.io.IOException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

@Service
class PortalNewsSync {

    private static final Logger LOG = LoggerFactory.getLogger(PortalNewsSync.class);

    private final PortalNewsStore store;
    private final PortalSourceLoader loader;
    private final TransactionTemplate transaction;
    private final TransactionTemplate failureTransaction;

    PortalNewsSync(PortalNewsStore store, PortalSourceLoader loader, PlatformTransactionManager transactions) {
        this.store = store;
        this.loader = loader;
        this.transaction = new TransactionTemplate(transactions);
        this.failureTransaction = new TransactionTemplate(transactions);
        this.failureTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.failureTransaction.setTimeout(3);
    }

    record SyncResult(String sourceKey, String status, int itemsFound, int itemsNew, String error, boolean skipped) {
    }

    void refreshIfDue(String key) {
        doRefresh(key, false);
    }

    SyncResult refreshNow(String key) {
        return doRefresh(key, true);
    }

    private SyncResult doRefresh(String key, boolean force) {
        try {
            SyncResult outcome = transaction.execute(status -> {
                boolean locked = force ? store.lockForManualSync(key) : store.lockIfDue(key);
                if (!locked) {
                    return new SyncResult(key, "SKIPPED", 0, 0, null, true);
                }
                long run = store.beginRun(key);
                LoadedFeeds loaded;
                try {
                    loaded = loader.load(key);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    status.setRollbackOnly();
                    return new SyncResult(key, "FAILED", 0, 0, "Tiến trình đồng bộ bị gián đoạn", false);
                } catch (IOException | RuntimeException failed) {
                    loaded = new LoadedFeeds(Map.of(), NewsSyncFailure.label(failed));
                }
                Instant checkedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
                Map<String, List<StoredItem>> feeds = loaded.feeds();
                int found = (int) feeds.values().stream().flatMap(List::stream).map(StoredItem::url).distinct().count();
                int created = store.replaceFeeds(key, feeds, checkedAt);
                store.finishRun(run, key, checkedAt, !feeds.isEmpty(), loaded.error(), found, created);
                return new SyncResult(key, loaded.error() == null ? "OK" : "FAILED", found, created, loaded.error(), false);
            });
            return outcome != null ? outcome : new SyncResult(key, "SKIPPED", 0, 0, null, true);
        } catch (RuntimeException failed) {
            LOG.warn("Portal news sync failed for source {} ({})", key, failed.getClass().getSimpleName());
            recordFailure(key, failed);
            return new SyncResult(key, "FAILED", 0, 0, NewsSyncFailure.label(failed), false);
        }
    }

    private void recordFailure(String key, RuntimeException failed) {
        try {
            failureTransaction.executeWithoutResult(status -> {
                long run = store.beginRun(key);
                Instant checkedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
                store.finishRun(run, key, checkedAt, false, NewsSyncFailure.label(failed), 0, 0);
            });
        } catch (RuntimeException ignored) {
            LOG.warn("Could not persist sync failure state for source {}", key);
        }
    }
}
