package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalNewsStore.StoredItem;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalSourceLoader.LoadedFeeds;


import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@Transactional
class PortalNewsStoreIntegrationTest extends AbstractIntegrationTest {

    private static final String LINK = "https://thptphanvanhon.hcm.edu.vn/tin/ct/99750/9000024";

    @Autowired JdbcTemplate jdbc;
    @Autowired PortalNewsStore store;
    @Autowired PortalNewsCatalog catalog;
    @Autowired PlatformTransactionManager transactions;

    @Test
    void upsertsCanonicalUrlKeepsPerSourcePayloadAndHidesAllCopies() throws Exception {
        String school = "schoolNews";
        String library = "libSchool";
        var loader = mock(PortalSourceLoader.class);
        var sync = new PortalNewsSync(store, loader, transactions);
        when(loader.load(school)).thenReturn(loaded("Tin trường")).thenReturn(loaded("Tin trường đã cập nhật"));
        var libraryItem = new LibraryNewsReader.Item("1234567890abcdef", "Tin thư viện", LINK, NewsSourceRegistry.SCHOOL_NAME,
                NewsSourceRegistry.SCHOOL.toString().replaceFirst("/$", ""), "", 0, "", "");
        when(loader.load(library)).thenReturn(new LoadedFeeds(Map.of("default", List.of(stored(libraryItem))), null));

        resetSource(school);
        resetSource(library);
        sync.refreshIfDue(school);
        sync.refreshIfDue(school);
        verify(loader, times(1)).load(school);
        sync.refreshIfDue(library);
        makeDue(school);
        sync.refreshIfDue(school);

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM external_news_items WHERE external_url = ?", Integer.class, LINK))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT title FROM external_news_items WHERE external_url = ?", String.class, LINK))
                .isEqualTo("Tin trường đã cập nhật");
        assertThat(store.feed(school, "default").decode(PortalNewsArticle.class)).extracting(PortalNewsArticle::title)
                .containsExactly("Tin trường đã cập nhật");
        assertThat(store.feed(library, "default").decode(LibraryNewsReader.Item.class)).containsExactly(libraryItem);

        jdbc.update("UPDATE external_news_items SET hidden = TRUE WHERE external_url = ?", LINK);
        assertThat(store.feed(school, "default").payloads()).isEmpty();
        assertThat(catalog.libraryNews().items()).noneMatch(item -> item.url().equals(LINK));
    }

    @Test
    void failurePreservesStoredArticlesAndReportsCachedSource() throws Exception {
        String school = "schoolNews";
        var loader = mock(PortalSourceLoader.class);
        var sync = new PortalNewsSync(store, loader, transactions);
        when(loader.load(school)).thenReturn(loaded("Tin đã tải")).thenThrow(new NewsSourceHttpClient.SourceStatusException(403));

        resetSource(school);
        sync.refreshIfDue(school);
        var checked = store.sourceStates().get(school).lastSuccessAt();
        makeDue(school);
        sync.refreshIfDue(school);

        assertThat(store.sourceStates().get(school).status()).isEqualTo("FAILED");
        assertThat(store.sourceStates().get(school).lastSuccessAt()).isEqualTo(checked);
        assertThat(jdbc.queryForObject("SELECT failure_count FROM news_sources WHERE key = ?", Integer.class, school))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT status FROM news_sync_runs WHERE source_key = ? ORDER BY id DESC LIMIT 1",
                String.class, school)).isEqualTo("FAILED");
        assertThat(jdbc.queryForObject("SELECT error FROM news_sync_runs WHERE source_key = ? ORDER BY id DESC LIMIT 1",
                String.class, school)).isEqualTo("HTTP 403");
        var listing = catalog.section(NewsSourceRegistry.Section.NEWS, List.of());
        assertThat(listing.sources().getFirst().cached()).isTrue();
        assertThat(listing.sources().getFirst().checkedAt()).isEqualTo(checked.toString());
        assertThat(listing.articles()).anyMatch(item -> item.href().equals(LINK) && item.title().equals("Tin đã tải"));

        // Regression cho lỗi chập chờn cùng clock tick trên Windows: dù last_checked_at trùng last_success_at, trạng thái FAILED vẫn phải báo cached = true
        jdbc.update("UPDATE news_sources SET last_checked_at = last_success_at WHERE key = ?", school);
        var sameTickListing = catalog.section(NewsSourceRegistry.Section.NEWS, List.of());
        assertThat(sameTickListing.sources().getFirst().cached()).isTrue();
    }

    @Test
    void aSecondWorkerSkipsTheLockedSource() throws Exception {
        String key = "cityDocuments";
        resetSource(key);
        assertThat(store.lockIfDue(key)).isTrue();
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var competingWorker = pool.submit(() -> new TransactionTemplate(transactions)
                    .execute(status -> store.lockIfDue(key)));
            assertThat(competingWorker.get(5, TimeUnit.SECONDS)).isFalse();
        }
    }

    private void resetSource(String key) {
        jdbc.update("DELETE FROM news_source_feed_items WHERE source_key = ?", key);
        jdbc.update("DELETE FROM news_sync_runs WHERE source_key = ?", key);
        jdbc.update("DELETE FROM external_news_items WHERE external_url = ?", LINK);
        jdbc.update("""
                UPDATE news_sources
                SET enabled = TRUE, last_checked_at = NULL, last_success_at = NULL,
                    last_status = NULL, last_error = NULL, failure_count = 0
                WHERE key = ?
                """, key);
    }

    private void makeDue(String key) {
        jdbc.update("UPDATE news_sources SET enabled = TRUE, last_checked_at = NULL WHERE key = ?", key);
    }

    private static LoadedFeeds loaded(String title) {
        var row = new PortalNewsArticle("9000024", "99750", title, LINK, null, "27/11/2026", "",
                NewsSourceRegistry.SCHOOL_NAME, null, null, null, null, null, null);
        return new LoadedFeeds(Map.of("default", List.of(new StoredItem(LINK, title, "", null, row.date(), null,
                "NONE", null, null, null, row))), null);
    }

    private static StoredItem stored(LibraryNewsReader.Item article) {
        return new StoredItem(LINK, article.title(), "", null, "", null, "NONE", null, null, null, article);
    }
}
