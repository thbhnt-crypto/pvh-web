package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.edu.thptphanvanhon.backend.modules.portal.NewsSourceRegistry.*;
import static vn.edu.thptphanvanhon.backend.modules.portal.OfficialNewsSections.*;

class OfficialNewsSectionsTest {

    @Test
    void classifiesTopicsInNodePriorityOrder() {
        assertThat(awarenessTopic("Chuyên đề phòng chống ma tuý và an toàn giao thông")).isEqualTo("Ma túy, HIV/AIDS");
        assertThat(awarenessTopic("Phòng chống bắt nạt mạng và bạo lực học đường")).isEqualTo("An toàn mạng");
        assertThat(awarenessTopic("Hướng dẫn an toàn đến trường")).isEqualTo("An toàn giao thông");
        assertThat(awarenessTopic("Tập huấn phòng cháy")).isEqualTo("An toàn trường học");
        assertThat(awarenessTopic("Phiên tòa giả định")).isEqualTo("Phổ biến pháp luật");
        assertThat(awarenessTopic("Lịch làm việc")).isEmpty();
        assertThat(relevantEducation("Lịch thi Olympic")).isTrue();
        assertThat(relevantEducation("Giao lưu văn hóa")).isFalse();
        assertThat(relevantYouth("Chương trình học bổng")).isTrue();
        assertThat(relevantYouth("Hướng dẫn nghiệp vụ")).isFalse();
    }

    @Test
    void filtersExternalAdmissionsAndPreservesSchoolItems() {
        var admission = article("1", "Tuyển sinh vào lớp 10", null, "", null, true);
        var other = article("2", "Tuyển sinh mầm non", null, "", null, true);
        var school = article("3", "Kế hoạch của trường", null, "", null, null);
        var feeds = Map.of(new Feed(Source.SCHOOL_NEWS), List.of(admission, other));
        assertThat(assemble(Section.ADMISSIONS, List.of(school), feeds))
                .extracting(PortalNewsArticle::title).containsExactly(admission.title(), school.title());
    }

    @Test
    void usesTopicFallbacksAndSkipsSchoolListingForAwareness() {
        var health = article("1", "Tổ chức truyền thông cộng đồng", "", "", Source.HEALTH_EDUCATION.displayName(), true);
        var law = article("2", "Sinh hoạt chuyên đề", "", "", Source.TRUONG_CHINH_LAW.displayName(), true);
        var ignored = article("3", "Lịch công tác", "", "", Source.SCHOOL_SAFETY.displayName(), true);
        var local = article("4", "Hướng dẫn an toàn giao thông", "", "", null, null);
        var feeds = Map.of(new Feed(Source.HEALTH_EDUCATION), List.of(health),
                new Feed(Source.TRUONG_CHINH_LAW), List.of(law), new Feed(Source.SCHOOL_SAFETY), List.of(ignored));
        assertThat(assemble(Section.AWARENESS, List.of(local), feeds))
                .extracting(PortalNewsArticle::topic).containsExactly("Phổ biến pháp luật", "Ma túy, HIV/AIDS");
        assertThat(assemble(Section.LEGAL, List.of(local), feeds))
                .extracting(PortalNewsArticle::topic).containsExactly("Phổ biến pháp luật", "An toàn giao thông");
        assertThat(assemble(Section.PREVENTION, List.of(local), feeds))
                .extracting(PortalNewsArticle::topic).containsExactly("Ma túy, HIV/AIDS", "An toàn giao thông");
    }

    @Test
    void overlaysSchoolRecordByExactUrlAndKeepsStableDateOrdering() {
        var external = article("1", "Tiêu đề nguồn", "https://hssv.hcm.edu.vn/cover.jpg", "02/10/2026 12:30", "Nguồn", true);
        var sameDay = article("2", "Bản tin cùng giờ", "", "02/10/2026 12:30", "Nguồn", true);
        var school = article("1", "Tiêu đề trường", null, "", null, null);
        var older = article("3", "Bản tin cũ", "", "15/01/2026", null, null);
        var incomplete = article("4", "Chưa có ngày", "", "15/1/2026", null, null);
        List<PortalNewsArticle> result = joinOfficialArticles(List.of(school, older, incomplete), List.of(external, sameDay));
        assertThat(result).extracting(PortalNewsArticle::id).containsExactly("1", "2", "3", "4");
        assertThat(result.getFirst()).satisfies(entry -> {
            assertThat(entry.title()).isEqualTo(school.title());
            assertThat(entry.sourceName()).isEqualTo(external.sourceName());
            assertThat(entry.external()).isTrue();
            assertThat(entry.date()).isEqualTo(external.date());
            assertThat(entry.photo()).isEqualTo(external.photo());
        });
        assertThat(result.getLast().sourceName()).isEqualTo(SCHOOL_NAME);
    }

    @Test
    void addsDocumentTypeAndNumberToBothLocalAndExternalItems() {
        assertThat(documentFields("thông tư 12/2026/BGDĐT về kiểm định"))
                .isEqualTo(new DocumentFields("Thông tư", "12/2026/BGDĐT"));
        var document = article("1", "Công văn số 304/SGDĐT-GDTrH", null, "", null, null);
        var other = article("2", "Thông tin chung", null, "", null, true);
        assertThat(assemble(Section.DOCUMENTS, List.of(document), Map.of(new Feed(Source.CITY_DOCUMENTS), List.of(other))))
                .extracting(PortalNewsArticle::documentNumber).containsExactly("", "304/SGDĐT-GDTrH");
    }

    private static PortalNewsArticle article(String id, String title, String photo, String date, String name, Boolean external) {
        return new PortalNewsArticle(id, null, title, "https://thptphanvanhon.hcm.edu.vn/ct/1/" + id, photo, date, null, name,
                external, null, null, null, null, null);
    }
}
