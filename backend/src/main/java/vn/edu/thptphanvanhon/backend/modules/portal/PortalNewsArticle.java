package vn.edu.thptphanvanhon.backend.modules.portal;

public record PortalNewsArticle(
        String id, String section, String title, String href, String photo, String date, String summary,
        String sourceName, Boolean external, Integer fileCount, String photoSource,
        String documentType, String documentNumber, String topic) {

    public PortalNewsArticle withCover(String cover) {
        return new PortalNewsArticle(id, section, title, href, cover, date, summary, sourceName, external,
                fileCount, href, documentType, documentNumber, topic);
    }

    PortalNewsArticle withTopic(String value) {
        return new PortalNewsArticle(id, section, title, href, photo, date, summary, sourceName, external,
                fileCount, photoSource, documentType, documentNumber, value);
    }

    PortalNewsArticle withDocumentFields(OfficialNewsSections.DocumentFields fields) {
        return new PortalNewsArticle(id, section, title, href, photo, date, summary, sourceName, external,
                fileCount, photoSource, fields.documentType(), fields.documentNumber(), topic);
    }
}
