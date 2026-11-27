package vn.edu.thptphanvanhon.backend.modules.portal;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.Reader.*;

public final class NewsSourceRegistry {

    public static final String SCHOOL_NAME = "Trường THPT Phan Văn Hớn";
    public static final URI SCHOOL = URI.create("https://thptphanvanhon.hcm.edu.vn/");
    private static final String CITY_NAME = "Sở GD&ĐT TP.HCM và các đơn vị trực thuộc";

    private NewsSourceRegistry() {
    }

    public enum Kind { RSS, HTML }

    public enum Reader {
        SCHOOL_RSS, MINISTRY_RSS, DEPARTMENT_HOME, DOCUMENT_TABLE, SCHOOL_SECTION,
        YOUTH_LIST, SCHOOL_SAFETY, HEALTH_LIST, CULTURE_LIST
    }

    public enum Source {
        SCHOOL_NEWS("schoolNews", SCHOOL_NAME, SCHOOL + "rsskhoitruong.aspx?kt=1", Kind.RSS, SCHOOL_RSS, ""),
        SCHOOL_DOCUMENTS("schoolDocuments", SCHOOL_NAME, SCHOOL + "rsskhoitruong.aspx?kt=2", Kind.RSS, SCHOOL_RSS, ""),
        CITY("city", CITY_NAME, SCHOOL.toString(), Kind.HTML, DEPARTMENT_HOME, ""),
        CITY_DOCUMENTS("cityDocuments", CITY_NAME, SCHOOL + "tinsogd/rss/vb", Kind.HTML, DOCUMENT_TABLE, ""),
        MINISTRY("ministry", "Cục Quản lý chất lượng · Bộ GD&ĐT", "https://vqa.moet.gov.vn/vi/news/rss/", Kind.RSS, MINISTRY_RSS, ""),
        NGUYEN_DU("nguyenDu", "Trường THPT Nguyễn Du", "https://thptnguyendu.hcm.edu.vn/tin-video/c/62774", Kind.HTML, SCHOOL_SECTION, "/tin-video/"),
        NAM_SAI_GON("namSaiGon", "Trường TH, THCS và THPT Nam Sài Gòn", "https://thptnamsaigon.hcm.edu.vn/tin-video/c/71884/1", Kind.HTML, SCHOOL_SECTION, "/tin-video/"),
        NAM_SAI_GON_YOUTH("namSaiGonYouth", "Đoàn trường Nam Sài Gòn", "https://thptnamsaigon.hcm.edu.vn/doan-truong/c/100335", Kind.HTML, SCHOOL_SECTION, "/doan-truong/"),
        YOUTH("youth", "Trung ương Đoàn TNCS Hồ Chí Minh", "https://doanthanhnien.vn/danh-muc/chuyen-muc-938", Kind.HTML, YOUTH_LIST, ""),
        YOUTH_CITY("youthCity", "Thành Đoàn TP.HCM", "https://dtn01.myportal.vn/tin-tuc/chuyen-muc/phong-trao-chuong-trinh-3963", Kind.HTML, YOUTH_LIST, ""),
        SCHOOL_SAFETY("schoolSafety", "Phòng Học sinh, sinh viên · Sở GD&ĐT TP.HCM", "https://hssv.hcm.edu.vn/", Kind.HTML, Reader.SCHOOL_SAFETY, ""),
        TRUONG_CHINH_LAW("truongChinhLaw", "Trường THPT Trường Chinh", "https://thpttruongchinh.hcm.edu.vn/nam-hoc-2026-2027/c/100060", Kind.HTML, SCHOOL_SECTION, "/nam-hoc-2026-2027/"),
        HEALTH_EDUCATION("healthEducation", "Trung tâm Kiểm soát bệnh tật TP.HCM", "https://hcdc.vn/category/van-de-suc-khoe/hivaids/", Kind.HTML, HEALTH_LIST, ""),
        CULTURE("culture", "Trang thông tin điện tử Hồ Chí Minh", "https://hochiminh.vn/tin-tuc", Kind.HTML, CULTURE_LIST, "");

        private static final Set<String> HOSTS = Arrays.stream(values())
                .map(source -> source.url().getHost())
                .collect(Collectors.toUnmodifiableSet());

        private final String key;
        private final String displayName;
        private final URI url;
        private final Kind kind;
        private final Reader reader;
        private final String pathPrefix;

        Source(String key, String displayName, String url, Kind kind, Reader reader, String pathPrefix) {
            this.key = key;
            this.displayName = displayName;
            this.url = URI.create(url);
            this.kind = kind;
            this.reader = reader;
            this.pathPrefix = pathPrefix;
        }

        public String key() { return key; }

        public String displayName() { return displayName; }

        public URI url() { return url; }

        public Kind kind() { return kind; }

        public Reader reader() { return reader; }

        String pathPrefix() { return pathPrefix; }
    }

    public enum CityMode {
        NEWS("news"), DOCUMENTS("documents"), AWARENESS("awareness"), INVITATIONS("invitations");

        private final String key;

        CityMode(String key) {
            this.key = key;
        }
    }

    public record Feed(Source source, CityMode cityMode) {
        public Feed {
            if ((source == Source.CITY) != (cityMode != null)) {
                throw new IllegalArgumentException("A city feed requires exactly one city mode");
            }
        }

        public Feed(Source source) {
            this(source, null);
        }

        public String key() {
            return cityMode == null ? source.key() : source.key() + ":" + cityMode.key;
        }
    }

    public enum Section {
        NEWS("news", List.of("/tin-tuc-su-kien/c/99750"),
                feed(Source.SCHOOL_NEWS), city(CityMode.NEWS), feed(Source.MINISTRY)),
        DOCUMENTS("documents", List.of("/van-ban/vbplus/99751/0/0/0", "/van-ban/vbplus/0/0/0/0"),
                feed(Source.SCHOOL_DOCUMENTS), city(CityMode.DOCUMENTS), feed(Source.CITY_DOCUMENTS)),
        VIDEO("video", List.of("/tin-video/c/99752", "/videocate"),
                feed(Source.NGUYEN_DU), feed(Source.NAM_SAI_GON)),
        UNIONS("unions", List.of("/hoat-dong-doan-the/c/99755"),
                feed(Source.NAM_SAI_GON_YOUTH), feed(Source.YOUTH), feed(Source.YOUTH_CITY)),
        AWARENESS("awareness", List.of("/tuyen-truyen-hoc-duong"),
                feed(Source.SCHOOL_SAFETY), feed(Source.TRUONG_CHINH_LAW), feed(Source.HEALTH_EDUCATION),
                city(CityMode.AWARENESS), feed(Source.NAM_SAI_GON_YOUTH)),
        LEGAL("legal", List.of("/cong-tac-phap-che/c/99812"),
                feed(Source.TRUONG_CHINH_LAW), feed(Source.SCHOOL_SAFETY), city(CityMode.AWARENESS)),
        PREVENTION("prevention", List.of("/phong-chong-ma-tuy-hiv-aids/c/99813"),
                feed(Source.HEALTH_EDUCATION), feed(Source.SCHOOL_SAFETY), city(CityMode.AWARENESS)),
        ADMISSIONS("admissions", List.of("/tuyen-sinh-lop-10/c/99766"),
                feed(Source.SCHOOL_NEWS), city(CityMode.NEWS), feed(Source.MINISTRY)),
        INVITATIONS("invitations", List.of("/thumoi"), city(CityMode.INVITATIONS)),
        CULTURE("culture", List.of("/khong-gian-van-hoa-ho-chi-minh/c/99809"), feed(Source.CULTURE));

        private final String key;
        private final List<String> paths;
        private final List<Feed> feeds;

        Section(String key, List<String> paths, Feed... feeds) {
            this.key = key;
            this.paths = paths;
            this.feeds = List.of(feeds);
        }

        public String key() { return key; }

        public List<String> paths() { return paths; }

        public List<Feed> feeds() { return feeds; }
    }

    public static Set<String> sourceHosts() {
        return Source.HOSTS;
    }

    private static Feed city(CityMode mode) {
        return new Feed(Source.CITY, mode);
    }

    private static Feed feed(Source source) {
        return new Feed(source);
    }
}
