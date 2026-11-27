package vn.edu.thptphanvanhon.backend.modules.portal;

import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;

public final class OfficialNewsReader {

    private final NewsSourceHttpClient client;
    private final OfficialNewsParser parser;

    public OfficialNewsReader(NewsSourceHttpClient client, OfficialNewsParser parser) {
        this.client = client;
        this.parser = parser;
    }

    public List<PortalNewsArticle> load(NewsSourceRegistry.Feed feed) throws IOException, InterruptedException {
        return load(feed, client.fetch(feed.source().url()));
    }

    List<PortalNewsArticle> load(NewsSourceRegistry.Feed feed, String content) throws IOException, InterruptedException {
        List<PortalNewsArticle> articles = parser.parse(feed, content);
        if (articles.isEmpty() && feed.source() != NewsSourceRegistry.Source.SCHOOL_DOCUMENTS) {
            throw new IOException("Nguồn không có bản tin phù hợp");
        }
        if (feed.cityMode() != NewsSourceRegistry.CityMode.NEWS) {
            return articles;
        }

        List<PortalNewsArticle> enriched = new ArrayList<>(articles);
        for (int index = 0; index < Math.min(6, articles.size()); index++) {
            PortalNewsArticle article = articles.get(index);
            URI address = URI.create(article.href());
            if (!article.photo().isEmpty() || !client.allows(address)) {
                continue;
            }
            try {
                String cover = parser.publishedCover(client.fetch(address), address);
                if (cover != null) {
                    enriched.set(index, article.withCover(cover));
                }
            } catch (IOException ignored) {
                // Keep the list entry available when its optional cover cannot be loaded.
            }
        }
        return List.copyOf(enriched);
    }
}
