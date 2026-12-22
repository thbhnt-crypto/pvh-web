package vn.edu.thptphanvanhon.backend.modules.content.dto;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;
public final class ContentDtos {
    private ContentDtos() {}
    public record CategoryDto(String id,String name,boolean active) {}
    public record CategoryInput(@NotBlank @Pattern(regexp="[A-Z0-9_]{1,32}") String id,@NotBlank @Size(max=128) String name,boolean active) {}
    public record PostInput(@NotBlank @Size(max=200) String title,@NotBlank @Pattern(regexp="[a-z0-9]+(?:-[a-z0-9]+)*") @Size(max=240) String slug,
        @NotBlank @Size(max=2000) String summary,@NotBlank @Size(max=100000) String content,@NotBlank String category,
        @NotBlank @Pattern(regexp="ARTICLE|ANNOUNCEMENT|DEPARTMENT_FEED|CULTURE") String channel,@Size(max=512) String sourceUrl,
        UUID imageFileId,boolean isFeatured,@NotBlank @Pattern(regexp="NORMAL|URGENT|CRITICAL") String urgency,@Min(0) long version) {}
    public record PostDto(Long id,String title,String slug,String summary,String content,String category,String categoryLabel,String channel,String author,
        String imageUrl,UUID imageFileId,boolean isFeatured,String urgency,String sourceUrl,String status,int revision,Integer approvedRevision,Instant scheduledAt,Instant publishedAt,long version) {}
    public record ReviewInput(@Min(0) long version,@NotBlank @Pattern(regexp="APPROVE|REJECT|REQUEST_CHANGES") String action,@NotBlank @Size(max=2000) String notes,Instant scheduledAt) {}
    public record TransitionInput(@Min(0) long version,@NotBlank @Size(max=2000) String notes) {}
    public record RevisionDto(int revision,Long actorId,String title,String summary,String content,Instant createdAt) {}
    public record ApprovalDto(int revision,Long actorId,String action,String notes,Instant createdAt) {}
    public record GalleryInput(@NotNull Long postId,UUID fileId,@Size(max=512) String videoUrl,@NotBlank @Size(max=500) String caption,@Min(0) long version) {}
    public record GalleryImageSyncItem(@NotNull UUID fileId,@Size(max=500) String caption) {}
    public record GalleryDto(Long id,Long postId,String imageUrl,String videoUrl,String caption) {}
    public record AnnouncementDto(Long id,String title,String content,String urgency,Instant publishedAt,boolean isPinned) {}
}
