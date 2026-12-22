package vn.edu.thptphanvanhon.backend.modules.ai;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFile;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.*;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentCategory;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentPost;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentCategoryRepository;
import vn.edu.thptphanvanhon.backend.modules.content.repository.ContentPostRepository;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import vn.edu.thptphanvanhon.backend.modules.portal.PortalPublishedContent;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.Normalizer;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiContentAssistantService {

    public static final String ANSWER_MODE = "CONTENT_ASSISTANT";
    static final String IMAGE_ONLY_PLACEHOLDER_TITLE = "Bản nháp bài viết mới (chờ nhập nội dung)";
    private static final Set<String> VALID_CHANNELS = Set.of("ARTICLE", "ANNOUNCEMENT", "DEPARTMENT_FEED", "CULTURE");
    private static final Set<String> VALID_URGENCIES = Set.of("NORMAL", "URGENT", "CRITICAL");
    private static final Set<String> ALLOWED_IMAGE_MIMES = Set.of("image/png", "image/jpeg");
    private static final DateTimeFormatter VN_DATETIME_DISPLAY = DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy");
    private static final DateTimeFormatter ISO_VN_FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private static final Pattern ISO_DT_PATTERN = Pattern.compile(
            "(\\d{4}-\\d{2}-\\d{2})[T\\s](\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:Z|[+-]\\d{2}:?\\d{2})?");
    private static final Pattern VN_TIME_DATE_PATTERN = Pattern.compile(
            "(?:luc\\s+)?(\\d{1,2})\\s*(?:h|gio|:)\\s*(?:(\\d{1,2})\\s*(?:phut\\s+)?)?(sang|trua|chieu|toi|dem)?\\s*(?:(?:thu\\s+[a-z0-9]+|chu\\s+nhat)\\s+)?(?:ngay\\s+)?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?");
    private static final Pattern VN_DATE_TIME_PATTERN = Pattern.compile(
            "(?:ngay\\s+)?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?\\s*(?:luc|vao|vao luc)?\\s*(\\d{1,2})\\s*(?:h|gio|:)\\s*(?:(\\d{1,2})\\s*(?:phut\\s+)?)?(sang|trua|chieu|toi|dem)?");
    private static final Pattern VN_TIME_WEEKDAY_PATTERN = Pattern.compile(
            "(?:luc\\s+)?(\\d{1,2})\\s*(?:h|gio|:)\\s*(?:(\\d{1,2})\\s*(?:phut\\s+)?)?(sang|trua|chieu|toi|dem)?\\s*(?:ngay\\s+)?(thu\\s+(?:hai|ba|tu|nam|sau|bay|[2-7])|chu\\s+nhat)(?:\\s+(tuan\\s+(?:nay|sau|toi)))?");
    private static final Pattern VN_WEEKDAY_TIME_PATTERN = Pattern.compile(
            "(?:(sang|trua|chieu|toi|dem)\\s+)?(thu\\s+(?:hai|ba|tu|nam|sau|bay|[2-7])|chu\\s+nhat)(?:\\s+(tuan\\s+(?:nay|sau|toi)))?\\s*(?:vao\\s+luc|vao|luc)?\\s*(\\d{1,2})\\s*(?:h|gio|:)\\s*(?:(\\d{1,2})\\s*(?:phut)?)?\\s*(sang|trua|chieu|toi|dem)?");
    private static final Pattern VN_DAY_THEN_TIME_PATTERN = Pattern.compile(
            "(?:(sang|trua|chieu|toi|dem)\\s+)?(hom nay|nay|ngay mai|mai|ngay mot|mot)\\s*(?:vao\\s+luc|vao|luc)?\\s*(\\d{1,2})\\s*(?:h|gio|:)\\s*(?:(\\d{1,2})\\s*(?:phut)?)?\\s*(sang|trua|chieu|toi|dem)?");
    private static final Pattern VN_RELATIVE_TIME_PATTERN = Pattern.compile(
            "(?:luc\\s+)?(\\d{1,2})\\s*(?:h|gio|:)\\s*(?:(\\d{1,2})\\s*(?:phut\\s+)?)?(sang|trua|chieu|toi|dem)?\\s*(hom nay|nay|ngay mai|mai|ngay mot|mot)?");
    private static final Pattern VN_AFTER_DURATION_PATTERN = Pattern.compile(
            "sau\\s+(\\d{1,3})\\s*(phut|gio|tieng)");
    private static final Pattern REMOVE_GALLERY_INDEX_PATTERN = Pattern.compile(
            "(?:xoa|bo|go)\\s+(?:anh|hinh)(?:\\s+(?:minh\\s+hoa|phu))?\\s+(?:thu\\s+)?(\\d+)");

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ContentService contentService;
    private final ContentPostRepository postRepo;
    private final ContentCategoryRepository categoryRepo;
    private final StoredFileRepository fileRepo;
    private final GeminiLlmClient llmClient;
    private final AuditService audit;

    public record AttachmentInput(
            @NotNull UUID fileId,
            @Size(max = 200) String fileName,
            @jakarta.validation.constraints.Pattern(regexp = "AUTO|COVER|GALLERY") String role,
            @Size(max = 500) String caption) {}

    public record GalleryDraftItem(
            UUID fileId,
            String imageUrl,
            String caption) {}

    public record CategoryOption(String id, String name) {}

    public record DraftDto(
            Long id,
            Long linkedPostId,
            String title,
            String slug,
            String summary,
            String content,
            String categoryId,
            String categoryLabel,
            String channel,
            String urgency,
            boolean isFeatured,
            String sourceUrl,
            UUID imageFileId,
            String coverImageUrl,
            List<GalleryDraftItem> gallery,
            String scheduledAt,
            String scheduledAtDisplay,
            String draftState,
            String postStatus,
            String publicUrl,
            String adminUrl,
            boolean canPublishDirectly,
            List<CategoryOption> categories,
            String updatedAt) {}

    public record DraftActionRequest(
            @NotBlank @jakarta.validation.constraints.Pattern(regexp = "SAVE_DRAFT|SUBMIT_REVIEW|PUBLISH_NOW|SCHEDULE_PUBLISH|DISCARD|SET_COVER|REMOVE_IMAGE|UPDATE_META") String action,
            String scheduledAt,
            UUID fileId,
            @Size(max = 500) String caption,
            @Size(max = 32) String categoryId,
            @Size(max = 32) String channel,
            @Size(max = 16) String urgency,
            Boolean isFeatured,
            @Size(max = 200) String title,
            @Size(max = 2000) String summary,
            @Size(max = 100000) String content,
            @Size(max = 2000) String notes) {}

    public record DraftActionResponse(
            String message,
            String action,
            DraftDto draft) {}

    private record StoredGalleryEntry(UUID fileId, String caption) {}

    private record DraftRow(
            Long id,
            Long userId,
            Long linkedPostId,
            String title,
            String slug,
            String summary,
            String content,
            String categoryId,
            String channel,
            String urgency,
            boolean isFeatured,
            String sourceUrl,
            UUID imageFileId,
            List<StoredGalleryEntry> gallery,
            Instant scheduledAt,
            String draftState,
            Instant updatedAt) {}

    public boolean canAutoPost(UserPrincipal p) {
        return contentService.canAuthor(p);
    }

    public boolean canPublishDirectly(UserPrincipal p) {
        return contentService.canReview(p);
    }

    public boolean isExplicitAutoPostIntent(String norm) {
        if (norm == null || norm.isBlank()) {
            return false;
        }
        // Không nhầm câu hỏi làm văn / nghị luận học tập của học sinh thành lệnh đăng bài cổng thông tin
        if (AiTextUtils.containsAny(norm, "dan y", "nghi luan", "tap lam van", "van mau")
                && !AiTextUtils.containsAny(norm, "trang chu", "cong thong tin", "thong bao", "dang bai", "xuat ban")) {
            return false;
        }
        return AiTextUtils.containsAny(norm,
                "dang bai", "tu dong dang", "dang tin", "dang thong bao", "xuat ban bai",
                "hen gio dang", "hen dang bai", "hen dang", "len lich dang",
                "soan bai", "soan thong bao", "viet thong bao", "viet bai dang", "viet bai thong bao", "soan va dang",
                "soan thong bao dang", "soan thong bao moi", "soan giup bai", "soan giup thong bao",
                "tao bai viet", "len bai", "gui bai duyet", "gui bgh duyet", "gui ban giam hieu duyet",
                "dang len trang chu", "dang trang chu", "sua bai viet", "sua bai vua dang",
                "chinh sua bai viet", "thu hoi bai", "them anh vao bai", "gan anh vao bai", "doi anh bia");
    }

    @Transactional(readOnly = true)
    public DraftDto getCurrentDraft(UserPrincipal actor) {
        requireAuthor(actor);
        return findDraftRow(actor.getId())
                .map(row -> toDto(row, actor))
                .orElse(null);
    }

    @Transactional
    public void discardUnpublishedDraft(UserPrincipal actor) {
        if (actor == null || actor.getId() == null) {
            return;
        }
        // Xóa sạch thẻ bản nháp trong khung chat (kể cả thẻ xem trước bài đã đăng/hẹn giờ/gửi duyệt);
        // bảng content_posts KHÔNG bao giờ bị xóa hay ảnh hưởng.
        jdbc.update("DELETE FROM ai_content_drafts WHERE user_id = ?", actor.getId());
    }

    @Transactional
    public Optional<AiService.Answer> tryHandle(
            String rawQuestion,
            String norm,
            List<AiService.SessionTurn> history,
            List<AttachmentInput> rawAttachments,
            UserPrincipal actor) {
        return tryHandle(rawQuestion, norm, history, rawAttachments, false, actor);
    }

    @Transactional
    public Optional<AiService.Answer> tryHandle(
            String rawQuestion,
            String norm,
            List<AiService.SessionTurn> history,
            List<AttachmentInput> rawAttachments,
            boolean forceContentDraft,
            UserPrincipal actor) {
        List<AttachmentInput> attachments = rawAttachments == null ? List.of() : rawAttachments;
        boolean hasAttachments = !attachments.isEmpty();
        boolean explicitIntent = isExplicitAutoPostIntent(norm);

        if (!canAutoPost(actor)) {
            if (hasAttachments || explicitIntent || forceContentDraft) {
                return Optional.of(new AiService.Answer(
                        null,
                        "Tài khoản hiện tại không có quyền soạn thảo và tự động đăng bài lên cổng thông tin nhà trường. Chức năng này chỉ dành cho Ban Giám hiệu, Giáo vụ, Văn phòng, Đoàn trường và Quản trị nội dung.",
                        List.of(),
                        true,
                        false,
                        "FORBIDDEN_SCOPE",
                        "POLICY",
                        "school-ai-v2",
                        0,
                        false,
                        null,
                        AiTextUtils.DISCLAIMER,
                        null,
                        AiTextUtils.profileFor(actor).suggestions(),
                        null));
            }
            return Optional.empty();
        }

        Optional<DraftRow> existingOpt = findDraftRow(actor.getId());
        String existingEffectiveState = existingOpt.map(this::resolveEffectiveState).orElse(null);
        boolean hasActiveDraft = existingEffectiveState != null
                && Set.of("EDITING", "SAVED_DRAFT").contains(existingEffectiveState);
        boolean hasCompletedDraft = existingEffectiveState != null
                && Set.of("SUBMITTED", "SCHEDULED", "PUBLISHED").contains(existingEffectiveState);

        boolean wantsEditCompleted = hasCompletedDraft && isEditCompletedDraftCommand(norm);
        boolean wantsFollowUp = hasActiveDraft && !isUnrelatedSchoolQuery(norm)
                && (isDraftFollowUpCommand(norm) || isPlaceholderDraft(existingOpt.get()));

        if (!hasAttachments && !explicitIntent && !forceContentDraft && !wantsFollowUp && !wantsEditCompleted) {
            return Optional.empty();
        }

        // Xác thực toàn bộ tệp ảnh đính kèm trước khi xử lý (chặn IDOR & sai định dạng)
        List<AttachmentInput> validatedAttachments = validateAttachments(attachments, actor);

        // Bắt đầu bài viết mới nếu:
        // (a) Chưa có bản nháp, HOẶC
        // (b) Người dùng yêu cầu rõ "bài mới" / "thông báo mới" / "bài khác", HOẶC
        // (c) Bản nháp cũ đã hoàn tất (PUBLISHED/SCHEDULED/SUBMITTED — đồng bộ từ content_posts) và lượt mới không yêu cầu sửa bài cũ
        boolean explicitStartNew = !wantsEditCompleted && isStartNewArticleCommand(norm, hasAttachments);
        boolean freshAfterCompleted = hasCompletedDraft && !wantsEditCompleted
                && (forceContentDraft || isComposeNewIntent(norm) || (hasAttachments && !isPureActionCommand(norm)));
        boolean startFresh = existingOpt.isEmpty() || explicitStartNew || freshAfterCompleted;
        DraftRow current = startFresh ? null : existingOpt.get();

        // Khi tách sang bài viết mới, xóa dòng cũ trước để BIGSERIAL sinh draft.id mới (giúp UI reset state sạch)
        boolean resetDraftSequence = startFresh && existingOpt.isPresent();

        // Lệnh hủy nháp nhanh
        if (current != null && !hasAttachments && isDiscardCommand(norm)) {
            deleteDraftRow(actor.getId());
            return Optional.of(answer(
                    "Đã hủy bản nháp đang soạn trong khung chat"
                            + (current.linkedPostId() != null ? " (bài viết đã lưu #" + current.linkedPostId() + " trong hệ thống vẫn được giữ nguyên)." : "."),
                    null,
                    false,
                    null,
                    List.of("Soạn thông báo mới đăng lên trang chủ", "Tỉ lệ chuyên cần toàn trường tuần này là bao nhiêu?")));
        }

        // Lệnh xem lại bản nháp hiện tại
        if (current != null && !hasAttachments && isPreviewOnlyCommand(norm)) {
            DraftDto dto = toDto(current, actor);
            return Optional.of(answer(
                    "Đây là bản nháp bài viết bạn đang soạn (**" + dto.title() + "**). Bạn có thể nhắn yêu cầu chỉnh sửa thêm, đính kèm ảnh hoặc bấm nút thao tác nhanh ngay trên thẻ xem trước.",
                    dto,
                    false,
                    null,
                    followUpHints(dto)));
        }

        List<ContentCategory> activeCategories = loadActiveCategories();
        if (activeCategories.isEmpty()) {
            throw invalid("Hiện chưa có danh mục bài viết nào đang hoạt động");
        }

        // Xử lý riêng trường hợp chỉ gửi ảnh (không gõ nội dung chữ) để tránh sinh bài giả mang tiêu đề "Đính kèm hình ảnh cho bài viết"
        if (isAttachmentOnlyMessage(rawQuestion, norm, validatedAttachments)) {
            if (resetDraftSequence) {
                deleteDraftRow(actor.getId());
            }
            if (current == null) {
                ImageMergeResult merged = mergeImages(null, List.of(), validatedAttachments, rawQuestion, norm);
                String defaultCat = findCategoryId(activeCategories, "TIN_TUC").orElse(activeCategories.getFirst().getId());
                DraftRow starter = upsertDraftRow(new DraftRow(
                        null,
                        actor.getId(),
                        null,
                        IMAGE_ONLY_PLACEHOLDER_TITLE,
                        toSlug("ban-nhap-bai-viet-moi"),
                        "Đang chờ bổ sung chủ đề và nội dung cho bài viết kèm hình ảnh đã tải lên.",
                        "*Vui lòng nhắn chủ đề hoặc nội dung bạn muốn soạn cho bài viết (ảnh đã được gắn sẵn).* ",
                        defaultCat,
                        "ARTICLE",
                        "NORMAL",
                        false,
                        null,
                        merged.coverId(),
                        merged.gallery(),
                        null,
                        "EDITING",
                        Instant.now()));
                DraftDto dto = toDto(starter, actor);
                String msg = "Mình đã nhận **" + validatedAttachments.size() + " hình ảnh** và gắn sẵn vào bản nháp"
                        + (merged.coverId() != null ? " (đã đặt ảnh bìa)" : "")
                        + ". Bạn hãy nhắn tiếp chủ đề hoặc nội dung cần soạn (ví dụ: *\"Soạn thông báo Lễ khai giảng năm học mới...\"*) để mình hoàn thiện bài viết nhé!";
                return Optional.of(answer(msg, dto, false, null, List.of(
                        "Soạn thông báo hoạt động nhà trường dựa trên ảnh vừa gửi",
                        "Soạn tin tức sự kiện nổi bật của trường")));
            }
            ImageMergeResult merged = mergeImages(current.imageFileId(), current.gallery(), validatedAttachments, rawQuestion, norm);
            DraftRow updated = upsertDraftRow(new DraftRow(
                    current.id(),
                    current.userId(),
                    current.linkedPostId(),
                    current.title(),
                    current.slug(),
                    current.summary(),
                    current.content(),
                    current.categoryId(),
                    current.channel(),
                    current.urgency(),
                    current.isFeatured(),
                    current.sourceUrl(),
                    merged.coverId(),
                    merged.gallery(),
                    current.scheduledAt(),
                    "EDITING",
                    Instant.now()));
            DraftDto dto = toDto(updated, actor);
            return Optional.of(answer(
                    "Mình đã đính kèm thêm **" + validatedAttachments.size() + " hình ảnh** vào bản nháp **" + dto.title() + "**.",
                    dto,
                    false,
                    null,
                    followUpHints(dto)));
        }

        // Xác nhận trực tiếp trên bản nháp đang mở
        boolean directConfirmOnExisting = current != null
                && !isPlaceholderDraft(current)
                && !hasAttachments
                && !wantsEditCompleted
                && isPureActionCommand(norm);

        if (directConfirmOnExisting) {
            return Optional.of(handleDirectConfirmCommand(current, rawQuestion, norm, actor));
        }

        // Nếu bản nháp hiện tại mới chỉ là khung chứa ảnh (chờ nhập nội dung), giữ lại ảnh đã gắn và soạn mới toàn văn
        boolean fillingPlaceholder = current != null && isPlaceholderDraft(current);
        UUID preservedCover = fillingPlaceholder ? current.imageFileId() : null;
        List<StoredGalleryEntry> preservedGallery = fillingPlaceholder ? current.gallery() : List.of();
        DraftRow compositionBase = fillingPlaceholder ? null : current;

        // Soạn mới hoặc chỉnh sửa bản nháp (ưu tiên Gemini JSON có mask SĐT/Email, fallback offline chuẩn tiếng Việt)
        boolean canPub = canPublishDirectly(actor);
        boolean llmUsed = false;
        String llmModel = null;
        String assistantReply = null;
        String proposedAction = "DRAFT_EDIT";

        DraftRow working = compositionBase;
        if (llmClient != null && llmClient.isConfigured()) {
            DraftRow llmContextRow = fillingPlaceholder ? current : working;
            String currentJson = llmContextRow == null ? "" : serializeDraftForLlm(llmContextRow);
            List<GeminiLlmClient.ArticleCategoryContext> catCtx = activeCategories.stream()
                    .map(c -> new GeminiLlmClient.ArticleCategoryContext(c.getId(), c.getName()))
                    .toList();
            List<GeminiLlmClient.ArticleAttachmentContext> attCtx = validatedAttachments.stream()
                    .map(a -> new GeminiLlmClient.ArticleAttachmentContext(
                            a.fileId().toString(), a.fileName(), a.role() == null ? "AUTO" : a.role(), a.caption()))
                    .toList();
            String nowIso = ZonedDateTime.now(AiTextUtils.VN_ZONE).format(ISO_VN_FMT);
            List<GeminiLlmClient.ChatTurn> cleanHist = sanitizeHistoryForLlm(history, actor.getFullName());

            GeminiLlmClient.ArticleDraftOutcome outcome = llmClient.generateOrEditArticleDraft(
                    rawQuestion, currentJson, catCtx, attCtx, canPub, nowIso, cleanHist);
            if (outcome.proposal().isPresent()) {
                GeminiLlmClient.ArticleDraftProposal proposal = outcome.proposal().get();
                working = applyLlmProposal(
                        fillingPlaceholder ? current : working,
                        proposal, rawQuestion, norm, validatedAttachments, activeCategories, actor);
                proposedAction = proposal.action() == null ? "DRAFT_EDIT" : proposal.action().toUpperCase(Locale.ROOT);
                assistantReply = proposal.assistantReply();
                llmUsed = true;
                llmModel = outcome.model();
            }
        }

        if (!llmUsed) {
            working = applyOfflineDraftOrEdit(working, rawQuestion, norm, validatedAttachments, activeCategories, actor);
            if (fillingPlaceholder) {
                working = restorePreservedImagesIfMissing(working, preservedCover, preservedGallery, rawQuestion, norm, validatedAttachments);
            }
            proposedAction = inferOfflineAction(compositionBase != null, norm, working.scheduledAt() != null);
        }

        // Hỗ trợ action DISCARD nếu LLM trả về
        if ("DISCARD".equals(proposedAction)) {
            deleteDraftRow(actor.getId());
            return Optional.of(answer(
                    "Đã hủy bản nháp đang soạn trong khung chat.",
                    null,
                    llmUsed,
                    llmModel,
                    List.of("Soạn thông báo mới đăng lên trang chủ", "Tỉ lệ chuyên cần toàn trường tuần này là bao nhiêu?")));
        }

        // Quy tắc 3A: chỉ thực thi xuất bản/gửi duyệt ngay lập tức khi:
        // (a) Người dùng nói rõ "không cần hỏi lại" / "không cần xác nhận", HOẶC
        // (b) Người dùng đang xác nhận trên bản nháp ĐÃ có sẵn (vd: "sửa tiêu đề ... rồi đăng luôn" / "rồi lưu nháp")
        boolean skipConfirm = isSkipConfirmationRequested(norm);
        boolean allowImmediateAction = skipConfirm || (compositionBase != null && isAlsoExecuteAfterEdit(norm));

        if (resetDraftSequence) {
            deleteDraftRow(actor.getId());
        }
        DraftRow savedDraft = upsertDraftRow(working);

        // Nếu người dùng đã ra lệnh thực thi ngay rõ ràng (không cần hỏi lại / sửa ... rồi đăng luôn),
        // đảm bảo không bị nuốt hành động dù LLM lỡ trả action = DRAFT_EDIT
        boolean isTerminalAction = Set.of("PUBLISH_NOW", "SCHEDULE_PUBLISH", "SUBMIT_REVIEW", "SAVE_DRAFT").contains(proposedAction);
        if (allowImmediateAction && !isTerminalAction) {
            proposedAction = inferOfflineAction(compositionBase != null, norm, savedDraft.scheduledAt() != null);
            isTerminalAction = Set.of("PUBLISH_NOW", "SCHEDULE_PUBLISH", "SUBMIT_REVIEW", "SAVE_DRAFT").contains(proposedAction);
        }

        if (allowImmediateAction && isTerminalAction) {
            String customNotes = null;
            if ("SCHEDULE_PUBLISH".equals(proposedAction) && !canPub && savedDraft.scheduledAt() != null) {
                customNotes = "Đề xuất hẹn đăng lúc " + formatVnInstant(savedDraft.scheduledAt()) + " (gửi qua Trợ lý AI)";
            }
            DraftActionResponse executed = executeCmsTransition(savedDraft, proposedAction, savedDraft.scheduledAt(), customNotes, actor);
            return Optional.of(answer(
                    executed.message(),
                    executed.draft(),
                    llmUsed,
                    llmModel,
                    followUpHints(executed.draft())));
        }

        DraftDto dto = toDto(savedDraft, actor);
        // Nếu 3A vừa chặn tự đăng lập tức, không dùng nguyên văn assistantReply từ LLM (tránh trường hợp LLM viết nhầm "Đã đăng thành công")
        String safeLlmReply = isTerminalAction ? null : assistantReply;
        String replyText = buildPreviewReply(safeLlmReply, compositionBase == null, wantsEditCompleted, dto, validatedAttachments.size());
        return Optional.of(answer(replyText, dto, llmUsed, llmModel, followUpHints(dto)));
    }

    @Transactional
    public DraftActionResponse executeAction(DraftActionRequest req, UserPrincipal actor) {
        requireAuthor(actor);
        String action = req.action().toUpperCase(Locale.ROOT);
        DraftRow current = findDraftRow(actor.getId())
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "DRAFT_NOT_FOUND", "Hiện chưa có bản nháp bài viết nào đang mở trong Trợ lý AI"));

        if ("DISCARD".equals(action)) {
            String effective = resolveEffectiveState(current);
            deleteDraftRow(actor.getId());
            boolean finalized = Set.of("PUBLISHED", "SCHEDULED", "SUBMITTED").contains(effective);
            String msg = finalized
                    ? "Đã đóng thẻ xem trước" + (current.linkedPostId() != null ? " (bài viết #" + current.linkedPostId() + " trong hệ thống vẫn được giữ nguyên)." : ".")
                    : "Đã hủy bản nháp trong khung chat" + (current.linkedPostId() != null ? " (bài viết #" + current.linkedPostId() + " đã lưu vẫn được giữ nguyên)." : ".");
            return new DraftActionResponse(msg, action, null);
        }

        if ("SET_COVER".equals(action)) {
            if (req.fileId() == null) {
                throw invalid("Thiếu mã ảnh để đặt làm ảnh bìa");
            }
            verifyOwnedOrAttachedImage(req.fileId(), current, actor);
            List<StoredGalleryEntry> nextGallery = new ArrayList<>();
            boolean foundInGallery = false;
            for (StoredGalleryEntry entry : current.gallery()) {
                if (entry.fileId().equals(req.fileId())) {
                    foundInGallery = true;
                } else {
                    nextGallery.add(entry);
                }
            }
            if (current.imageFileId() != null && !current.imageFileId().equals(req.fileId())) {
                if (nextGallery.stream().noneMatch(e -> e.fileId().equals(current.imageFileId()))) {
                    nextGallery.add(0, new StoredGalleryEntry(current.imageFileId(), "Hình ảnh minh họa"));
                }
            }
            DraftRow updated = upsertDraftRow(new DraftRow(
                    current.id(), current.userId(), current.linkedPostId(),
                    current.title(), current.slug(), current.summary(), current.content(),
                    current.categoryId(), current.channel(), current.urgency(), current.isFeatured(),
                    current.sourceUrl(), req.fileId(), nextGallery,
                    current.scheduledAt(), "EDITING", Instant.now()));
            String msg = foundInGallery
                    ? "Đã chuyển ảnh minh họa thành ảnh bìa bài viết."
                    : "Đã cập nhật ảnh bìa bài viết.";
            return new DraftActionResponse(msg, action, toDto(updated, actor));
        }

        if ("REMOVE_IMAGE".equals(action)) {
            if (req.fileId() == null) {
                throw invalid("Thiếu mã ảnh cần gỡ");
            }
            UUID nextCover = Objects.equals(current.imageFileId(), req.fileId()) ? null : current.imageFileId();
            List<StoredGalleryEntry> nextGallery = current.gallery().stream()
                    .filter(g -> !Objects.equals(g.fileId(), req.fileId()))
                    .toList();
            DraftRow updated = upsertDraftRow(new DraftRow(
                    current.id(), current.userId(), current.linkedPostId(),
                    current.title(), current.slug(), current.summary(), current.content(),
                    current.categoryId(), current.channel(), current.urgency(), current.isFeatured(),
                    current.sourceUrl(), nextCover, nextGallery,
                    current.scheduledAt(), "EDITING", Instant.now()));
            return new DraftActionResponse("Đã gỡ hình ảnh khỏi bản nháp bài viết.", action, toDto(updated, actor));
        }

        if ("UPDATE_META".equals(action)) {
            DraftRow updated = applyMetadataUpdate(current, req, actor);
            return new DraftActionResponse("Đã cập nhật thông tin bản nháp.", action, toDto(updated, actor));
        }

        // Các hành động ghi vào CMS: SAVE_DRAFT, SUBMIT_REVIEW, PUBLISH_NOW, SCHEDULE_PUBLISH
        if (("PUBLISH_NOW".equals(action) || "SCHEDULE_PUBLISH".equals(action)) && !canPublishDirectly(actor)) {
            throw new AppException(HttpStatus.FORBIDDEN, "CMS_FORBIDDEN",
                    "Chỉ Ban Giám hiệu mới có quyền tự xuất bản hoặc hẹn giờ đăng bài. Vui lòng chọn Gửi BGH duyệt.");
        }

        Instant targetSchedule = current.scheduledAt();
        if (req.scheduledAt() != null && !req.scheduledAt().isBlank()) {
            targetSchedule = parseIsoOrVnInstant(req.scheduledAt())
                    .orElseThrow(() -> invalid("Thời điểm hẹn đăng không đúng định dạng"));
        }
        if ("SCHEDULE_PUBLISH".equals(action)) {
            if (targetSchedule == null || !targetSchedule.isAfter(Instant.now())) {
                throw invalid("Thời điểm hẹn đăng phải ở tương lai");
            }
        }
        return executeCmsTransition(current, action, targetSchedule, req.notes(), actor);
    }

    private AiService.Answer handleDirectConfirmCommand(
            DraftRow current, String rawQuestion, String norm, UserPrincipal actor) {
        if (isSaveDraftCommand(norm)) {
            DraftActionResponse res = executeCmsTransition(current, "SAVE_DRAFT", current.scheduledAt(), null, actor);
            return answer(res.message(), res.draft(), false, null, followUpHints(res.draft()));
        }
        if (isSubmitReviewCommand(norm)) {
            DraftActionResponse res = executeCmsTransition(current, "SUBMIT_REVIEW", current.scheduledAt(), null, actor);
            return answer(res.message(), res.draft(), false, null, followUpHints(res.draft()));
        }
        if (isScheduleCommand(norm)) {
            Instant parsed = parseScheduledPublishDateTime(rawQuestion, norm).orElse(current.scheduledAt());
            if (parsed == null) {
                DraftDto dto = toDto(current, actor);
                return answer(
                        "Bạn muốn hẹn đăng bài vào lúc mấy giờ và ngày nào? (Ví dụ: *\"hẹn đăng lúc 8h sáng mai\"* hoặc *\"hẹn đăng 14h30 ngày 20/12/2026\"*, hoặc chọn trực tiếp ở nút **Hẹn giờ đăng** trên thẻ xem trước).",
                        dto, false, null, followUpHints(dto));
            }
            if (!parsed.isAfter(Instant.now())) {
                DraftDto dto = toDto(current, actor);
                return answer(
                        "Thời điểm hẹn đăng phải nằm trong tương lai. Vui lòng chọn lại thời gian muộn hơn hiện tại.",
                        dto, false, null, followUpHints(dto));
            }
            if (!canPublishDirectly(actor)) {
                String scheduleNote = "Đề xuất hẹn đăng lúc " + formatVnInstant(parsed) + " (gửi qua Trợ lý AI)";
                DraftActionResponse res = executeCmsTransition(current, "SUBMIT_REVIEW", parsed, scheduleNote, actor);
                return answer(
                        "Đã lưu và **tự động gửi BGH duyệt** bài viết kèm ghi chú đề xuất hẹn đăng lúc **"
                                + formatVnInstant(parsed) + "** (tài khoản biên tập cần BGH phê duyệt trước khi lên lịch xuất bản).",
                        res.draft(), false, null, followUpHints(res.draft()));
            }
            DraftActionResponse res = executeCmsTransition(current, "SCHEDULE_PUBLISH", parsed, null, actor);
            return answer(res.message(), res.draft(), false, null, followUpHints(res.draft()));
        }
        // Mặc định cho các lệnh "đăng luôn", "đăng ngay", "xuất bản"
        if (!canPublishDirectly(actor)) {
            DraftActionResponse res = executeCmsTransition(current, "SUBMIT_REVIEW", current.scheduledAt(),
                    "Biên tập viên soạn và gửi duyệt qua Trợ lý AI", actor);
            return answer(
                    "Theo phân quyền nhà trường, tài khoản biên tập cần Ban Giám hiệu phê duyệt trước khi lên trang chủ. Trợ lý đã hoàn thiện bài viết và **tự động gửi BGH duyệt** (mã bài **#"
                            + res.draft().linkedPostId() + "**).",
                    res.draft(), false, null, followUpHints(res.draft()));
        }
        DraftActionResponse res = executeCmsTransition(current, "PUBLISH_NOW", null, null, actor);
        return answer(res.message(), res.draft(), false, null, followUpHints(res.draft()));
    }

    private DraftActionResponse executeCmsTransition(
            DraftRow draft,
            String requestedAction,
            Instant scheduledAt,
            String customNotes,
            UserPrincipal actor) {
        String action = requestedAction.toUpperCase(Locale.ROOT);
        if (("PUBLISH_NOW".equals(action) || "SCHEDULE_PUBLISH".equals(action)) && !canPublishDirectly(actor)) {
            action = "SUBMIT_REVIEW";
        }

        // Kiểm tra danh mục còn hoạt động
        ContentCategory cat = categoryRepo.findById(draft.categoryId())
                .filter(ContentCategory::isActive)
                .orElseThrow(() -> invalid("Danh mục bài viết hiện không hoạt động, vui lòng chọn danh mục khác"));

        Long targetPostId = draft.linkedPostId();
        long currentVersion = 0L;
        if (targetPostId != null) {
            Optional<ContentPost> existingPostOpt = postRepo.findById(targetPostId);
            if (existingPostOpt.isEmpty()) {
                targetPostId = null;
            } else {
                ContentPost existingPost = existingPostOpt.get();
                currentVersion = existingPost.getVersion();
                // Nếu bài đang PUBLISHED / SCHEDULED / IN_REVIEW -> thu hồi an toàn trước khi cập nhật phiên bản mới
                if (Set.of("PUBLISHED", "SCHEDULED", "IN_REVIEW").contains(existingPost.getStatus())) {
                    PostDto withdrawn = contentService.withdraw(
                            targetPostId,
                            new TransitionInput(currentVersion, "Thu hồi tự động để cập nhật nội dung qua Trợ lý AI"),
                            actor);
                    currentVersion = withdrawn.version();
                }
            }
        }

        String uniqueSlug = ensureUniqueSlug(draft.slug(), targetPostId);
        PostInput postInput = new PostInput(
                clipText(draft.title(), 200),
                uniqueSlug,
                clipText(draft.summary(), 2000),
                clipText(draft.content(), 100000),
                cat.getId(),
                normalizeChannel(draft.channel()),
                draft.sourceUrl(),
                draft.imageFileId(),
                draft.isFeatured(),
                normalizeUrgency(draft.urgency()),
                currentVersion);

        PostDto saved = contentService.save(targetPostId, postInput, actor);
        List<GalleryImageSyncItem> syncItems = draft.gallery().stream()
                .map(g -> new GalleryImageSyncItem(g.fileId(), g.caption()))
                .toList();
        PostDto afterGallery = contentService.syncGalleryImages(saved.id(), saved.version(), syncItems, actor);

        String finalState;
        Instant storedSchedule = "SCHEDULE_PUBLISH".equals(action) ? scheduledAt : null;
        PostDto finalPost = afterGallery;
        String message;

        switch (action) {
            case "SAVE_DRAFT" -> {
                finalState = "SAVED_DRAFT";
                storedSchedule = scheduledAt;
                message = "Đã lưu bản nháp **#" + finalPost.id() + "** (**" + finalPost.title() + "**) vào mục Biên tập & xuất bản.";
            }
            case "SUBMIT_REVIEW" -> {
                String notes = (customNotes != null && !customNotes.isBlank())
                        ? customNotes.trim()
                        : "Gửi BGH phê duyệt qua Trợ lý AI";
                finalPost = contentService.submit(afterGallery.id(), new TransitionInput(afterGallery.version(), notes), actor);
                finalState = "SUBMITTED";
                storedSchedule = scheduledAt;
                message = "Đã gửi bài viết **#" + finalPost.id() + "** (**" + finalPost.title() + "**) tới Ban Giám hiệu chờ phê duyệt (`IN_REVIEW`).";
            }
            case "SCHEDULE_PUBLISH" -> {
                if (scheduledAt == null || !scheduledAt.isAfter(Instant.now())) {
                    throw invalid("Thời điểm hẹn đăng phải ở tương lai");
                }
                PostDto submitted = contentService.submit(
                        afterGallery.id(),
                        new TransitionInput(afterGallery.version(), "Lên lịch xuất bản tự động qua Trợ lý AI"),
                        actor);
                String reviewNotes = (customNotes != null && !customNotes.isBlank())
                        ? customNotes.trim()
                        : "BGH duyệt và hẹn đăng lúc " + formatVnInstant(scheduledAt) + " qua Trợ lý AI";
                finalPost = contentService.review(
                        submitted.id(),
                        new ReviewInput(submitted.version(), "APPROVE", reviewNotes, scheduledAt),
                        actor);
                finalState = "SCHEDULED";
                storedSchedule = finalPost.scheduledAt();
                message = "Đã lên lịch tự động đăng bài **#" + finalPost.id() + "** (**" + finalPost.title() + "**) vào lúc **"
                        + formatVnInstant(finalPost.scheduledAt()) + "**. Hệ thống sẽ tự động xuất bản lên trang chủ đúng giờ hẹn.";
            }
            case "PUBLISH_NOW" -> {
                PostDto submitted = contentService.submit(
                        afterGallery.id(),
                        new TransitionInput(afterGallery.version(), "Xuất bản trực tiếp qua Trợ lý AI"),
                        actor);
                String reviewNotes = (customNotes != null && !customNotes.isBlank())
                        ? customNotes.trim()
                        : "BGH phê duyệt và xuất bản trực tiếp qua Trợ lý AI";
                finalPost = contentService.review(
                        submitted.id(),
                        new ReviewInput(submitted.version(), "APPROVE", reviewNotes, null),
                        actor);
                finalState = "PUBLISHED";
                storedSchedule = null;
                message = "Đã xuất bản thành công bài viết **#" + finalPost.id() + "** (**" + finalPost.title() + "**) lên trang chủ nhà trường!";
            }
            default -> throw invalid("Thao tác không được hỗ trợ");
        }

        audit.record(actor.getId().toString(), "AI_CONTENT", "AI_DRAFT_" + action, "CONTENT_POST",
                finalPost.id().toString(), null, null,
                "{\"status\":\"" + finalPost.status() + "\",\"revision\":" + finalPost.revision() + "}",
                "SUCCESS");

        DraftRow updatedDraft = upsertDraftRow(new DraftRow(
                draft.id(),
                draft.userId(),
                finalPost.id(),
                finalPost.title(),
                finalPost.slug(),
                finalPost.summary(),
                finalPost.content(),
                finalPost.category(),
                finalPost.channel(),
                finalPost.urgency(),
                finalPost.isFeatured(),
                finalPost.sourceUrl(),
                finalPost.imageFileId(),
                draft.gallery(),
                storedSchedule,
                finalState,
                Instant.now()));

        return new DraftActionResponse(message, action, toDto(updatedDraft, actor));
    }

    private DraftRow applyMetadataUpdate(DraftRow current, DraftActionRequest req, UserPrincipal actor) {
        String nextTitle = (req.title() != null && !req.title().isBlank()) ? clipText(req.title().trim(), 200) : current.title();
        String nextSlug = (req.title() != null && !req.title().isBlank()) ? toSlug(nextTitle) : current.slug();
        String nextSummary = (req.summary() != null && !req.summary().isBlank()) ? clipText(req.summary().trim(), 2000) : current.summary();
        String nextContent = (req.content() != null && !req.content().isBlank()) ? clipText(req.content().trim(), 100000) : current.content();
        String nextCategory = current.categoryId();
        if (req.categoryId() != null && !req.categoryId().isBlank()) {
            ContentCategory cat = categoryRepo.findById(req.categoryId().trim())
                    .filter(ContentCategory::isActive)
                    .orElseThrow(() -> invalid("Danh mục không tồn tại hoặc đang bị ẩn"));
            nextCategory = cat.getId();
        }
        String nextChannel = (req.channel() != null && VALID_CHANNELS.contains(req.channel().toUpperCase(Locale.ROOT)))
                ? req.channel().toUpperCase(Locale.ROOT)
                : current.channel();
        String nextUrgency = (req.urgency() != null && VALID_URGENCIES.contains(req.urgency().toUpperCase(Locale.ROOT)))
                ? req.urgency().toUpperCase(Locale.ROOT)
                : current.urgency();
        boolean nextFeatured = req.isFeatured() != null ? req.isFeatured() : current.isFeatured();
        Instant nextSchedule = current.scheduledAt();
        if (req.scheduledAt() != null) {
            nextSchedule = req.scheduledAt().isBlank()
                    ? null
                    : parseIsoOrVnInstant(req.scheduledAt()).orElseThrow(() -> invalid("Giờ hẹn đăng không hợp lệ"));
        }
        return upsertDraftRow(new DraftRow(
                current.id(), current.userId(), current.linkedPostId(),
                nextTitle, nextSlug, nextSummary, nextContent,
                nextCategory, nextChannel, nextUrgency, nextFeatured,
                current.sourceUrl(), current.imageFileId(), current.gallery(),
                nextSchedule, "EDITING", Instant.now()));
    }

    private DraftRow applyLlmProposal(
            DraftRow existing,
            GeminiLlmClient.ArticleDraftProposal proposal,
            String rawQuestion,
            String norm,
            List<AttachmentInput> newAttachments,
            List<ContentCategory> activeCategories,
            UserPrincipal actor) {
        Set<String> activeCatIds = new HashSet<>();
        for (ContentCategory c : activeCategories) activeCatIds.add(c.getId());

        String title = nonBlankOr(proposal.title(), existing != null ? existing.title() : deriveOfflineTitle(rawQuestion));
        title = clipText(title, 200);
        String slug = existing != null && Objects.equals(existing.title(), title)
                ? existing.slug()
                : toSlug(title);
        String summary = nonBlankOr(proposal.summary(), existing != null ? existing.summary() : deriveOfflineSummary(title, rawQuestion));
        summary = clipText(summary, 2000);
        String content = nonBlankOr(proposal.content(), existing != null ? existing.content() : buildOfflineMarkdown(title, rawQuestion));
        content = clipText(content, 100000);

        String categoryId = (proposal.categoryId() != null && activeCatIds.contains(proposal.categoryId().toUpperCase(Locale.ROOT)))
                ? proposal.categoryId().toUpperCase(Locale.ROOT)
                : (existing != null && activeCatIds.contains(existing.categoryId())
                ? existing.categoryId()
                : inferCategory(norm, activeCategories));
        String channel = (proposal.channel() != null && VALID_CHANNELS.contains(proposal.channel().toUpperCase(Locale.ROOT)))
                ? proposal.channel().toUpperCase(Locale.ROOT)
                : (existing != null ? existing.channel() : inferChannel(norm, categoryId));
        String urgency = (proposal.urgency() != null && VALID_URGENCIES.contains(proposal.urgency().toUpperCase(Locale.ROOT)))
                ? proposal.urgency().toUpperCase(Locale.ROOT)
                : (existing != null ? existing.urgency() : inferUrgency(norm));
        boolean featured = proposal.isFeatured() != null
                ? proposal.isFeatured()
                : (existing != null ? existing.isFeatured() : inferFeatured(norm));

        Instant scheduledAt = existing != null ? existing.scheduledAt() : null;
        if (proposal.scheduledAtIso() != null && !proposal.scheduledAtIso().isBlank()) {
            scheduledAt = parseIsoOrVnInstant(proposal.scheduledAtIso()).orElse(scheduledAt);
        } else if (AiTextUtils.containsAny(norm, "bo hen gio", "huy hen gio", "khong hen gio")) {
            scheduledAt = null;
        } else if (isScheduleCommand(norm)) {
            Optional<Instant> parsed = parseScheduledPublishDateTime(rawQuestion, norm);
            if (parsed.isPresent()) {
                scheduledAt = parsed.get();
            }
        }

        // Xây whitelist các fileId hợp lệ (từ bản nháp cũ + ảnh mới upload của chính người dùng)
        Set<UUID> allowedIds = new LinkedHashSet<>();
        if (existing != null) {
            if (existing.imageFileId() != null) allowedIds.add(existing.imageFileId());
            for (StoredGalleryEntry g : existing.gallery()) allowedIds.add(g.fileId());
        }
        for (AttachmentInput a : newAttachments) allowedIds.add(a.fileId());

        // Áp dụng quy tắc gắn ảnh chắc chắn trước, rồi kết hợp chú thích/thứ tự hợp lệ từ LLM
        ImageMergeResult baseImages = mergeImages(
                existing == null ? null : existing.imageFileId(),
                existing == null ? List.of() : existing.gallery(),
                newAttachments,
                rawQuestion,
                norm);

        boolean clearAllImages = AiTextUtils.containsAny(norm, "xoa het anh", "bo het anh", "go het anh");
        boolean clearCoverRequested = clearAllImages
                || AiTextUtils.containsAny(norm, "xoa anh bia", "bo anh bia", "go anh bia");
        boolean imageRemovalRequested = clearAllImages
                || AiTextUtils.containsAny(norm, "xoa anh", "bo anh", "go anh", "xoa hinh", "bo hinh", "go hinh");
        Set<UUID> newAttachmentIds = new LinkedHashSet<>();
        for (AttachmentInput a : newAttachments) newAttachmentIds.add(a.fileId());

        UUID coverId = baseImages.coverId();
        if (clearCoverRequested && newAttachments.stream().noneMatch(a -> "COVER".equalsIgnoreCase(a.role()))) {
            coverId = null;
        } else if (proposal.coverFileId() != null) {
            UUID parsedCover = parseUuidOrNull(proposal.coverFileId());
            if (parsedCover != null && allowedIds.contains(parsedCover)) {
                coverId = parsedCover;
            }
        }

        List<StoredGalleryEntry> gallery = new ArrayList<>();
        Set<UUID> seen = new HashSet<>();
        if (!clearAllImages) {
            boolean useProposalGallery = proposal.gallery() != null
                    && (!proposal.gallery().isEmpty() || imageRemovalRequested);
            if (useProposalGallery) {
                for (GeminiLlmClient.DraftGalleryProposal gp : proposal.gallery()) {
                    UUID fid = parseUuidOrNull(gp.fileId());
                    if (fid != null && allowedIds.contains(fid) && !Objects.equals(fid, coverId) && seen.add(fid)) {
                        String cap = (gp.caption() == null || gp.caption().isBlank()) ? "Hình ảnh minh họa" : clipText(gp.caption(), 500);
                        gallery.add(new StoredGalleryEntry(fid, cap));
                    }
                }
                // Đảm bảo ảnh MỚI tải lên trong lượt này không bao giờ bị LLM làm rơi mất
                for (StoredGalleryEntry baseEntry : baseImages.gallery()) {
                    if (newAttachmentIds.contains(baseEntry.fileId())
                            && !Objects.equals(baseEntry.fileId(), coverId)
                            && seen.add(baseEntry.fileId())) {
                        gallery.add(baseEntry);
                    }
                }
            } else {
                // LLM không trả gallery hoặc bỏ trống khi người dùng không yêu cầu xóa ảnh -> giữ nguyên kết quả merge an toàn
                for (StoredGalleryEntry baseEntry : baseImages.gallery()) {
                    if (!Objects.equals(baseEntry.fileId(), coverId) && seen.add(baseEntry.fileId())) {
                        gallery.add(baseEntry);
                    }
                }
            }
        }
        if (coverId == null && !newAttachments.isEmpty() && !clearCoverRequested) {
            // Nếu chưa có ảnh bìa và có ảnh mới, đảm bảo không mất ảnh
            if (gallery.stream().noneMatch(g -> g.fileId().equals(newAttachments.getFirst().fileId()))) {
                coverId = newAttachments.getFirst().fileId();
            }
        }
        if (gallery.size() > 20) {
            gallery = new ArrayList<>(gallery.subList(0, 20));
        }

        return new DraftRow(
                existing == null ? null : existing.id(),
                actor.getId(),
                existing == null ? null : existing.linkedPostId(),
                title,
                slug,
                summary,
                content,
                categoryId,
                channel,
                urgency,
                featured,
                existing == null ? null : existing.sourceUrl(),
                coverId,
                gallery,
                scheduledAt,
                "EDITING",
                Instant.now());
    }

    private DraftRow applyOfflineDraftOrEdit(
            DraftRow existing,
            String rawQuestion,
            String norm,
            List<AttachmentInput> newAttachments,
            List<ContentCategory> activeCategories,
            UserPrincipal actor) {
        if (existing == null) {
            String title = deriveOfflineTitle(rawQuestion);
            String slug = toSlug(title);
            String categoryId = inferCategory(norm, activeCategories);
            String channel = inferChannel(norm, categoryId);
            String urgency = inferUrgency(norm);
            boolean featured = inferFeatured(norm);
            String summary = deriveOfflineSummary(title, rawQuestion);
            String content = buildOfflineMarkdown(title, rawQuestion);
            Instant scheduledAt = isScheduleCommand(norm) ? parseScheduledPublishDateTime(rawQuestion, norm).orElse(null) : null;
            ImageMergeResult merged = mergeImages(null, List.of(), newAttachments, rawQuestion, norm);

            return new DraftRow(
                    null,
                    actor.getId(),
                    null,
                    clipText(title, 200),
                    slug,
                    clipText(summary, 2000),
                    clipText(content, 100000),
                    categoryId,
                    channel,
                    urgency,
                    featured,
                    null,
                    merged.coverId(),
                    merged.gallery(),
                    scheduledAt,
                    "EDITING",
                    Instant.now());
        }

        // Chỉnh sửa bản nháp đang có — chỉ sửa đúng chỗ người dùng yêu cầu, giữ nguyên mọi trường khác
        String title = existing.title();
        String slug = existing.slug();
        String summary = existing.summary();
        String content = existing.content();
        String categoryId = existing.categoryId();
        String channel = existing.channel();
        String urgency = existing.urgency();
        boolean featured = existing.isFeatured();
        Instant scheduledAt = existing.scheduledAt();

        // 1. Tiêu đề
        String newTitle = extractExplicitFieldEdit(rawQuestion,
                "(?i)(?:sua|doi|cap nhat|dat)\\s+tieu\\s+de(?:\\s+bai(?:\\s+vua\\s+dang|\\s+viet|\\s+nay)?)?\\s*(?:thanh|la|:)\\s*[\"“']?([^\"”'\\n]+)[\"”']?",
                "(?i)tieu\\s+de\\s*(?:moi)?\\s*(?:la|:)\\s*[\"“']?([^\"”'\\n]+)[\"”']?");
        if (newTitle != null) {
            title = clipText(stripTrailingExecutionPhrase(newTitle), 200);
            slug = toSlug(title);
        } else if (AiTextUtils.containsAny(norm, "tieu de ngan gon hon", "sua tieu de ngan", "rut gon tieu de")) {
            title = shortenTitle(title);
            slug = toSlug(title);
        }

        // 2. Tóm tắt
        String newSummary = extractExplicitFieldEdit(rawQuestion,
                "(?i)(?:sua|doi|cap nhat)\\s+tom\\s+tat\\s*(?:thanh|la|:)\\s*[\"“']?([^\"”'\\n]+)[\"”']?");
        if (newSummary != null) {
            summary = clipText(stripTrailingExecutionPhrase(newSummary), 2000);
        }

        // 3. Danh mục
        if (AiTextUtils.containsAny(norm, "danh muc", "chuyen muc", "doi muc", "sang muc", "chuyen sang")) {
            String matchedCat = matchCategoryInText(norm, activeCategories);
            if (matchedCat != null) {
                categoryId = matchedCat;
            }
        }

        // 4. Kênh
        if (AiTextUtils.containsAny(norm, "kenh thong bao", "sang thong bao", "doi kenh thong bao")) {
            channel = "ANNOUNCEMENT";
        } else if (AiTextUtils.containsAny(norm, "kenh tin tuc", "doi kenh tin tuc", "bai viet thuong")) {
            channel = "ARTICLE";
        } else if (AiTextUtils.containsAny(norm, "khong gian van hoa", "kenh van hoa")) {
            channel = "CULTURE";
        } else if (AiTextUtils.containsAny(norm, "tin tu so", "kenh so gd")) {
            channel = "DEPARTMENT_FEED";
        }

        // 5. Mức độ & Nổi bật
        if (AiTextUtils.containsAny(norm, "muc do quan trong", "rat quan trong", "doi thanh quan trong")) {
            urgency = "CRITICAL";
        } else if (AiTextUtils.containsAny(norm, "muc do khan", "doi thanh khan")) {
            urgency = "URGENT";
        } else if (AiTextUtils.containsAny(norm, "muc do binh thuong", "bo khan")) {
            urgency = "NORMAL";
        }
        if (AiTextUtils.containsAny(norm, "bo noi bat", "khong noi bat", "tat noi bat", "huy noi bat")) {
            featured = false;
        } else if (AiTextUtils.containsAny(norm, "danh dau noi bat", "bat noi bat", "ghim noi bat", "cho noi bat", "ghim trang chu", "len dau trang chu")) {
            featured = true;
        }

        // 6. Hẹn giờ
        if (AiTextUtils.containsAny(norm, "bo hen gio", "huy hen gio", "khong hen gio")) {
            scheduledAt = null;
        } else if (isScheduleCommand(norm)) {
            Optional<Instant> parsed = parseScheduledPublishDateTime(rawQuestion, norm);
            if (parsed.isPresent()) {
                scheduledAt = parsed.get();
            }
        }

        // 7. Nội dung (thêm lưu ý / bổ sung / thay nội dung / đổi giọng văn)
        String replacedContent = extractExplicitFieldEdit(rawQuestion,
                "(?i)(?:sua|thay|doi)\\s+noi\\s+dung\\s*(?:thanh|la|:)\\s*(.+)");
        String addedNote = extractExplicitFieldEdit(rawQuestion,
                "(?i)(?:them|bo\\s+sung)\\s+(?:luu\\s+y|doan|muc|thong\\s+tin|chi\\s+tiet|noi\\s+dung)\\s*:?\\s*(.+)");
        if (replacedContent != null) {
            content = clipText(stripTrailingExecutionPhrase(replacedContent), 100000);
        } else if (addedNote != null) {
            String noteClean = stripTrailingExecutionPhrase(addedNote).trim();
            if (!noteClean.isBlank()) {
                content = clipText(content + "\n\n## Lưu ý bổ sung\n- " + capitalizeFirst(noteClean), 100000);
            }
        } else if (AiTextUtils.containsAny(norm, "giong van trang trong", "trang trong hon")) {
            if (!content.contains("Trân trọng thông báo")) {
                content = clipText(content + "\n\n> **Trân trọng thông báo** tới Quý Phụ huynh, Cán bộ, Giáo viên và toàn thể Học sinh nhà trường nghiêm túc phối hợp thực hiện.", 100000);
            }
        } else if (newAttachments.isEmpty()
                && newTitle == null
                && newSummary == null
                && !AiTextUtils.containsAny(norm,
                "anh bia", "hinh anh", "xoa anh", "bo anh", "go anh",
                "danh muc", "chuyen muc", "sang muc", "chuyen sang", "doi muc",
                "noi bat", "ghim trang chu", "muc do", "kenh", "hen gio", "hen dang", "len lich", "tieu de")) {
            // Yêu cầu bổ sung tự do vào bài đang soạn
            String cleanedExtra = stripTrailingExecutionPhrase(rawQuestion).trim();
            if (cleanedExtra.length() >= 8) {
                content = clipText(content + "\n\n- " + capitalizeFirst(cleanedExtra), 100000);
            }
        }

        // 8. Hình ảnh (gắn thêm, đổi ảnh bìa, xóa ảnh bìa, cập nhật chú thích)
        ImageMergeResult merged = mergeImages(existing.imageFileId(), existing.gallery(), newAttachments, rawQuestion, norm);

        return new DraftRow(
                existing.id(),
                actor.getId(),
                existing.linkedPostId(),
                title,
                slug,
                summary,
                content,
                categoryId,
                channel,
                urgency,
                featured,
                existing.sourceUrl(),
                merged.coverId(),
                merged.gallery(),
                scheduledAt,
                "EDITING",
                Instant.now());
    }

    private record ImageMergeResult(UUID coverId, List<StoredGalleryEntry> gallery) {}

    private ImageMergeResult mergeImages(
            UUID existingCover,
            List<StoredGalleryEntry> existingGallery,
            List<AttachmentInput> newAttachments,
            String rawQuestion,
            String norm) {
        UUID cover = existingCover;
        List<StoredGalleryEntry> gallery = new ArrayList<>(existingGallery == null ? List.of() : existingGallery);

        if (AiTextUtils.containsAny(norm, "xoa het anh", "bo het anh", "go het anh")) {
            cover = null;
            gallery.clear();
        } else {
            if (AiTextUtils.containsAny(norm, "xoa anh bia", "bo anh bia", "go anh bia")) {
                cover = null;
            }
            if (AiTextUtils.containsAny(norm, "xoa anh minh hoa", "bo anh minh hoa", "go anh minh hoa",
                    "xoa thu vien anh", "bo thu vien anh", "go thu vien anh", "bo het anh phu", "xoa het anh phu")) {
                gallery.clear();
            } else if (newAttachments.isEmpty() && !gallery.isEmpty()) {
                // Xóa 1 ảnh minh họa cụ thể theo số thứ tự ("xóa ảnh thứ 2", "gỡ ảnh 1") hoặc "xóa ảnh cuối"
                Set<Integer> removeIndices = new LinkedHashSet<>();
                Matcher remMatcher = REMOVE_GALLERY_INDEX_PATTERN.matcher(norm == null ? "" : norm);
                while (remMatcher.find()) {
                    try {
                        int oneBased = Integer.parseInt(remMatcher.group(1));
                        if (oneBased >= 1 && oneBased <= gallery.size()) {
                            removeIndices.add(oneBased - 1);
                        }
                    } catch (NumberFormatException ignored) {
                        // ignore out-of-range integer
                    }
                }
                if (!removeIndices.isEmpty()) {
                    List<StoredGalleryEntry> kept = new ArrayList<>();
                    for (int idx = 0; idx < gallery.size(); idx++) {
                        if (!removeIndices.contains(idx)) {
                            kept.add(gallery.get(idx));
                        }
                    }
                    gallery = kept;
                } else if (AiTextUtils.containsAny(norm, "xoa anh cuoi", "bo anh cuoi", "go anh cuoi")) {
                    gallery.remove(gallery.size() - 1);
                }
            }
        }

        String promptCaption = extractExplicitFieldEdit(rawQuestion,
                "(?i)(?:voi\\s+chu\\s+thich|chu\\s+thich\\s*(?:la|:))\\s*[\"“']?([^\"”'\\n]+)[\"”']?");
        boolean promptWantsCover = AiTextUtils.containsAny(norm, "lam anh bia", "doi anh bia", "anh bia bang", "dat lam anh bia");

        for (int i = 0; i < newAttachments.size(); i++) {
            AttachmentInput att = newAttachments.get(i);
            String role = att.role() == null ? "AUTO" : att.role().toUpperCase(Locale.ROOT);
            String caption = firstNonBlank(att.caption(), promptCaption, cleanFilenameCaption(att.fileName()), "Hình ảnh hoạt động nhà trường");
            caption = clipText(caption, 500);

            boolean assignAsCover = "COVER".equals(role)
                    || ("AUTO".equals(role) && i == 0 && (cover == null || promptWantsCover));

            if (assignAsCover) {
                UUID oldCover = cover;
                cover = att.fileId();
                // Gỡ khỏi gallery nếu trùng mã ảnh bìa mới
                gallery.removeIf(g -> g.fileId().equals(att.fileId()));
                // Nếu chỉ "dùng ảnh này làm ảnh bìa" mà ảnh cũ còn hữu ích (và không nói "đổi ảnh bìa" thay thế), vẫn giữ gọn
                if (oldCover != null && !oldCover.equals(att.fileId()) && !AiTextUtils.containsAny(norm, "doi anh bia", "thay anh bia")) {
                    if (gallery.stream().noneMatch(g -> g.fileId().equals(oldCover))) {
                        gallery.add(0, new StoredGalleryEntry(oldCover, "Hình ảnh minh họa"));
                    }
                }
            } else {
                if (!Objects.equals(cover, att.fileId())
                        && gallery.stream().noneMatch(g -> g.fileId().equals(att.fileId()))) {
                    gallery.add(new StoredGalleryEntry(att.fileId(), caption));
                }
            }
        }

        // Nếu không gửi ảnh mới nhưng yêu cầu dùng ảnh trong gallery làm ảnh bìa ("dùng ảnh thứ 2 làm ảnh bìa")
        if (newAttachments.isEmpty() && promptWantsCover && !gallery.isEmpty()) {
            int targetIdx = 0;
            Matcher idxMatcher = Pattern.compile("anh\\s+(?:thu\\s+)?(\\d+)").matcher(norm == null ? "" : norm);
            if (idxMatcher.find()) {
                int oneBased = Integer.parseInt(idxMatcher.group(1));
                if (oneBased >= 1 && oneBased <= gallery.size()) {
                    targetIdx = oneBased - 1;
                }
            }
            StoredGalleryEntry promoted = gallery.remove(targetIdx);
            UUID oldCover = cover;
            cover = promoted.fileId();
            if (oldCover != null && !oldCover.equals(cover)) {
                gallery.add(0, new StoredGalleryEntry(oldCover, "Hình ảnh minh họa"));
            }
        }

        // Nếu không gửi ảnh mới nhưng yêu cầu đổi chú thích ảnh minh họa gần nhất
        if (newAttachments.isEmpty() && promptCaption != null && !gallery.isEmpty()) {
            int lastIdx = gallery.size() - 1;
            StoredGalleryEntry last = gallery.get(lastIdx);
            gallery.set(lastIdx, new StoredGalleryEntry(last.fileId(), clipText(promptCaption, 500)));
        }

        // Giới hạn tối đa 20 ảnh gallery
        if (gallery.size() > 20) {
            gallery = new ArrayList<>(gallery.subList(0, 20));
        }
        return new ImageMergeResult(cover, gallery);
    }

    private List<AttachmentInput> validateAttachments(List<AttachmentInput> attachments, UserPrincipal actor) {
        if (attachments == null || attachments.isEmpty()) {
            return List.of();
        }
        if (attachments.size() > 10) {
            throw invalid("Mỗi lượt chat chỉ đính kèm tối đa 10 ảnh");
        }
        List<AttachmentInput> valid = new ArrayList<>();
        Set<UUID> seen = new HashSet<>();
        for (AttachmentInput att : attachments) {
            if (att == null || att.fileId() == null || !seen.add(att.fileId())) {
                continue;
            }
            StoredFile f = fileRepo.findById(att.fileId())
                    .orElseThrow(() -> invalid("Không tìm thấy tệp ảnh đính kèm đã tải lên"));
            if (!ALLOWED_IMAGE_MIMES.contains(f.getContentType())) {
                throw invalid("Chỉ chấp nhận hình ảnh định dạng PNG hoặc JPEG");
            }
            if (!actor.getId().toString().equals(f.getUploadedBy())) {
                throw new AppException(HttpStatus.FORBIDDEN, "CMS_FORBIDDEN", "Bạn không có quyền sử dụng tệp ảnh này");
            }
            valid.add(new AttachmentInput(
                    att.fileId(),
                    firstNonBlank(att.fileName(), f.getOriginalName(), "image.png"),
                    att.role() == null ? "AUTO" : att.role(),
                    att.caption()));
        }
        if (!valid.isEmpty()) {
            fileRepo.flush();
        }
        return valid;
    }

    private void verifyOwnedOrAttachedImage(UUID fileId, DraftRow draft, UserPrincipal actor) {
        boolean alreadyAttached = Objects.equals(draft.imageFileId(), fileId)
                || draft.gallery().stream().anyMatch(g -> Objects.equals(g.fileId(), fileId));
        StoredFile f = fileRepo.findById(fileId)
                .orElseThrow(() -> invalid("Không tìm thấy hình ảnh"));
        if (!ALLOWED_IMAGE_MIMES.contains(f.getContentType())) {
            throw invalid("Ảnh phải là định dạng PNG hoặc JPEG");
        }
        if (!alreadyAttached && !actor.getId().toString().equals(f.getUploadedBy())) {
            throw new AppException(HttpStatus.FORBIDDEN, "CMS_FORBIDDEN", "Bạn không có quyền sử dụng hình ảnh này");
        }
        fileRepo.flush();
    }

    private Optional<DraftRow> findDraftRow(Long userId) {
        if (userId == null) {
            return Optional.empty();
        }
        List<DraftRow> rows = jdbc.query(
                "SELECT * FROM ai_content_drafts WHERE user_id = ?",
                this::mapDraftRow,
                userId);
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.getFirst());
    }

    private DraftRow upsertDraftRow(DraftRow row) {
        String galleryJson;
        try {
            galleryJson = mapper.writeValueAsString(row.gallery() == null ? List.of() : row.gallery());
        } catch (Exception ex) {
            galleryJson = "[]";
        }
        OffsetDateTime scheduledOffset = row.scheduledAt() == null ? null : row.scheduledAt().atOffset(ZoneOffset.UTC);
        OffsetDateTime now = Instant.now().atOffset(ZoneOffset.UTC);
        Long id = jdbc.queryForObject("""
                INSERT INTO ai_content_drafts(
                    user_id, linked_post_id, title, slug, summary, content, category_id,
                    channel, urgency, is_featured, source_url, image_file_id, gallery_json,
                    scheduled_at, draft_state, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CAST(? AS jsonb), ?, ?, ?)
                ON CONFLICT (user_id) DO UPDATE SET
                    linked_post_id = EXCLUDED.linked_post_id,
                    title = EXCLUDED.title,
                    slug = EXCLUDED.slug,
                    summary = EXCLUDED.summary,
                    content = EXCLUDED.content,
                    category_id = EXCLUDED.category_id,
                    channel = EXCLUDED.channel,
                    urgency = EXCLUDED.urgency,
                    is_featured = EXCLUDED.is_featured,
                    source_url = EXCLUDED.source_url,
                    image_file_id = EXCLUDED.image_file_id,
                    gallery_json = EXCLUDED.gallery_json,
                    scheduled_at = EXCLUDED.scheduled_at,
                    draft_state = EXCLUDED.draft_state,
                    updated_at = EXCLUDED.updated_at
                RETURNING id
                """,
                Long.class,
                row.userId(),
                row.linkedPostId(),
                row.title(),
                row.slug(),
                row.summary(),
                row.content(),
                row.categoryId(),
                row.channel(),
                row.urgency(),
                row.isFeatured(),
                row.sourceUrl(),
                row.imageFileId(),
                galleryJson,
                scheduledOffset,
                row.draftState(),
                now);
        return new DraftRow(
                id, row.userId(), row.linkedPostId(), row.title(), row.slug(), row.summary(), row.content(),
                row.categoryId(), row.channel(), row.urgency(), row.isFeatured(), row.sourceUrl(),
                row.imageFileId(), row.gallery(), row.scheduledAt(), row.draftState(), now.toInstant());
    }

    private void deleteDraftRow(Long userId) {
        jdbc.update("DELETE FROM ai_content_drafts WHERE user_id = ?", userId);
    }

    private DraftRow mapDraftRow(ResultSet rs, int idx) throws SQLException {
        String rawGallery = rs.getString("gallery_json");
        List<StoredGalleryEntry> gallery = new ArrayList<>();
        if (rawGallery != null && !rawGallery.isBlank()) {
            try {
                JsonNode arr = mapper.readTree(rawGallery);
                if (arr.isArray()) {
                    for (JsonNode n : arr) {
                        UUID fid = parseUuidOrNull(n.path("fileId").asString(""));
                        if (fid != null) {
                            gallery.add(new StoredGalleryEntry(fid, n.path("caption").asString("Hình ảnh minh họa")));
                        }
                    }
                }
            } catch (Exception ignored) {
                // ignore malformed json
            }
        }
        Long linked = rs.getObject("linked_post_id") == null ? null : rs.getLong("linked_post_id");
        UUID cover = rs.getObject("image_file_id", UUID.class);
        OffsetDateTime sched = rs.getObject("scheduled_at", OffsetDateTime.class);
        OffsetDateTime upd = rs.getObject("updated_at", OffsetDateTime.class);
        return new DraftRow(
                rs.getLong("id"),
                rs.getLong("user_id"),
                linked,
                rs.getString("title"),
                rs.getString("slug"),
                rs.getString("summary"),
                rs.getString("content"),
                rs.getString("category_id"),
                rs.getString("channel"),
                rs.getString("urgency"),
                rs.getBoolean("is_featured"),
                rs.getString("source_url"),
                cover,
                gallery,
                sched == null ? null : sched.toInstant(),
                rs.getString("draft_state"),
                upd == null ? Instant.now() : upd.toInstant());
    }

    private String resolveEffectiveState(DraftRow row) {
        if (row == null) {
            return null;
        }
        if (row.linkedPostId() == null || "EDITING".equals(row.draftState())) {
            return row.draftState();
        }
        return postRepo.findById(row.linkedPostId())
                .map(post -> switch (post.getStatus()) {
                    case "PUBLISHED" -> "PUBLISHED";
                    case "SCHEDULED" -> "SCHEDULED";
                    case "IN_REVIEW" -> "SUBMITTED";
                    default -> "SAVED_DRAFT";
                })
                .orElse(row.draftState());
    }

    private static boolean isPlaceholderDraft(DraftRow row) {
        return row != null && IMAGE_ONLY_PLACEHOLDER_TITLE.equals(row.title());
    }

    private static boolean isAttachmentOnlyMessage(String rawQuestion, String norm, List<AttachmentInput> validatedAttachments) {
        if (validatedAttachments == null || validatedAttachments.isEmpty()) {
            return false;
        }
        if (rawQuestion == null || rawQuestion.isBlank()) {
            return true;
        }
        return Set.of(
                "dinh kem hinh anh cho bai viet",
                "dinh kem anh cho bai viet",
                "dinh kem anh",
                "gui anh",
                "them anh",
                "anh nay",
                "them anh nay").contains(norm);
    }

    private DraftRow restorePreservedImagesIfMissing(
            DraftRow working,
            UUID preservedCover,
            List<StoredGalleryEntry> preservedGallery,
            String rawQuestion,
            String norm,
            List<AttachmentInput> newAttachments) {
        if (preservedCover == null && (preservedGallery == null || preservedGallery.isEmpty())) {
            return working;
        }
        ImageMergeResult merged = mergeImages(preservedCover, preservedGallery, newAttachments, rawQuestion, norm);
        return new DraftRow(
                working.id(), working.userId(), working.linkedPostId(),
                working.title(), working.slug(), working.summary(), working.content(),
                working.categoryId(), working.channel(), working.urgency(), working.isFeatured(),
                working.sourceUrl(), merged.coverId(), merged.gallery(),
                working.scheduledAt(), working.draftState(), working.updatedAt());
    }

    private DraftDto toDto(DraftRow row, UserPrincipal actor) {
        List<CategoryOption> cats = loadActiveCategories().stream()
                .map(c -> new CategoryOption(c.getId(), c.getName()))
                .toList();
        String catLabel = cats.stream()
                .filter(c -> c.id().equals(row.categoryId()))
                .map(CategoryOption::name)
                .findFirst()
                .orElse(row.categoryId());

        ContentPost linkedPost = row.linkedPostId() == null
                ? null
                : postRepo.findByIdWithCategory(row.linkedPostId()).orElse(null);
        String postStatus = linkedPost == null ? null : linkedPost.getStatus();
        boolean isPublicNow = linkedPost != null && ContentService.visible(linkedPost, Instant.now());
        String effectiveState = resolveEffectiveState(row);

        // Chỉ dùng /api/v1/public/assets/ khi bản nháp đang ở trạng thái PUBLISHED (ảnh đã đồng bộ lên bài công khai);
        // khi đang EDITING bài vừa đăng, ảnh mới đính kèm chưa công khai nên bắt buộc dùng /api/v1/files/ (tránh 404).
        String assetPrefix = (isPublicNow && "PUBLISHED".equals(effectiveState))
                ? "/api/v1/public/assets/"
                : "/api/v1/files/";
        String coverUrl = row.imageFileId() == null ? null : assetPrefix + row.imageFileId();
        List<GalleryDraftItem> galleryDtos = row.gallery().stream()
                .map(g -> new GalleryDraftItem(g.fileId(), assetPrefix + g.fileId(), g.caption()))
                .toList();

        String publicUrl = isPublicNow ? PortalPublishedContent.portalPath(linkedPost) : null;
        String adminUrl = row.linkedPostId() == null ? null : "/portal/noi-dung?article=" + row.linkedPostId();

        return new DraftDto(
                row.id(),
                row.linkedPostId(),
                row.title(),
                row.slug(),
                row.summary(),
                row.content(),
                row.categoryId(),
                catLabel,
                row.channel(),
                row.urgency(),
                row.isFeatured(),
                row.sourceUrl(),
                row.imageFileId(),
                coverUrl,
                galleryDtos,
                row.scheduledAt() == null ? null : row.scheduledAt().toString(),
                row.scheduledAt() == null ? null : formatVnInstant(row.scheduledAt()),
                effectiveState,
                postStatus,
                publicUrl,
                adminUrl,
                canPublishDirectly(actor),
                cats,
                row.updatedAt().toString());
    }

    private List<ContentCategory> loadActiveCategories() {
        return categoryRepo.findAll(org.springframework.data.domain.Sort.by("name")).stream()
                .filter(ContentCategory::isActive)
                .toList();
    }

    private String ensureUniqueSlug(String baseSlug, Long currentPostId) {
        String clean = toSlug(baseSlug);
        String candidate = clean;
        int suffix = 2;
        while (currentPostId == null
                ? postRepo.existsBySlug(candidate)
                : postRepo.existsBySlugAndIdNot(candidate, currentPostId)) {
            String ext = "-" + suffix++;
            int maxBase = Math.max(10, 230 - ext.length());
            candidate = (clean.length() > maxBase ? clean.substring(0, maxBase).replaceAll("-+$", "") : clean) + ext;
            if (suffix > 50) {
                candidate = clean.substring(0, Math.min(clean.length(), 180)) + "-" + UUID.randomUUID().toString().substring(0, 8);
                break;
            }
        }
        return candidate;
    }

    private String serializeDraftForLlm(DraftRow row) {
        try {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("title", row.title());
            m.put("summary", row.summary());
            m.put("content", row.content());
            m.put("categoryId", row.categoryId());
            m.put("channel", row.channel());
            m.put("urgency", row.urgency());
            m.put("isFeatured", row.isFeatured());
            m.put("scheduledAtIso", row.scheduledAt() == null ? null : row.scheduledAt().atZone(AiTextUtils.VN_ZONE).format(ISO_VN_FMT));
            m.put("coverFileId", row.imageFileId() == null ? null : row.imageFileId().toString());
            m.put("gallery", row.gallery().stream().map(g -> Map.of("fileId", g.fileId().toString(), "caption", g.caption())).toList());
            return mapper.writeValueAsString(m);
        } catch (Exception ex) {
            return "";
        }
    }

    private static List<GeminiLlmClient.ChatTurn> sanitizeHistoryForLlm(List<AiService.SessionTurn> history, String viewerName) {
        if (history == null || history.isEmpty()) {
            return List.of();
        }
        List<GeminiLlmClient.ChatTurn> out = new ArrayList<>();
        int start = Math.max(0, history.size() - 4);
        for (int i = start; i < history.size(); i++) {
            AiService.SessionTurn t = history.get(i);
            if (t == null || t.question() == null || t.answer() == null) continue;
            if (AiTextUtils.containsStrictPersonalIdentifier(t.question())
                    || AiTextUtils.containsStrictPersonalIdentifier(t.answer())) continue;
            String q = AiTextUtils.maskContactsForLlm(AiTextUtils.anonymizeForLlm(t.question(), viewerName)).maskedText();
            String a = AiTextUtils.maskContactsForLlm(AiTextUtils.anonymizeForLlm(t.answer(), viewerName)).maskedText();
            if (!q.isBlank() && !a.isBlank()
                    && !AiTextUtils.containsSensitiveIdentifier(q)
                    && !AiTextUtils.containsSensitiveIdentifier(a)) {
                out.add(new GeminiLlmClient.ChatTurn(q, a));
            }
        }
        return out;
    }

    private void requireAuthor(UserPrincipal actor) {
        if (!canAutoPost(actor)) {
            throw new AppException(HttpStatus.FORBIDDEN, "CMS_FORBIDDEN", "Tài khoản không có quyền biên tập nội dung");
        }
    }

    private AiService.Answer answer(
            String text, DraftDto draft, boolean llmUsed, String llmModel, List<String> suggestions) {
        return new AiService.Answer(
                UUID.randomUUID(),
                text,
                List.of(),
                false,
                draft != null && !"PUBLISHED".equals(draft.draftState()),
                "ANSWERED",
                ANSWER_MODE,
                "school-ai-v2",
                llmUsed ? 3 : 2,
                llmUsed,
                llmUsed ? llmModel : null,
                AiTextUtils.DISCLAIMER,
                null,
                suggestions,
                draft);
    }

    private String buildPreviewReply(
            String llmReply, boolean isNew, boolean editingPublished, DraftDto dto, int attachedCount) {
        if (llmReply != null && !llmReply.isBlank()) {
            return llmReply;
        }
        StringBuilder sb = new StringBuilder();
        if (editingPublished) {
            sb.append("Mình đã cập nhật bản nháp từ bài viết **#").append(dto.linkedPostId()).append("**. ");
            sb.append("Khi bạn xác nhận đăng lại, hệ thống sẽ tự động thu hồi phiên bản cũ và xuất bản phiên bản mới với đầy đủ lịch sử kiểm toán.\n");
        } else if (isNew) {
            sb.append("Mình đã soạn xong bản xem trước bài viết **").append(dto.title()).append("**.\n");
        } else {
            sb.append("Mình đã cập nhật bản nháp bài viết **").append(dto.title()).append("**");
            if (attachedCount > 0) {
                sb.append(" kèm ").append(attachedCount).append(" hình ảnh vừa gửi");
            }
            sb.append(".\n");
        }
        if (dto.scheduledAtDisplay() != null) {
            sb.append("Thời gian hẹn đăng đang đặt: **").append(dto.scheduledAtDisplay()).append("**.\n");
        }
        if (dto.canPublishDirectly()) {
            sb.append("Bạn kiểm tra lại trên **Thẻ xem trước** bên dưới, có thể nhắn yêu cầu chỉnh sửa/thêm ảnh tiếp, hoặc bấm **Đăng ngay** / **Hẹn giờ đăng** (hay nhắn *\"đăng luôn\"*).");
        } else {
            sb.append("Bạn kiểm tra lại trên **Thẻ xem trước** bên dưới, có thể nhắn sửa/thêm ảnh tiếp, rồi bấm **Gửi BGH duyệt** (hoặc nhắn *\"gửi duyệt\"*) để trình Ban Giám hiệu xuất bản.");
        }
        return sb.toString();
    }

    private List<String> followUpHints(DraftDto dto) {
        if (dto == null) {
            return List.of("Soạn thông báo mới đăng lên trang chủ");
        }
        if ("PUBLISHED".equals(dto.draftState()) || "SCHEDULED".equals(dto.draftState())) {
            return List.of(
                    "Sửa tiêu đề bài vừa đăng ngắn gọn hơn",
                    "Soạn bài viết mới khác");
        }
        if ("SUBMITTED".equals(dto.draftState())) {
            return List.of("Soạn bài viết mới khác");
        }
        if (dto.canPublishDirectly()) {
            return List.of("Đăng luôn bài này", "Sửa tiêu đề ngắn gọn hơn", "Hẹn đăng lúc 8h sáng mai");
        }
        return List.of("Gửi BGH duyệt bài này", "Sửa tiêu đề ngắn gọn hơn", "Lưu nháp bài này");
    }

    // =========================================================================
    // PHÂN LOẠI Ý ĐỊNH & XỬ LÝ NGÔN NGỮ TIẾNG VIỆT
    // =========================================================================

    private static boolean isSkipConfirmationRequested(String norm) {
        return AiTextUtils.containsAny(norm,
                "khong can hoi", "khong hoi lai", "khong can xac nhan",
                "bo qua xac nhan", "dang ngay khong hoi", "dang luon khong hoi");
    }

    private static boolean isAlsoExecuteAfterEdit(String norm) {
        return AiTextUtils.containsAny(norm,
                "roi dang", "va dang ngay", "va dang luon", "xong dang luon", "xong dang ngay",
                "roi gui duyet", "va gui duyet", "roi hen dang", "va hen dang",
                "roi luu nhap", "va luu nhap", "xong luu nhap",
                "dang lai luon", "dang lai ngay");
    }

    private static boolean isStartNewArticleCommand(String norm, boolean hasAttachments) {
        if (AiTextUtils.containsAny(norm,
                "soan bai moi", "viet bai moi", "tao bai moi", "soan thong bao moi", "viet thong bao moi",
                "dang bai moi", "dang thong bao moi", "soan bai khac", "viet bai khac", "tao thong bao moi")) {
            return true;
        }
        if (AiTextUtils.containsAny(norm, "bai moi", "thong bao moi")
                && AiTextUtils.containsAny(norm, "soan", "viet", "tao", "dang")) {
            return true;
        }
        return hasAttachments && AiTextUtils.containsAny(norm, "bai moi", "thong bao moi", "soan bai", "tao bai");
    }

    private static boolean isComposeNewIntent(String norm) {
        return AiTextUtils.containsAny(norm,
                "soan bai", "soan thong bao", "soan giup", "soan va dang",
                "viet bai", "viet thong bao", "tao bai viet", "tao bai",
                "dang bai", "dang tin", "dang thong bao", "tu dong dang");
    }

    private static boolean isEditCompletedDraftCommand(String norm) {
        return AiTextUtils.containsAny(norm,
                "bai vua dang", "bai vua gui", "bai vua len lich", "sua lai bai",
                "chinh sua bai vua", "them anh vao bai vua", "doi tieu de bai vua",
                "cap nhat bai vua", "sua tieu de bai nay", "sua noi dung bai nay");
    }

    private static boolean isDiscardCommand(String norm) {
        return AiTextUtils.containsAny(norm,
                "huy nhap", "bo nhap", "xoa nhap", "huy ban nhap", "bo ban nhap",
                "xoa ban nhap", "huy bai nhap", "bo bai nhap", "xoa bai nhap",
                "khong dang nua", "huy bai dang soan");
    }

    private static boolean isPreviewOnlyCommand(String norm) {
        return AiTextUtils.containsAny(norm, "xem lai ban nhap", "xem ban nhap", "xem truoc bai", "hien ban nhap");
    }

    private static boolean isSaveDraftCommand(String norm) {
        return AiTextUtils.containsAny(norm, "luu nhap", "chi luu nhap", "luu ban nhap");
    }

    private static boolean isSubmitReviewCommand(String norm) {
        return AiTextUtils.containsAny(norm, "gui duyet", "gui ban giam hieu", "trinh ban giam hieu", "gui bgh", "trinh duyet");
    }

    private static boolean isScheduleCommand(String norm) {
        return AiTextUtils.containsAny(norm, "hen dang", "hen gio dang", "len lich dang", "hen gio xuat ban", "xac nhan hen");
    }

    private static boolean isPureActionCommand(String norm) {
        if (isEditSignal(norm)) {
            return false;
        }
        return isSaveDraftCommand(norm)
                || isSubmitReviewCommand(norm)
                || isScheduleCommand(norm)
                || AiTextUtils.containsAny(norm,
                "dang luon", "dang ngay", "dang di", "dang bai nay", "dang bai di", "dang bai luon",
                "dang lai", "xuat ban", "xuat ban luon", "xuat ban ngay",
                "ok dang", "dong y dang", "xac nhan dang", "duyet va dang", "duyet dang");
    }

    private static boolean isEditSignal(String norm) {
        return AiTextUtils.containsAny(norm,
                "sua", "doi", "them", "bo sung", "xoa", "go anh", "cap nhat", "luu y",
                "bo noi bat", "tat noi bat", "huy noi bat", "danh dau noi bat", "bat noi bat", "cho noi bat", "ghim noi bat", "ghim trang chu",
                "bo hen gio", "huy hen gio", "khong hen gio",
                "chuyen sang", "sang muc", "doi muc",
                "viet lai", "ngan gon hon", "dai hon", "trang trong hon",
                "tieu de", "tom tat", "noi dung", "danh muc", "chuyen muc", "anh bia", "chu thich");
    }

    private static boolean isDraftFollowUpCommand(String norm) {
        return isDiscardCommand(norm)
                || isPreviewOnlyCommand(norm)
                || isPureActionCommand(norm)
                || isEditSignal(norm)
                || AiTextUtils.containsAny(norm, "ban nhap", "bai nhap", "bai viet", "bai nay", "hinh anh", "anh minh hoa", "muc do", "kenh");
    }

    private static boolean isUnrelatedSchoolQuery(String norm) {
        // Nếu người dùng hỏi dữ liệu trường/quy chế bình thường trong khi có bản nháp dở -> để Tầng 1/2/3 trả lời!
        if (AiTextUtils.containsAny(norm, "bai viet", "ban nhap", "bai nhap", "tieu de", "tom tat", "anh bia", "dang bai", "hen dang", "gui duyet", "luu nhap", "huy nhap")) {
            return false;
        }
        return AiTextUtils.containsAny(norm,
                "chuyen can", "si so", "so diem", "thoi khoa bieu", "diem trung binh",
                "hoc ba", "don nghi phep", "cong van", "muon sach", "qua han",
                "mat khau", "dang nhap", "tai khoan", "diem thi", "lich thi", "lich day", "lich hoc",
                "lop chu nhiem", "hoc phi", "khoan thu", "thu vien", "cau lac bo", "thi tot nghiep",
                "nghi hoc", "buoi vang", "de on tap", "y te",
                "thong tu 22", "quy che", "dia chi truong", "tuyen sinh lop 10", "xin chao", "chao", "hi", "hello");
    }

    private static String inferOfflineAction(boolean hasExisting, String norm, boolean hasScheduledTime) {
        if (isSaveDraftCommand(norm)) return "SAVE_DRAFT";
        if (isSubmitReviewCommand(norm)) return "SUBMIT_REVIEW";
        if (isScheduleCommand(norm) && hasScheduledTime) return "SCHEDULE_PUBLISH";
        if (isSkipConfirmationRequested(norm) || (hasExisting && isAlsoExecuteAfterEdit(norm))) {
            return hasScheduledTime ? "SCHEDULE_PUBLISH" : "PUBLISH_NOW";
        }
        return "DRAFT_EDIT";
    }

    // =========================================================================
    // PHÂN TÍCH NGÀY GIỜ TIẾNG VIỆT (Asia/Ho_Chi_Minh)
    // =========================================================================

    static Optional<Instant> parseScheduledPublishDateTime(String rawText, String norm) {
        if (rawText == null || rawText.isBlank()) {
            return Optional.empty();
        }
        String nfc = Normalizer.normalize(rawText, Normalizer.Form.NFC);
        String folded = foldSameLength(nfc);
        Matcher kw = Pattern.compile("(?:hen\\s+(?:gio\\s+)?(?:dang|xuat\\s+ban)|len\\s+lich\\s+(?:dang|xuat\\s+ban)?)").matcher(folded);
        int lastStart = -1;
        while (kw.find()) {
            lastStart = kw.start();
        }
        if (lastStart >= 0) {
            String tail = nfc.substring(lastStart);
            Optional<Instant> fromTail = parseVietnameseDateTime(tail, AiTextUtils.normalizeAscii(tail), true);
            if (fromTail.isPresent()) {
                return fromTail;
            }
        }
        return parseVietnameseDateTime(rawText, norm, true);
    }

    public static Optional<Instant> parseVietnameseDateTime(String rawText, String norm) {
        return parseVietnameseDateTime(rawText, norm, false);
    }

    private static Optional<Instant> parseVietnameseDateTime(String rawText, String norm, boolean preferLastMatch) {
        if (rawText == null || rawText.isBlank()) {
            return Optional.empty();
        }
        ZonedDateTime nowVn = ZonedDateTime.now(AiTextUtils.VN_ZONE).withSecond(0).withNano(0);

        // 1. ISO date-time (2026-12-20 08:00, 2026-12-20 8:00 hoặc 2026-12-20T08:00:00+07:00)
        // Không gọi đệ quy sang parseIsoOrVnInstant để tránh StackOverflowError khi giờ 1 chữ số hoặc ngày sai (vd: 2026-02-30)
        Matcher iso = ISO_DT_PATTERN.matcher(rawText);
        Optional<Instant> isoMatch = Optional.empty();
        boolean sawInvalidIso = false;
        while (iso.find()) {
            Optional<Instant> direct = parseIsoOnly(iso.group(0));
            if (direct.isPresent()) {
                isoMatch = direct;
                if (!preferLastMatch) return isoMatch;
                continue;
            }
            try {
                LocalDate d = LocalDate.parse(iso.group(1));
                int h = Integer.parseInt(iso.group(2));
                int m = Integer.parseInt(iso.group(3));
                int sec = iso.group(4) == null ? 0 : Integer.parseInt(iso.group(4));
                if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && sec >= 0 && sec <= 59) {
                    isoMatch = Optional.of(d.atTime(h, m, sec).atZone(AiTextUtils.VN_ZONE).toInstant());
                    if (!preferLastMatch) return isoMatch;
                } else {
                    sawInvalidIso = true;
                }
            } catch (Exception ignored) {
                sawInvalidIso = true;
            }
        }
        if (isoMatch.isPresent()) {
            return isoMatch;
        }
        if (sawInvalidIso) {
            return Optional.empty();
        }

        String text = norm == null ? AiTextUtils.normalizeAscii(rawText) : norm;

        // 2. "sau 30 phút", "sau 2 tiếng"
        Matcher after = VN_AFTER_DURATION_PATTERN.matcher(text);
        Optional<Instant> afterMatch = Optional.empty();
        while (after.find()) {
            int qty = Integer.parseInt(after.group(1));
            String unit = after.group(2);
            if (qty > 0 && qty <= 720) {
                ZonedDateTime target = "phut".equals(unit) ? nowVn.plusMinutes(qty) : nowVn.plusHours(qty);
                afterMatch = Optional.of(target.toInstant());
                if (!preferLastMatch) return afterMatch;
            }
        }
        if (afterMatch.isPresent()) {
            return afterMatch;
        }

        // 3. "8h30 sáng ngày 20/12/2026" (lưu ý dùng rawText giữ dấu '/' hoặc chuẩn hóa nhẹ giữ '/')
        String dateAware = normalizeKeepDateSeparators(rawText);

        Matcher m1 = VN_TIME_DATE_PATTERN.matcher(dateAware);
        Optional<Instant> bestExplicit = Optional.empty();
        int bestExplicitPos = -1;
        while (m1.find()) {
            Optional<Instant> res = buildVnInstant(
                    m1.group(4), m1.group(5), m1.group(6),
                    m1.group(1), m1.group(2), m1.group(3), nowVn);
            if (res.isPresent()) {
                if (!preferLastMatch) return res;
                if (m1.end() >= bestExplicitPos) {
                    bestExplicit = res;
                    bestExplicitPos = m1.end();
                }
            }
        }

        // 4. "ngày 20/12/2026 lúc 14h30"
        Matcher m2 = VN_DATE_TIME_PATTERN.matcher(dateAware);
        while (m2.find()) {
            Optional<Instant> res = buildVnInstant(
                    m2.group(1), m2.group(2), m2.group(3),
                    m2.group(4), m2.group(5), m2.group(6), nowVn);
            if (res.isPresent()) {
                if (!preferLastMatch) return res;
                if (m2.end() >= bestExplicitPos) {
                    bestExplicit = res;
                    bestExplicitPos = m2.end();
                }
            }
        }
        if (bestExplicit.isPresent()) {
            return bestExplicit;
        }

        // 5. Thứ trong tuần tương đối: "8h sáng thứ 2 tuần sau", "thứ 6 tuần này lúc 14h30", "chủ nhật tuần sau 9h"
        Optional<Instant> bestWeekday = Optional.empty();
        int bestWeekdayPos = -1;
        Matcher mw1 = VN_TIME_WEEKDAY_PATTERN.matcher(dateAware);
        while (mw1.find()) {
            int rawHour = Integer.parseInt(mw1.group(1));
            int minute = mw1.group(2) == null ? 0 : Integer.parseInt(mw1.group(2));
            Optional<Instant> res = buildRelativeWeekdayInstant(rawHour, minute, mw1.group(3), mw1.group(4), mw1.group(5), nowVn);
            if (res.isPresent()) {
                if (!preferLastMatch) return res;
                if (mw1.end() >= bestWeekdayPos) {
                    bestWeekday = res;
                    bestWeekdayPos = mw1.end();
                }
            }
        }
        Matcher mw2 = VN_WEEKDAY_TIME_PATTERN.matcher(dateAware);
        while (mw2.find()) {
            String period = mw2.group(6) != null ? mw2.group(6) : mw2.group(1);
            int rawHour = Integer.parseInt(mw2.group(4));
            int minute = mw2.group(5) == null ? 0 : Integer.parseInt(mw2.group(5));
            Optional<Instant> res = buildRelativeWeekdayInstant(rawHour, minute, period, mw2.group(2), mw2.group(3), nowVn);
            if (res.isPresent()) {
                if (!preferLastMatch) return res;
                if (mw2.end() >= bestWeekdayPos) {
                    bestWeekday = res;
                    bestWeekdayPos = mw2.end();
                }
            }
        }
        if (bestWeekday.isPresent()) {
            return bestWeekday;
        }

        // 6. "ngày mai lúc 8h sáng", "sáng mai 8h", "chiều nay lúc 15h"
        Optional<Instant> bestRelative = Optional.empty();
        int bestRelativePos = -1;
        Matcher mDayFirst = VN_DAY_THEN_TIME_PATTERN.matcher(dateAware);
        while (mDayFirst.find()) {
            String prePeriod = mDayFirst.group(1);
            String dayWord = mDayFirst.group(2);
            int rawHour = Integer.parseInt(mDayFirst.group(3));
            int minute = mDayFirst.group(4) == null ? 0 : Integer.parseInt(mDayFirst.group(4));
            String postPeriod = mDayFirst.group(5);
            String period = postPeriod != null ? postPeriod : prePeriod;
            Optional<Instant> resolved = buildRelativeVnInstant(rawHour, minute, period, dayWord, nowVn);
            if (resolved.isPresent()) {
                if (!preferLastMatch) return resolved;
                if (mDayFirst.end() >= bestRelativePos) {
                    bestRelative = resolved;
                    bestRelativePos = mDayFirst.end();
                }
            }
        }
        if (bestRelative.isPresent()) {
            return bestRelative;
        }

        // 7. "8h sáng mai", "7h30 ngày mai", "8 giờ 30 phút chiều mai", "15h chiều nay", "20h"
        Matcher m3 = VN_RELATIVE_TIME_PATTERN.matcher(dateAware);
        while (m3.find()) {
            int rawHour = Integer.parseInt(m3.group(1));
            int minute = m3.group(2) == null ? 0 : Integer.parseInt(m3.group(2));
            String period = m3.group(3);
            String dayWord = m3.group(4);
            Optional<Instant> resolved = buildRelativeVnInstant(rawHour, minute, period, dayWord, nowVn);
            if (resolved.isPresent()) {
                if (!preferLastMatch) return resolved;
                if (m3.end() >= bestRelativePos) {
                    bestRelative = resolved;
                    bestRelativePos = m3.end();
                }
            }
        }
        return bestRelative;
    }

    private static Optional<Instant> buildRelativeWeekdayInstant(
            int rawHour, int minute, String period, String weekdayPhrase, String weekModifier, ZonedDateTime nowVn) {
        int hour = adjustHour(rawHour, period);
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || weekdayPhrase == null) {
            return Optional.empty();
        }
        DayOfWeek targetDow = parseVietnameseWeekday(weekdayPhrase);
        if (targetDow == null) {
            return Optional.empty();
        }
        LocalDate mondayThisWeek = nowVn.toLocalDate().with(DayOfWeek.MONDAY);
        int offsetDays = targetDow.getValue() - DayOfWeek.MONDAY.getValue();
        LocalDate targetDate;
        if (weekModifier != null && (weekModifier.contains("sau") || weekModifier.contains("toi"))) {
            targetDate = mondayThisWeek.plusWeeks(1).plusDays(offsetDays);
        } else if (weekModifier != null && weekModifier.contains("nay")) {
            targetDate = mondayThisWeek.plusDays(offsetDays);
        } else {
            // Không ghi "tuần này"/"tuần sau" -> chọn lần tới gần nhất ở tương lai
            targetDate = mondayThisWeek.plusDays(offsetDays);
            if (!targetDate.atTime(hour, minute).atZone(AiTextUtils.VN_ZONE).isAfter(nowVn)) {
                targetDate = targetDate.plusWeeks(1);
            }
        }
        return Optional.of(targetDate.atTime(hour, minute).atZone(AiTextUtils.VN_ZONE).toInstant());
    }

    private static DayOfWeek parseVietnameseWeekday(String phrase) {
        String p = phrase.trim().replaceAll("\\s+", " ");
        return switch (p) {
            case "thu 2", "thu hai" -> DayOfWeek.MONDAY;
            case "thu 3", "thu ba" -> DayOfWeek.TUESDAY;
            case "thu 4", "thu tu" -> DayOfWeek.WEDNESDAY;
            case "thu 5", "thu nam" -> DayOfWeek.THURSDAY;
            case "thu 6", "thu sau" -> DayOfWeek.FRIDAY;
            case "thu 7", "thu bay" -> DayOfWeek.SATURDAY;
            case "chu nhat" -> DayOfWeek.SUNDAY;
            default -> null;
        };
    }

    private static Optional<Instant> buildRelativeVnInstant(
            int rawHour, int minute, String period, String dayWord, ZonedDateTime nowVn) {
        int hour = adjustHour(rawHour, period);
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
            return Optional.empty();
        }
        LocalDate baseDate = nowVn.toLocalDate();
        if ("ngay mai".equals(dayWord) || "mai".equals(dayWord)) {
            baseDate = baseDate.plusDays(1);
        } else if ("ngay mot".equals(dayWord) || "mot".equals(dayWord)) {
            baseDate = baseDate.plusDays(2);
        } else if ("hom nay".equals(dayWord) || "nay".equals(dayWord)) {
            // Giữ nguyên hôm nay; nếu đã qua giờ sẽ bị chặn ở bước kiểm tra quá khứ thay vì tự nhảy sang ngày mai
        } else if (dayWord == null && !baseDate.atTime(hour, minute).atZone(AiTextUtils.VN_ZONE).isAfter(nowVn)) {
            baseDate = baseDate.plusDays(1);
        }
        return Optional.of(baseDate.atTime(hour, minute).atZone(AiTextUtils.VN_ZONE).toInstant());
    }

    private static Optional<Instant> parseIsoOnly(String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        String trimmed = raw.trim();
        try {
            return Optional.of(Instant.parse(trimmed));
        } catch (DateTimeParseException ignored) {
            // try offset
        }
        try {
            return Optional.of(OffsetDateTime.parse(trimmed).toInstant());
        } catch (DateTimeParseException ignored) {
            // try local datetime
        }
        try {
            String normalized = trimmed.replace(' ', 'T');
            LocalDateTime ldt = LocalDateTime.parse(normalized);
            return Optional.of(ldt.atZone(AiTextUtils.VN_ZONE).toInstant());
        } catch (DateTimeParseException ignored) {
            return Optional.empty();
        }
    }

    private static Optional<Instant> parseIsoOrVnInstant(String raw) {
        Optional<Instant> iso = parseIsoOnly(raw);
        return iso.isPresent() ? iso : parseVietnameseDateTime(raw, null);
    }

    private static Optional<Instant> buildVnInstant(
            String dayStr, String monthStr, String yearStr,
            String hourStr, String minStr, String period, ZonedDateTime nowVn) {
        try {
            int day = Integer.parseInt(dayStr);
            int month = Integer.parseInt(monthStr);
            int year = yearStr == null
                    ? nowVn.getYear()
                    : (yearStr.length() == 2 ? 2000 + Integer.parseInt(yearStr) : Integer.parseInt(yearStr));
            int hour = adjustHour(Integer.parseInt(hourStr), period);
            int minute = minStr == null ? 0 : Integer.parseInt(minStr);
            if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
                return Optional.empty();
            }
            LocalDate date = LocalDate.of(year, month, day);
            ZonedDateTime zdt = date.atTime(hour, minute).atZone(AiTextUtils.VN_ZONE);
            if (yearStr == null && !zdt.isAfter(nowVn)) {
                zdt = date.plusYears(1).atTime(hour, minute).atZone(AiTextUtils.VN_ZONE);
            }
            return Optional.of(zdt.toInstant());
        } catch (Exception ex) {
            return Optional.empty();
        }
    }

    private static int adjustHour(int hour, String period) {
        if (period == null) return hour;
        if (("chieu".equals(period) || "toi".equals(period) || "dem".equals(period)) && hour >= 1 && hour <= 11) {
            return hour + 12;
        }
        if ("sang".equals(period) && hour == 12) {
            return 0;
        }
        return hour;
    }

    private static String normalizeKeepDateSeparators(String raw) {
        String replaced = raw.replace('đ', 'd').replace('Đ', 'D');
        return Normalizer.normalize(replaced, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9/:\\-\\s]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private static String formatVnInstant(Instant instant) {
        if (instant == null) return null;
        return instant.atZone(AiTextUtils.VN_ZONE).format(VN_DATETIME_DISPLAY);
    }

    // =========================================================================
    // BỘ DỰNG BÀI VIẾT OFFLINE CHUẨN TIẾNG VIỆT (KHÔNG PHỤ THUỘC MẠNG)
    // =========================================================================

    private static String inferCategory(String norm, List<ContentCategory> activeCategories) {
        String explicit = matchCategoryInText(norm, activeCategories);
        if (explicit != null) return explicit;
        if (AiTextUtils.containsAny(norm, "thong bao", "lich hop", "hop phu huynh", "nghi le")) {
            return findCategoryId(activeCategories, "THONG_BAO").orElse(activeCategories.getFirst().getId());
        }
        if (AiTextUtils.containsAny(norm, "tuyen sinh", "lop 10", "nhap hoc")) {
            return findCategoryId(activeCategories, "TUYEN_SINH").orElse(activeCategories.getFirst().getId());
        }
        if (AiTextUtils.containsAny(norm, "doan truong", "doan thanh nien", "doan the", "hoi trai")) {
            return findCategoryId(activeCategories, "DOAN_THE").orElse(activeCategories.getFirst().getId());
        }
        if (AiTextUtils.containsAny(norm, "hoat dong", "ngay hoi", "stem", "van nghe", "hoi thi", "ngoai khoa")) {
            return findCategoryId(activeCategories, "HOAT_DONG").orElse(activeCategories.getFirst().getId());
        }
        if (AiTextUtils.containsAny(norm, "khong gian van hoa", "ho chi minh")) {
            return findCategoryId(activeCategories, "KHONG_GIAN_VAN_HOA").orElse(activeCategories.getFirst().getId());
        }
        return findCategoryId(activeCategories, "TIN_TUC").orElse(activeCategories.getFirst().getId());
    }

    private static String matchCategoryInText(String norm, List<ContentCategory> activeCategories) {
        for (ContentCategory c : activeCategories) {
            String idNorm = AiTextUtils.normalizeAscii(c.getId().replace('_', ' '));
            String nameNorm = AiTextUtils.normalizeAscii(c.getName());
            if ((!idNorm.isBlank() && AiTextUtils.containsAny(norm, idNorm))
                    || (!nameNorm.isBlank() && AiTextUtils.containsAny(norm, nameNorm))) {
                return c.getId();
            }
        }
        return null;
    }

    private static Optional<String> findCategoryId(List<ContentCategory> list, String id) {
        return list.stream().map(ContentCategory::getId).filter(id::equals).findFirst();
    }

    private static String inferChannel(String norm, String categoryId) {
        if (AiTextUtils.containsAny(norm, "khong gian van hoa") || "KHONG_GIAN_VAN_HOA".equals(categoryId)) {
            return "CULTURE";
        }
        if (AiTextUtils.containsAny(norm, "tin tu so", "cong van so")) {
            return "DEPARTMENT_FEED";
        }
        if ("THONG_BAO".equals(categoryId) || AiTextUtils.containsAny(norm, "thong bao", "kenh thong bao")) {
            return "ANNOUNCEMENT";
        }
        return "ARTICLE";
    }

    private static String inferUrgency(String norm) {
        if (AiTextUtils.containsAny(norm, "quan trong", "rat quan trong", "critical")) return "CRITICAL";
        if (AiTextUtils.containsAny(norm, "khan", "gap", "urgent")) return "URGENT";
        return "NORMAL";
    }

    private static boolean inferFeatured(String norm) {
        if (AiTextUtils.containsAny(norm, "khong noi bat", "bo noi bat")) return false;
        return AiTextUtils.containsAny(norm, "noi bat", "tieu diem", "ghim trang chu", "len dau trang chu");
    }

    private static String deriveOfflineTitle(String rawQuestion) {
        if (rawQuestion == null || rawQuestion.isBlank()) {
            return "Thông báo hoạt động Trường THPT Phan Văn Hớn";
        }
        String nfc = Normalizer.normalize(rawQuestion.trim(), Normalizer.Form.NFC);
        String folded = foldSameLength(nfc);

        // Lược bỏ các động từ mệnh lệnh mở đầu (khớp cả tiếng Việt có dấu & không dấu, giữ nguyên dấu gốc)
        Matcher lead = Pattern.compile(
                "^(?:hay\\s+|vui\\s+long\\s+|giup\\s+(?:toi|minh|em)\\s+)?(?:soan\\s+va\\s+dang\\s+ngay|soan\\s+va\\s+dang|soan\\s+giup(?:\\s+toi|\\s+minh)?|soan\\s+bai\\s+moi|soan\\s+bai|soan|viet\\s+bai\\s+moi|viet\\s+bai\\s+dang|viet\\s+bai|dang\\s+bai\\s+moi|dang\\s+bai|dang\\s+ngay|dang\\s+tin|tao\\s+bai\\s+moi|tao\\s+bai\\s+viet|tu\\s+dong\\s+dang)\\s*(?:khong\\s+can\\s+hoi\\s+lai|khong\\s+can\\s+xac\\s+nhan)?\\s*(?:ve\\s+viec|ve|bai|tin)?\\s*:?\\s*")
                .matcher(folded);
        int startIdx = lead.find() ? lead.end() : 0;
        String restNfc = nfc.substring(startIdx);
        String restFolded = folded.substring(startIdx);

        // Cắt phần metadata / điểm đến ở cuối câu (mục, mức độ, nổi bật, hẹn đăng, lên trang chủ, gửi BGH duyệt, không cần hỏi lại...)
        Matcher tail = Pattern.compile(
                "[,;.]?\\s*(?:khong\\s+can\\s+hoi\\s+lai|khong\\s+can\\s+xac\\s+nhan|len\\s+trang\\s+chu|gui\\s+(?:ban\\s+giam\\s+hieu|bgh)\\s+duyet|danh\\s+dau\\s+noi\\s+bat|noi\\s+bat|muc\\s+do\\s+[^,;\\n]+|muc\\s+[^,;\\n]+|danh\\s+muc\\s+[^,;\\n]+|kenh\\s+[^,;\\n]+|hen\\s+(?:gio\\s+)?dang\\s+[^,;\\n]+).*$")
                .matcher(restFolded);
        int endIdx = tail.find() ? tail.start() : restNfc.length();
        String s = restNfc.substring(0, endIdx)
                .replaceAll("[\\r\\n]+", " ")
                .replaceAll("\\s{2,}", " ")
                .replaceAll("^[\\s:,-]+|[\\s:,-]+$", "");
        String sFolded = foldSameLength(s).trim();
        if (s.length() < 6 || Set.of("thong bao", "thong bao moi", "bai viet", "bai moi").contains(sFolded)) {
            s = "Thông báo hoạt động Trường THPT Phan Văn Hớn";
        }
        return clipText(capitalizeFirst(s), 160);
    }

    private static String shortenTitle(String title) {
        if (title == null || title.length() <= 75) {
            return title == null ? "Thông báo nhà trường" : title;
        }
        int cut = title.lastIndexOf(' ', 70);
        if (cut < 25) cut = 70;
        return title.substring(0, cut).replaceAll("[,;:\\-–]+$", "").trim();
    }

    private static String deriveOfflineSummary(String title, String rawQuestion) {
        String cleaned = stripTrailingExecutionPhrase(rawQuestion == null ? "" : rawQuestion).trim();
        if (cleaned.length() >= 20 && cleaned.length() <= 300) {
            return clipText("Trường THPT Phan Văn Hớn thông tin chi tiết: " + cleaned, 2000);
        }
        return clipText("Thông tin chính thức từ Trường THPT Phan Văn Hớn về nội dung: " + title + ".", 2000);
    }

    private static String buildOfflineMarkdown(String title, String rawQuestion) {
        String todayStr = LocalDate.now(AiTextUtils.VN_ZONE).format(AiTextUtils.VN_DATE_FMT);
        String body = rawQuestion == null ? title : stripTrailingExecutionPhrase(rawQuestion).trim();
        return "## Thông tin chung\n"
                + "**Trường THPT Phan Văn Hớn** trân trọng thông báo đến Quý Phụ huynh, Cán bộ – Giáo viên – Nhân viên và toàn thể Học sinh nội dung: **" + title + "**.\n\n"
                + "## Nội dung chi tiết\n"
                + "- " + capitalizeFirst(body) + "\n"
                + "- Ngày cập nhật bản tin: **" + todayStr + "**.\n\n"
                + "## Phối hợp thực hiện\n"
                + "- Đề nghị Giáo viên chủ nhiệm các lớp, các Tổ chuyên môn và bộ phận liên quan phổ biến đầy đủ, kịp thời.\n"
                + "> Mọi thắc mắc vui lòng liên hệ Văn phòng Trường THPT Phan Văn Hớn trong giờ hành chính để được hỗ trợ.";
    }

    private static String extractExplicitFieldEdit(String raw, String... regexes) {
        if (raw == null || raw.isBlank()) return null;
        String nfc = Normalizer.normalize(raw, Normalizer.Form.NFC);
        String folded = foldSameLength(nfc);
        for (String rx : regexes) {
            Matcher m = Pattern.compile(rx, Pattern.DOTALL).matcher(folded);
            if (m.find() && m.groupCount() >= 1 && m.start(1) >= 0 && m.end(1) >= m.start(1)) {
                String g = nfc.substring(m.start(1), m.end(1)).trim();
                if (!g.isEmpty()) return g;
            }
        }
        return null;
    }

    private static String stripTrailingExecutionPhrase(String text) {
        if (text == null || text.isBlank()) return "";
        String nfc = Normalizer.normalize(text.trim(), Normalizer.Form.NFC);
        String folded = foldSameLength(nfc);
        Matcher m = Pattern.compile(
                "\\s*(?:[,.;]\\s*)?(?:\\b(?:va|roi)\\s+)?(?:"
                        + "khong\\s+can\\s+hoi\\s+lai|khong\\s+can\\s+xac\\s+nhan|"
                        + "hen\\s+(?:gio\\s+)?(?:dang|xuat\\s+ban).*|"
                        + "len\\s+lich\\s+(?:dang|xuat\\s+ban).*|"
                        + "dang\\s+(?:lai\\s+)?(?:luon|ngay)|"
                        + "gui\\s+(?:bgh|ban\\s+giam\\s+hieu)?\\s*duyet|"
                        + "luu\\s+nhap"
                        + ")\\s*$")
                .matcher(folded);
        if (m.find() && m.start() > 0) {
            return nfc.substring(0, m.start()).replaceAll("[,.;\\s]+$", "").trim();
        }
        return nfc;
    }

    /**
     * Tạo chuỗi không dấu chữ thường có ĐÚNG ĐỘ DÀI 1-1 với chuỗi NFC gốc để khớp regex tiếng Việt
     * không phụ thuộc dấu mà vẫn cắt được nguyên văn có dấu từ chuỗi gốc.
     */
    private static String foldSameLength(String nfc) {
        StringBuilder sb = new StringBuilder(nfc.length());
        for (int i = 0; i < nfc.length(); i++) {
            char ch = nfc.charAt(i);
            if (ch == 'đ' || ch == 'Đ') {
                sb.append('d');
            } else if (ch < 128) {
                sb.append(Character.toLowerCase(ch));
            } else {
                String decomposed = Normalizer.normalize(String.valueOf(ch), Normalizer.Form.NFD);
                char base = ' ';
                for (int j = 0; j < decomposed.length(); j++) {
                    char c = decomposed.charAt(j);
                    if (Character.getType(c) != Character.NON_SPACING_MARK) {
                        base = Character.toLowerCase(c);
                        break;
                    }
                }
                sb.append(base);
            }
        }
        return sb.toString();
    }

    private static String cleanFilenameCaption(String fileName) {
        if (fileName == null || fileName.isBlank()) return null;
        String base = fileName.replaceFirst("\\.[^.]+$", "").replaceAll("[_\\-]+", " ").trim();
        if (base.length() < 3 || base.matches("(?i)(image|img|photo|screenshot|clipboard|pasted|capture|attachment)\\s*\\d*")) {
            return null;
        }
        return capitalizeFirst(base);
    }

    public static String toSlug(String raw) {
        String replaced = (raw == null ? "" : raw).replace('đ', 'd').replace('Đ', 'D');
        String slug = Normalizer.normalize(replaced, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("-{2,}", "-")
                .replaceAll("^-|-$", "");
        if (slug.isEmpty()) {
            slug = "bai-viet";
        }
        return slug.length() <= 200 ? slug : slug.substring(0, 200).replaceAll("-+$", "");
    }

    private static String normalizeChannel(String channel) {
        if (channel == null) return "ARTICLE";
        String up = channel.trim().toUpperCase(Locale.ROOT);
        return VALID_CHANNELS.contains(up) ? up : "ARTICLE";
    }

    private static String normalizeUrgency(String urgency) {
        if (urgency == null) return "NORMAL";
        String up = urgency.trim().toUpperCase(Locale.ROOT);
        return VALID_URGENCIES.contains(up) ? up : "NORMAL";
    }

    private static String nonBlankOr(String value, String fallback) {
        return value != null && !value.isBlank() ? value.trim() : fallback;
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return "";
    }

    private static String clipText(String value, int maxLen) {
        if (value == null) return "";
        String t = value.trim();
        return t.length() <= maxLen ? t : t.substring(0, maxLen);
    }

    private static String capitalizeFirst(String s) {
        if (s == null || s.isEmpty()) return "";
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static UUID parseUuidOrNull(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return UUID.fromString(raw.trim());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
