package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;

@Component
class PortalSeed {

    final JsonNode site;
    private final JsonNode feeds;
    private static final JsonMapper JSON = JsonMapper.builder().build();

    PortalSeed() {
        site = read("snapshot.json");
        feeds = read("official-updates.json").path("feeds");
    }

    Feed feed(String key) {
        JsonNode seed = feeds.path(key);
        List<PortalNewsArticle> articles = seed.path("articles").isArray()
                ? List.of(JSON.treeToValue(seed.path("articles"), PortalNewsArticle[].class))
                : List.of();
        return new Feed(articles, seed.path("checkedAt").asText(null));
    }

    record Feed(List<PortalNewsArticle> articles, String checkedAt) {
    }

    private static JsonNode read(String file) {
        try (InputStream input = new ClassPathResource("portal/" + file).getInputStream()) {
            return JSON.readTree(input);
        } catch (IOException failure) {
            throw new IllegalStateException("Thiếu dữ liệu cổng thông tin " + file, failure);
        }
    }
}
