package vn.edu.thptphanvanhon.backend.modules.portal;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.function.Function;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

final class PortalJson {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private PortalJson() {
    }

    static Map<String, Object> fields(Object... arguments) {
        Map<String, Object> data = new LinkedHashMap<>();
        for (int index = 0; index < arguments.length; index += 2) {
            data.put((String) arguments[index], arguments[index + 1]);
        }
        return data;
    }

    static Map<String, Object> article(PortalNewsArticle article) {
        Map<String, Object> result = fields("id", article.id(), "title", article.title(), "href", article.href(),
                "photo", article.photo(), "date", article.date());
        optional(result, "section", article.section());
        optional(result, "summary", article.summary());
        optional(result, "sourceName", article.sourceName());
        optional(result, "external", article.external());
        optional(result, "fileCount", article.fileCount());
        optional(result, "photoSource", article.photoSource());
        optional(result, "documentType", article.documentType());
        optional(result, "documentNumber", article.documentNumber());
        optional(result, "topic", article.topic());
        return result;
    }

    static List<Map<String, Object>> articles(List<PortalNewsArticle> values) {
        return values.stream().map(PortalJson::article).toList();
    }

    static List<PortalNewsArticle> readArticles(JsonNode articles) {
        return articles.isArray() ? List.of(JSON.treeToValue(articles, PortalNewsArticle[].class)) : List.of();
    }

    static Map<String, Object> copy(JsonNode node) {
        Map<String, Object> result = new LinkedHashMap<>();
        node.properties().forEach(entry -> result.put(entry.getKey(), entry.getValue()));
        return result;
    }

    static JsonNode publicView(Map<String, Object> data, Function<List<String>, Set<String>> findHidden) {
        JsonNode view = JSON.valueToTree(data);
        Set<String> links = new LinkedHashSet<>();
        collectLinks(view, links);
        Set<String> hidden = findHidden.apply(List.copyOf(links));
        if (!hidden.isEmpty()) {
            if (hidden.contains(view.path("article").path("href").asText(""))) {
                throw new PortalFailure(404, "Không tìm thấy bài viết");
            }
            removeHidden(view, hidden);
        }
        return view;
    }

    private static void collectLinks(JsonNode node, Set<String> links) {
        String href = node.path("href").asText("");
        if (!href.isEmpty()) {
            links.add(href);
        }
        node.forEach(child -> collectLinks(child, links));
    }

    private static void removeHidden(JsonNode node, Set<String> hidden) {
        if (node instanceof ArrayNode array) {
            for (int index = array.size() - 1; index >= 0; index--) {
                JsonNode child = array.get(index);
                if (hidden.contains(child.path("href").asText(""))) {
                    array.remove(index);
                } else {
                    removeHidden(child, hidden);
                }
            }
        } else {
            node.forEach(child -> removeHidden(child, hidden));
        }
    }

    private static void optional(Map<String, Object> data, String key, Object value) {
        if (value != null) {
            data.put(key, value);
        }
    }
}
