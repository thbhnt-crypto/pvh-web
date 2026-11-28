package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Feed;
import vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Section;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalNewsStore.FeedState;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalNewsStore.SourceState;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
class PortalNewsCatalog {

    record SourceStatus(String name, String href, String checkedAt, boolean cached) {
    }

    record SectionResult(List<PortalNewsArticle> articles, List<SourceStatus> sources, String checkedAt, boolean cached) {
    }

    record LibraryResult(List<LibraryNewsReader.Item> items, List<LibraryNewsReader.Item> homeItems,
                         long checkedAt, List<String> failures) {
    }

    private final PortalNewsStore store;
    private final PortalSeed seed;

    PortalNewsCatalog(PortalNewsStore store, PortalSeed seed) {
        this.store = store;
        this.seed = seed;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public SectionResult section(Section section, List<PortalNewsArticle> local) {
        Map<Feed, List<PortalNewsArticle>> feeds = new LinkedHashMap<>();
        List<SourceStatus> sources = new ArrayList<>();
        Map<String, SourceState> states = store.sourceStates();
        for (Feed feed : section.feeds()) {
            String key = feed.source().key();
            SourceState source = states.get(key);
            FeedState stored = store.feed(key, PortalSourceLoader.mode(feed));
            Instant lastSync = stored.lastSync();
            if (lastSync == null && source != null && feed.source() == NewsSourceRegistry.Source.SCHOOL_DOCUMENTS) {
                lastSync = source.lastSuccessAt();
            }
            boolean fresh = source != null && source.enabled() && "OK".equals(source.status())
                    && lastSync != null && lastSync.equals(source.lastCheckedAt());
            if (lastSync == null) {
                PortalSeed.Feed fallback = seed.feed(feed.key());
                feeds.put(feed, visible(fallback.articles()));
                sources.add(new SourceStatus(feed.source().displayName(), feed.source().url().toString(),
                        fallback.checkedAt(), true));
            } else {
                feeds.put(feed, stored.decode(PortalNewsArticle.class));
                sources.add(new SourceStatus(source.name(), source.url(), lastSync.toString(), !fresh));
            }
        }
        String checkedAt = sources.stream().map(SourceStatus::checkedAt).filter(Objects::nonNull)
                .max(Comparator.naturalOrder()).orElse(null);
        return new SectionResult(OfficialNewsSections.assemble(section, visible(local), feeds), List.copyOf(sources),
                checkedAt, sources.stream().allMatch(SourceStatus::cached));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public LibraryResult libraryNews() {
        Map<String, SourceState> states = store.sourceStates();
        List<LibraryNewsReader.Item> articles = new ArrayList<>();
        List<String> failures = new ArrayList<>();
        long checkedAt = 0;
        for (LibraryNewsReader.Source source : LibraryNewsReader.Source.values()) {
            SourceState state = states.get(source.key());
            articles.addAll(store.feed(source.key(), "default").decode(LibraryNewsReader.Item.class));
            if (state != null && state.lastCheckedAt() != null) {
                checkedAt = Math.max(checkedAt, state.lastCheckedAt().getEpochSecond());
                if ("FAILED".equals(state.status())) {
                    failures.add(source.displayName());
                }
            }
        }
        List<LibraryNewsReader.Item> sorted = articles.stream()
                .sorted(Comparator.comparingDouble(LibraryNewsReader.Item::timestamp).reversed()).limit(80).toList();
        return new LibraryResult(sorted, LibraryNewsReader.homeItems(sorted), checkedAt, List.copyOf(failures));
    }

    Set<String> hiddenUrls(List<String> hrefs) {
        return store.hiddenUrls(hrefs);
    }

    boolean hidden(String href) {
        return hiddenUrls(List.of(href)).contains(href);
    }

    private List<PortalNewsArticle> visible(List<PortalNewsArticle> articles) {
        Set<String> hidden = hiddenUrls(articles.stream().map(PortalNewsArticle::href).toList());
        return hidden.isEmpty() ? articles : articles.stream().filter(article -> !hidden.contains(article.href())).toList();
    }
}
