package vn.edu.thptphanvanhon.backend.modules.portal;

import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.SCHOOL;
import static vn.edu.thptphanvanhon.backend.modules.portal.PortalMarkup.*;

final class PortalUrls {

    private static final Pattern CATEGORY = insensitive("^/(?:[a-z0-9-]+/c/\\d+|van-ban/vbplus/\\d+/0/0/0|tuyen-truyen-hoc-duong|lienhe|thongbao|thumoi|bacongkhai)/?$");
    private static final Pattern DECIMAL = Pattern.compile("[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?");
    private static final Pattern WHITESPACE = Pattern.compile("^[\\s\\p{Z}\\uFEFF]+|[\\s\\p{Z}\\uFEFF]+$");
    private static final Map<String, Pattern> PUBLIC_PATHS = Map.of(
            "vqa.moet.gov.vn", Pattern.compile("/vi/news/[\\w/-]+\\.html"),
            "doanthanhnien.vn", Pattern.compile("/chi-tiet/[\\w-]+-\\d+"),
            "dtn01.myportal.vn", Pattern.compile("/tin-tuc/[\\w-]+"),
            "hochiminh.vn", Pattern.compile("/[\\w-]+/[\\w-]+(?:\\.html|-\\d+)"),
            "hcdc.vn", Pattern.compile("/[^/]+\\.html"),
            "www.hcdc.vn", Pattern.compile("/[^/]+\\.html"));
    private static final Set<URI> DIRECT_PAGES = Set.of(SCHOOL, SCHOOL.resolve("/rsskhoitruong.aspx?kt=1"));

    private PortalUrls() {
    }

    static URI schoolPage(String value, boolean detail, boolean queryAllowed) {
        URI address = url(value, SCHOOL, SCHOOL.getHost()::equals);
        if (address == null || !queryAllowed && address.getRawQuery() != null && !address.getRawQuery().isEmpty()) {
            return null;
        }
        Pattern pattern = detail ? ARTICLE_PATH : CATEGORY;
        return pattern.matcher(address.getRawPath()).find() ? address : null;
    }

    static boolean schoolFetch(URI uri) {
        if (uri == null || !SCHOOL.getHost().equals(uri.getHost())) {
            return false;
        }
        String path = uri.getRawPath();
        return DIRECT_PAGES.contains(uri) || path.equals("/Timkiem") || SchoolPortalParser.SERVICES.containsKey(path)
                || CATEGORY.matcher(path).matches() || ARTICLE_PATH.matcher(path).find();
    }

    static URI publicArticle(String input) {
        URI uri = url(input, SCHOOL, host -> schoolNetwork(host) || host.equals("hcm.edu.vn") || PUBLIC_PATHS.containsKey(host));
        if (uri == null || uri.getRawQuery() != null && !uri.getRawQuery().isEmpty()) {
            return null;
        }
        Pattern path = PUBLIC_PATHS.get(uri.getHost());
        return (path == null ? ARTICLE_PATH.matcher(uri.getRawPath()).find() : path.matcher(uri.getRawPath()).matches()) ? uri : null;
    }

    static URI query(URI address, Map<String, String> parameters) {
        if (parameters.isEmpty()) {
            return address;
        }
        String values = parameters.entrySet().stream().map(entry ->
                URLEncoder.encode(entry.getKey(), StandardCharsets.UTF_8) + "="
                        + URLEncoder.encode(entry.getValue(), StandardCharsets.UTF_8)).collect(Collectors.joining("&"));
        return URI.create(withoutQuery(address) + "?" + values);
    }

    static String queryValue(URI uri, String key) {
        for (String entry : orEmpty(uri.getRawQuery()).split("&")) {
            String[] pair = entry.split("=", 2);
            if (key.equals(decodeQuery(pair[0]))) {
                return pair.length > 1 ? decodeQuery(pair[1]) : "";
            }
        }
        return null;
    }

    private static String decodeQuery(String value) {
        try {
            return URLDecoder.decode(value, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException malformed) {
            return value;
        }
    }

    static int documentIndex(String value) {
        String number = trim(value);
        if (number.isEmpty()) {
            return 0;
        }
        try {
            if (number.matches("0[xX][0-9a-fA-F]+|0[bB][01]+|0[oO][0-7]+")) {
                int radix = switch (Character.toLowerCase(number.charAt(1))) {
                    case 'x' -> 16;
                    case 'b' -> 2;
                    default -> 8;
                };
                int index = Integer.parseInt(number.substring(2), radix);
                return index <= 7 ? index : -1;
            }
            if (DECIMAL.matcher(number).matches()) {
                double index = Double.parseDouble(number);
                return index >= 0 && index <= 7 && index == Math.floor(index) ? (int) index : -1;
            }
        } catch (NumberFormatException ignored) {
            // The index exceeded the valid integer range.
        }
        return -1;
    }

    static String limitedParameter(String value) {
        String text = trim(value);
        return text.substring(0, Math.min(text.length(), 120));
    }

    static String trim(String text) {
        return WHITESPACE.matcher(orEmpty(text)).replaceAll("");
    }
}
