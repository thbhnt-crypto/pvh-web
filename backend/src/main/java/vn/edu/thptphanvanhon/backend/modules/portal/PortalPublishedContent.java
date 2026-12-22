package vn.edu.thptphanvanhon.backend.modules.portal;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import vn.edu.thptphanvanhon.backend.core.storage.FileStorageService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFile;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentPost;
import vn.edu.thptphanvanhon.backend.modules.content.entity.GalleryItem;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentPostRepository;
import vn.edu.thptphanvanhon.backend.modules.content.repository.GalleryRepository;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Section;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.SCHOOL;
import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.SCHOOL_NAME;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalJson.fields;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.ARTICLE_PATH;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.dateKey;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.firstNonEmpty;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.orEmpty;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.publishedPicture;

@Service
@Transactional(readOnly = true)
public class PortalPublishedContent {

    static final String CMS_PATH_PREFIX = "/ban-tin-truong/";
    static final long CMS_ID_OFFSET = 900_000_000L;

    private static final DateTimeFormatter PORTAL_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm", Locale.ROOT)
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final Pattern DIACRITIC = Pattern.compile("\\p{M}+");
    private static final Pattern SAFE_SLUG = Pattern.compile("[^a-z0-9-]+");
    private static final Pattern YOUTUBE_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");
    private static final Set<String> YOUTUBE_HOSTS = Set.of("youtube.com", "www.youtube.com", "youtu.be");
    private static final Set<String> ALLOWED_IMAGE_MIME = Set.of("image/png", "image/jpeg", "image/webp", "image/gif");

    private final ContentPostRepository posts;
    private final GalleryRepository gallery;
    private final UserRepository users;
    private final StoredFileRepository files;
    private final FileStorageService storage;
    private final boolean enabled;

    @Autowired
    PortalPublishedContent(ContentPostRepository posts, GalleryRepository gallery, UserRepository users,
                           StoredFileRepository files, FileStorageService storage) {
        this.posts = posts;
        this.gallery = gallery;
        this.users = users;
        this.files = files;
        this.storage = storage;
        this.enabled = true;
    }

    private PortalPublishedContent() {
        this.posts = null;
        this.gallery = null;
        this.users = null;
        this.files = null;
        this.storage = null;
        this.enabled = false;
    }

    static PortalPublishedContent disabled() {
        return new PortalPublishedContent();
    }

    boolean isEnabled() {
        return enabled;
    }

    record MediaSet(List<GalleryItem> images, List<GalleryItem> videos) {
        boolean hasImage(ContentPost post) {
            return post.getImageFileId() != null || !images.isEmpty();
        }

        boolean hasVideo() {
            return !videos.isEmpty();
        }
    }

    record Entry(ContentPost post, MediaSet media, PortalNewsArticle article) {
    }

    Optional<Long> parsePostId(URI address) {
        if (!enabled || address == null || !SCHOOL.getHost().equalsIgnoreCase(address.getHost())) {
            return Optional.empty();
        }
        String path = orEmpty(address.getRawPath());
        if (!path.startsWith(CMS_PATH_PREFIX)) {
            return Optional.empty();
        }
        Matcher matcher = ARTICLE_PATH.matcher(path);
        if (!matcher.find()) {
            return Optional.empty();
        }
        try {
            long numericId = Long.parseLong(matcher.group(2));
            return numericId > CMS_ID_OFFSET ? Optional.of(numericId - CMS_ID_OFFSET) : Optional.empty();
        } catch (NumberFormatException ignored) {
            return Optional.empty();
        }
    }

    List<PortalNewsArticle> forSection(Section section) {
        if (!enabled || section == null) {
            return List.of();
        }
        return loadVisibleEntries().stream()
                .filter(entry -> matchesSection(entry.post(), section, entry.media().hasVideo()))
                .map(Entry::article)
                .toList();
    }

    List<PortalNewsArticle> forCategoryPath(String path, String key, String sort) {
        if (!enabled || path == null) {
            return List.of();
        }
        String normalizedPath = path.replaceFirst("/$", "");
        String foldedKey = fold(orEmpty(key).trim());
        List<PortalNewsArticle> matched = new ArrayList<>(loadVisibleEntries().stream()
                .filter(entry -> matchesCategoryPath(entry.post(), normalizedPath))
                .filter(entry -> foldedKey.isEmpty() || matchesSearch(entry.post(), entry.media(), foldedKey))
                .map(Entry::article)
                .toList());
        if ("cu".equals(sort)) {
            matched = matched.reversed();
        }
        return List.copyOf(matched);
    }

    List<PortalNewsArticle> forPhotoLibrary() {
        if (!enabled) {
            return List.of();
        }
        return loadVisibleEntries().stream()
                .filter(entry -> entry.media().hasImage(entry.post()))
                .map(Entry::article)
                .toList();
    }

    List<PortalNewsArticle> search(String query) {
        if (!enabled) {
            return List.of();
        }
        String folded = fold(orEmpty(query).trim());
        if (folded.isEmpty()) {
            return List.of();
        }
        return loadVisibleEntries().stream()
                .filter(entry -> matchesSearch(entry.post(), entry.media(), folded))
                .map(Entry::article)
                .limit(32)
                .toList();
    }

    Map<String, Object> augmentHome(Map<String, Object> baseHome) {
        if (!enabled) {
            return baseHome;
        }
        List<Entry> visible = loadVisibleEntries();
        Instant latestCms = posts.findLatestUpdatedAt();
        if (visible.isEmpty() && latestCms == null) {
            return baseHome;
        }

        Map<String, Object> result = new LinkedHashMap<>(baseHome);
        List<Map<String, Object>> baseSchool = copyArticleMaps(baseHome.get("school"));
        List<Entry> schoolEntries = visible.stream()
                .filter(entry -> !"DEPARTMENT_FEED".equalsIgnoreCase(entry.post().getChannel()))
                .toList();
        List<Entry> departmentEntries = visible.stream()
                .filter(entry -> "DEPARTMENT_FEED".equalsIgnoreCase(entry.post().getChannel()))
                .toList();

        List<Map<String, Object>> featuredCms = new ArrayList<>();
        List<Map<String, Object>> chronological = new ArrayList<>();
        for (Entry entry : schoolEntries) {
            Map<String, Object> mapped = PortalJson.article(entry.article());
            mapped.remove("sourceName");
            if (entry.post().isFeatured()) {
                featuredCms.add(mapped);
            } else {
                chronological.add(mapped);
            }
        }
        chronological.addAll(baseSchool);
        chronological.sort(Comparator.comparing((Map<String, Object> item) -> dateKey(stringField(item.get("date")))).reversed());

        Map<String, Map<String, Object>> mergedSchool = new LinkedHashMap<>();
        for (Map<String, Object> item : featuredCms) {
            mergedSchool.put(firstNonEmpty(stringField(item.get("href")), stringField(item.get("id"))), item);
        }
        for (Map<String, Object> item : chronological) {
            mergedSchool.putIfAbsent(firstNonEmpty(stringField(item.get("href")), stringField(item.get("id"))), item);
        }
        result.put("school", List.copyOf(mergedSchool.values()));

        if (!departmentEntries.isEmpty()) {
            Map<String, Object> department = copyMap(baseHome.get("department"));
            List<Map<String, Object>> existingTab = copyArticleMaps(department.get("Tin tức"));
            List<Map<String, Object>> mergedTab = new ArrayList<>();
            for (Entry entry : departmentEntries) {
                mergedTab.add(fields(
                        "id", entry.article().id(),
                        "section", entry.article().section(),
                        "title", entry.article().title(),
                        "date", entry.article().date(),
                        "href", entry.article().href()));
            }
            mergedTab.addAll(existingTab);
            department.put("Tin tức", List.copyOf(mergedTab));
            result.put("department", department);
        }

        String updatedCheckedAt = newestIsoTimestamp(stringField(baseHome.get("checkedAt")), latestCms);
        if (!updatedCheckedAt.isEmpty()) {
            result.put("checkedAt", updatedCheckedAt);
        }
        return result;
    }

    Map<String, Object> articleDetail(long postId) {
        if (!enabled) {
            throw new PortalFailure(404, "Không tìm thấy bài viết");
        }
        Instant now = Instant.now();
        ContentPost post = posts.findByIdWithCategory(postId)
                .filter(candidate -> ContentService.visible(candidate, now))
                .orElseThrow(() -> new PortalFailure(404, "Không tìm thấy bài viết"));
        MediaSet media = partitionMedia(gallery.findByPostIdOrderByIdAsc(post.getId()));
        String href = portalHref(post);
        String coverPhoto = post.getImageFileId() == null ? null : assetPath(post.getImageFileId());
        String authorName = post.getAuthorId() == null ? "" : users.findById(post.getAuthorId())
                .map(User::getFullName)
                .orElse("");
        String categoryName = post.getCategory().getName();
        String metaSummary = SCHOOL_NAME + " · " + categoryName;

        List<Map<String, String>> images = media.images().stream()
                .map(item -> {
                    String caption = orEmpty(item.getCaption());
                    return Map.of(
                            "src", assetPath(item.getFileId()),
                            "alt", firstNonEmpty(caption, post.getTitle()),
                            "caption", caption);
                })
                .toList();

        List<Map<String, String>> videos = media.videos().stream()
                .flatMap(item -> extractYouTubeId(item.getVideoUrl()).stream().map(videoId -> Map.of(
                        "url", item.getVideoUrl(),
                        "embedUrl", "https://www.youtube-nocookie.com/embed/" + videoId,
                        "caption", orEmpty(item.getCaption()))))
                .toList();

        List<Map<String, String>> contentLinks = externalSourceLink(post.getSourceUrl())
                .map(url -> List.of(Map.of("title", "Nguồn tham khảo", "href", url)))
                .orElse(List.of());

        List<PortalNewsArticle> related = loadVisibleEntries().stream()
                .filter(entry -> !entry.post().getId().equals(post.getId()))
                .sorted(Comparator.comparing((Entry entry) -> !entry.post().getCategory().getId().equals(post.getCategory().getId())))
                .map(Entry::article)
                .limit(6)
                .toList();

        return fields(
                "title", post.getTitle(),
                "href", href,
                "date", formatDate(post.getPublishedAt()),
                "photo", coverPhoto,
                "summary", post.getSummary(),
                "content", post.getContent(),
                "author", authorName,
                "categoryLabel", categoryName,
                "views", metaSummary,
                "cms", true,
                "related", PortalJson.articles(related),
                "qr", "",
                "files", List.of(),
                "images", images,
                "videos", videos,
                "contentLinks", contentLinks);
    }

    SchoolPortalService.Binary loadPhoto(long postId, String articleHref, NewsSourceHttpClient http) {
        if (!enabled) {
            return null;
        }
        Instant now = Instant.now();
        Optional<ContentPost> visible = posts.findByIdWithCategory(postId)
                .filter(candidate -> ContentService.visible(candidate, now));
        if (visible.isEmpty()) {
            return null;
        }
        ContentPost post = visible.get();
        MediaSet media = partitionMedia(gallery.findByPostIdOrderByIdAsc(post.getId()));
        UUID fileId = post.getImageFileId();
        if (fileId == null && !media.images().isEmpty()) {
            fileId = media.images().getFirst().getFileId();
        }
        if (fileId != null) {
            Optional<StoredFile> stored = files.findById(fileId);
            if (stored.isEmpty()) {
                return null;
            }
            String mime = orEmpty(stored.get().getContentType()).toLowerCase(Locale.ROOT);
            if (!ALLOWED_IMAGE_MIME.contains(mime)) {
                return null;
            }
            try (InputStream stream = storage.getFileContent(fileId)) {
                byte[] bytes = stream.readAllBytes();
                if (bytes.length == 0) {
                    return null;
                }
                return new SchoolPortalService.Binary(bytes, mime, assetPath(fileId), articleHref);
            } catch (Exception ignored) {
                return null;
            }
        }
        if (http != null && !media.videos().isEmpty()) {
            Optional<String> videoId = extractYouTubeId(media.videos().getFirst().getVideoUrl());
            if (videoId.isPresent()) {
                URI thumb = URI.create("https://i.ytimg.com/vi/" + videoId.get() + "/hqdefault.jpg");
                try {
                    var fetched = http.binary(thumb, uri -> publishedPicture(uri.toString(), SCHOOL) != null,
                            Duration.ofSeconds(5), "image/*", 2_000_000);
                    String mime = SchoolPortalService.imageType(fetched.content());
                    if (mime != null) {
                        return new SchoolPortalService.Binary(fetched.content(), mime, fetched.address().toString(), articleHref);
                    }
                } catch (IOException | InterruptedException ignored) {
                    if (ignored instanceof InterruptedException) {
                        Thread.currentThread().interrupt();
                    }
                }
            }
        }
        return null;
    }

    String newestCheckedAt(String existing) {
        if (!enabled) {
            return existing;
        }
        return newestIsoTimestamp(existing, posts.findLatestUpdatedAt());
    }

    static String portalId(long postId) {
        return Long.toString(CMS_ID_OFFSET + postId);
    }

    public static String portalPath(ContentPost post) {
        String slug = safeSlug(post.getSlug());
        return CMS_PATH_PREFIX + slug + "/ct/" + primarySectionId(post) + "/" + portalId(post.getId());
    }

    static String portalHref(ContentPost post) {
        return SCHOOL + portalPath(post).substring(1);
    }

    static String primarySectionId(ContentPost post) {
        String categoryId = orEmpty(post.getCategory().getId()).toUpperCase(Locale.ROOT);
        String channel = orEmpty(post.getChannel()).toUpperCase(Locale.ROOT);
        if ("CULTURE".equals(channel) || "KHONG_GIAN_VAN_HOA".equals(categoryId)) {
            return "99809";
        }
        return switch (categoryId) {
            case "TUYEN_SINH" -> "99766";
            case "DOAN_THE" -> "99755";
            case "VAN_BAN" -> "99751";
            case "GIOI_THIEU" -> "99749";
            case "HOC_TAP", "CHUYEN_MON" -> "99754";
            case "LICH_CONG_TAC" -> "99753";
            case "THONG_BAO" -> "99765";
            default -> "ANNOUNCEMENT".equals(channel) ? "99765" : "99750";
        };
    }

    static Optional<String> extractYouTubeId(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return Optional.empty();
        }
        try {
            URI uri = URI.create(rawUrl.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null) {
                return Optional.empty();
            }
            String host = uri.getHost().toLowerCase(Locale.ROOT);
            if (!YOUTUBE_HOSTS.contains(host)) {
                return Optional.empty();
            }
            String candidate = null;
            String path = orEmpty(uri.getPath());
            if ("youtu.be".equals(host)) {
                String trimmed = path.startsWith("/") ? path.substring(1) : path;
                int slash = trimmed.indexOf('/');
                candidate = slash >= 0 ? trimmed.substring(0, slash) : trimmed;
            } else if ("/watch".equals(path)) {
                candidate = PortalUrls.queryValue(uri, "v");
            } else if (path.startsWith("/embed/") || path.startsWith("/shorts/") || path.startsWith("/live/")) {
                String[] parts = path.split("/");
                if (parts.length >= 3) {
                    candidate = parts[2];
                }
            }
            return candidate != null && YOUTUBE_ID.matcher(candidate).matches()
                    ? Optional.of(candidate)
                    : Optional.empty();
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
    }

    private List<Entry> loadVisibleEntries() {
        List<ContentPost> visible = posts.findAllPublicVisible(Instant.now());
        if (visible.isEmpty()) {
            return List.of();
        }
        List<Long> ids = visible.stream().map(ContentPost::getId).toList();
        Map<Long, List<GalleryItem>> galleryByPost = new LinkedHashMap<>();
        for (GalleryItem item : gallery.findByPostIdInOrderByIdAsc(ids)) {
            galleryByPost.computeIfAbsent(item.getPostId(), ignored -> new ArrayList<>()).add(item);
        }
        List<Entry> entries = new ArrayList<>(visible.size());
        for (ContentPost post : visible) {
            MediaSet media = partitionMedia(galleryByPost.getOrDefault(post.getId(), List.of()));
            entries.add(new Entry(post, media, toPortalArticle(post, media)));
        }
        return List.copyOf(entries);
    }

    private static MediaSet partitionMedia(List<GalleryItem> items) {
        List<GalleryItem> images = new ArrayList<>();
        List<GalleryItem> videos = new ArrayList<>();
        for (GalleryItem item : items) {
            if (item.getFileId() != null) {
                images.add(item);
            } else if (extractYouTubeId(item.getVideoUrl()).isPresent()) {
                videos.add(item);
            }
        }
        return new MediaSet(List.copyOf(images), List.copyOf(videos));
    }

    private static PortalNewsArticle toPortalArticle(ContentPost post, MediaSet media) {
        String photo = resolveListingPhoto(post, media);
        String date = formatDate(post.getPublishedAt());
        String categoryId = orEmpty(post.getCategory().getId()).toUpperCase(Locale.ROOT);
        OfficialNewsSections.DocumentFields docFields = "VAN_BAN".equals(categoryId)
                ? OfficialNewsSections.documentFields(post.getTitle())
                : null;
        return new PortalNewsArticle(
                portalId(post.getId()),
                primarySectionId(post),
                post.getTitle(),
                portalHref(post),
                photo,
                date,
                post.getSummary(),
                SCHOOL_NAME,
                null,
                null,
                null,
                docFields == null ? null : docFields.documentType(),
                docFields == null ? null : docFields.documentNumber(),
                null);
    }

    private static String resolveListingPhoto(ContentPost post, MediaSet media) {
        if (post.getImageFileId() != null) {
            return assetPath(post.getImageFileId());
        }
        if (!media.images().isEmpty()) {
            return assetPath(media.images().getFirst().getFileId());
        }
        if (!media.videos().isEmpty()) {
            return extractYouTubeId(media.videos().getFirst().getVideoUrl())
                    .map(id -> "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg")
                    .orElse("");
        }
        return "";
    }

    private static boolean matchesSection(ContentPost post, Section section, boolean hasVideo) {
        String cat = orEmpty(post.getCategory().getId()).toUpperCase(Locale.ROOT);
        String ch = orEmpty(post.getChannel()).toUpperCase(Locale.ROOT);
        return switch (section) {
            case NEWS -> true;
            case VIDEO -> hasVideo;
            case UNIONS -> "DOAN_THE".equals(cat);
            case ADMISSIONS -> "TUYEN_SINH".equals(cat);
            case CULTURE -> "CULTURE".equals(ch) || "KHONG_GIAN_VAN_HOA".equals(cat);
            case DOCUMENTS -> "VAN_BAN".equals(cat);
            case LEGAL -> "PHAP_CHE".equals(cat);
            case PREVENTION -> "PHONG_CHONG".equals(cat);
            case INVITATIONS -> "THU_MOI".equals(cat);
            case AWARENESS -> false;
        };
    }

    private static boolean matchesCategoryPath(ContentPost post, String normalizedPath) {
        String cat = orEmpty(post.getCategory().getId()).toUpperCase(Locale.ROOT);
        String ch = orEmpty(post.getChannel()).toUpperCase(Locale.ROOT);
        return switch (normalizedPath) {
            case "/thong-bao/c/99765", "/thongbao" -> "THONG_BAO".equals(cat) || "ANNOUNCEMENT".equals(ch);
            case "/hoat-dong-chuyen-mon/c/99754" -> "HOC_TAP".equals(cat) || "CHUYEN_MON".equals(cat);
            case "/gioi-thieu/c/99749" -> "GIOI_THIEU".equals(cat);
            case "/lich-cong-tac/c/99753" -> "LICH_CONG_TAC".equals(cat);
            default -> false;
        };
    }

    private static boolean matchesSearch(ContentPost post, MediaSet media, String foldedQuery) {
        StringBuilder haystack = new StringBuilder();
        haystack.append(orEmpty(post.getTitle())).append(' ')
                .append(orEmpty(post.getSummary())).append(' ')
                .append(orEmpty(post.getContent())).append(' ')
                .append(orEmpty(post.getCategory().getName())).append(' ');
        for (GalleryItem item : media.images()) {
            haystack.append(orEmpty(item.getCaption())).append(' ');
        }
        for (GalleryItem item : media.videos()) {
            haystack.append(orEmpty(item.getCaption())).append(' ');
        }
        String foldedHaystack = fold(haystack.toString());
        if (foldedHaystack.contains(foldedQuery)) {
            return true;
        }
        String[] words = foldedQuery.split("\\s+");
        for (String word : words) {
            if (!word.isEmpty() && !foldedHaystack.contains(word)) {
                return false;
            }
        }
        return words.length > 0;
    }

    private static Optional<String> externalSourceLink(String sourceUrl) {
        if (sourceUrl == null || sourceUrl.isBlank()) {
            return Optional.empty();
        }
        try {
            URI uri = URI.create(sourceUrl.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null) {
                return Optional.empty();
            }
            String normalizedPath = orEmpty(uri.getRawPath()).replaceFirst("/$", "");
            if (SCHOOL.getHost().equalsIgnoreCase(uri.getHost()) && normalizedPath.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(uri.toString());
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
    }

    private static String assetPath(UUID fileId) {
        return "/api/v1/public/assets/" + fileId;
    }

    private static String formatDate(Instant publishedAt) {
        return publishedAt == null ? "" : PORTAL_DATE.format(publishedAt);
    }

    private static String safeSlug(String raw) {
        String cleaned = SAFE_SLUG.matcher(orEmpty(raw).toLowerCase(Locale.ROOT)).replaceAll("-")
                .replaceAll("-{2,}", "-")
                .replaceAll("^-|-$", "");
        return cleaned.isEmpty() ? "bai-viet" : cleaned;
    }

    private static String fold(String text) {
        return DIACRITIC.matcher(Normalizer.normalize(orEmpty(text).toLowerCase(Locale.ROOT), Normalizer.Form.NFD))
                .replaceAll("")
                .replace("đ", "d");
    }

    private static String newestIsoTimestamp(String existing, Instant cmsUpdatedAt) {
        if (cmsUpdatedAt == null) {
            return orEmpty(existing);
        }
        if (existing == null || existing.isBlank()) {
            return cmsUpdatedAt.toString();
        }
        try {
            Instant parsed = Instant.parse(existing);
            return cmsUpdatedAt.isAfter(parsed) ? cmsUpdatedAt.toString() : existing;
        } catch (Exception ignored) {
            return cmsUpdatedAt.toString();
        }
    }

    private static String stringField(Object value) {
        if (value == null) {
            return "";
        }
        if (value instanceof JsonNode node) {
            return node.asText("");
        }
        return value.toString();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> copyArticleMaps(Object value) {
        List<Map<String, Object>> result = new ArrayList<>();
        if (value instanceof JsonNode node && node.isArray()) {
            for (PortalNewsArticle article : PortalJson.readArticles(node)) {
                Map<String, Object> mapped = PortalJson.article(article);
                mapped.remove("sourceName");
                result.add(mapped);
            }
            return result;
        }
        if (value instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Map<?, ?> map) {
                    result.add(new LinkedHashMap<>((Map<String, Object>) map));
                } else if (item instanceof JsonNode jsonNode && jsonNode.isObject()) {
                    result.add(PortalJson.copy(jsonNode));
                }
            }
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> copyMap(Object value) {
        if (value instanceof JsonNode node && node.isObject()) {
            return PortalJson.copy(node);
        }
        if (value instanceof Map<?, ?> map) {
            return new LinkedHashMap<>((Map<String, Object>) map);
        }
        return new LinkedHashMap<>();
    }
}
