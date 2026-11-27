package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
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

    private final PortalNewsStore store;
    private final PortalSourceLoader loader;
    private final TransactionTemplate transaction;

    PortalNewsSync(PortalNewsStore store, PortalSourceLoader loader, PlatformTransactionManager transactions) {
        this.store = store;
        this.loader = loader;
        this.transaction = new TransactionTemplate(transactions);
    }

    void refreshIfDue(String key) {
        transaction.executeWithoutResult(status -> {
            if (!store.lockIfDue(key)) {
                return;
            }
            long run = store.beginRun(key);
            LoadedFeeds loaded;
            try {
                loaded = loader.load(key);
            } catch (IOException | IllegalArgumentException failed) {
                loaded = new LoadedFeeds(Map.of(), "Không lấy được dữ liệu nguồn");
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                status.setRollbackOnly();
                return;
            }
            Instant checkedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
            Map<String, List<StoredItem>> feeds = loaded.feeds();
            int found = (int) feeds.values().stream().flatMap(List::stream).map(StoredItem::url).distinct().count();
            int created = store.replaceFeeds(key, feeds, checkedAt);
            store.finishRun(run, key, checkedAt, !feeds.isEmpty(), loaded.error(), found, created);
        });
    }
}
