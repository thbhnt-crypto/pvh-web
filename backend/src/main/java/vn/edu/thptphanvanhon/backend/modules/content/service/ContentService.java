package vn.edu.thptphanvanhon.backend.modules.content.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.content.entity.*;
import vn.edu.thptphanvanhon.backend.modules.content.repository.*;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.*;
import java.net.URI;
import java.time.Instant;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class ContentService {
    private final ContentPostRepository posts;
    private final ContentCategoryRepository categories;
    private final ContentRevisionRepository revisions;
    private final ContentApprovalRepository approvals;
    private final GalleryRepository gallery;
    private final UserRepository users;
    private final StoredFileRepository files;
    private final AcademicAccess access;
    private final AuditService audit;
    private final OutboxService outbox;
    public boolean canAuthor(UserPrincipal p) {
        return p != null && access.global(p,"admin","principal","giao_vu","doan_truong","van_phong");
    }
    public boolean canReview(UserPrincipal p) {
        return p != null && reviewer(p);
    }
    private boolean reviewer(UserPrincipal p) { return access.global(p,"principal"); }
    private void author(UserPrincipal p) {
        if(!access.global(p,"admin","principal","giao_vu","doan_truong","van_phong")) throw new AppException(HttpStatus.FORBIDDEN,"CMS_FORBIDDEN","Tài khoản không có quyền biên tập nội dung");
    }
    private void owner(ContentPost post,UserPrincipal p) {
        author(p); if(!reviewer(p) && !Objects.equals(post.getAuthorId(),p.getId())) throw new AppException(HttpStatus.FORBIDDEN,"CMS_FORBIDDEN","Chỉ tác giả hoặc BGH được thao tác bài viết này");
    }
    public static boolean visible(ContentPost p,Instant now) {
        return "PUBLISHED".equals(p.getStatus()) && Objects.equals(p.getApprovedRevision(),p.getRevision()) && p.getPublishedAt()!=null && !p.getPublishedAt().isAfter(now) && p.getCategory().isActive();
    }
    private static Specification<ContentPost> publicScope() {
        Instant now=Instant.now();
        return (root,q,cb) -> cb.and(cb.equal(root.get("status"),"PUBLISHED"),cb.equal(root.get("approvedRevision"),root.get("revision")),cb.lessThanOrEqualTo(root.get("publishedAt"),now),cb.isTrue(root.get("category").get("active")));
    }
    private static Pageable page(int page,int size) { if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ"); return PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id")); }
    private void event(String actor,String action,ContentPost p) {
        audit.record(actor,"CMS",action,"CONTENT_POST",p.getId().toString(),null,null,"{\"revision\":"+p.getRevision()+"}","SUCCESS");
        outbox.publishEvent(action,"CONTENT_POST",p.getId().toString(),"{\"revision\":"+p.getRevision()+"}");
        if("CONTENT_PUBLISHED".equals(action) && "ANNOUNCEMENT".equals(p.getChannel())) outbox.publishEvent("ANNOUNCEMENT_PUBLISHED","CONTENT_POST",p.getId().toString(),"{\"revision\":"+p.getRevision()+"}");
    }
    private PostDto dto(ContentPost p,boolean full,boolean publicView) {
        String image=p.getImageFileId()==null?null:(publicView?"/api/v1/public/assets/":"/api/v1/files/")+p.getImageFileId();
        return new PostDto(p.getId(),p.getTitle(),p.getSlug(),p.getSummary(),full?p.getContent():null,p.getCategory().getId(),p.getCategory().getName(),p.getChannel(),required(users.findById(p.getAuthorId())).getFullName(),image,p.getImageFileId(),p.isFeatured(),p.getUrgency(),p.getSourceUrl(),p.getStatus(),p.getRevision(),p.getApprovedRevision(),p.getScheduledAt(),p.getPublishedAt(),p.getVersion());
    }
    public List<CategoryDto> categories(boolean publicView) { return categories.findAll(Sort.by("name")).stream().filter(c -> !publicView||c.isActive()).map(c -> new CategoryDto(c.getId(),c.getName(),c.isActive())).toList(); }
    @Transactional public CategoryDto saveCategory(CategoryInput r,UserPrincipal p) {
        if(!access.global(p,"admin","principal","giao_vu")) authorDenied();
        var c=categories.findById(r.id()).orElseGet(() -> ContentCategory.builder().id(r.id()).build()); c.setName(r.name().trim()); c.setActive(r.active()); categories.save(c);
        audit.record(p.getId().toString(),"CMS","CATEGORY_UPDATED","CONTENT_CATEGORY",c.getId(),null,null,null,"SUCCESS"); outbox.publishEvent("CATEGORY_UPDATED","CONTENT_CATEGORY",c.getId(),"{}");
        return new CategoryDto(c.getId(),c.getName(),c.isActive());
    }
    private static void authorDenied() { throw new AppException(HttpStatus.FORBIDDEN,"CMS_FORBIDDEN","Không có quyền quản lý nội dung"); }
    public Page<PostDto> publicPosts(String category,String channel,String query,int page,int size) {
        Specification<ContentPost> spec=publicScope().and((root,q,cb) -> cb.and(category==null?cb.conjunction():cb.equal(root.get("category").get("id"),category),channel==null?cb.conjunction():cb.equal(root.get("channel"),channel),
            query==null||query.isBlank()?cb.conjunction():cb.or(cb.like(cb.lower(root.get("title")),"%"+query.toLowerCase(Locale.ROOT)+"%"),cb.like(cb.lower(root.get("summary")),"%"+query.toLowerCase(Locale.ROOT)+"%"))));
        return posts.findAll(spec,page(page,size)).map(p -> dto(p,false,true));
    }
    public PostDto publicPost(Long id) {
        var post=posts.findOne(publicScope().and((root,q,cb) -> cb.equal(root.get("id"),id))).orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND,"ARTICLE_NOT_FOUND","Không tìm thấy bài viết"));
        return dto(post,true,true);
    }
    public Page<PostDto> adminPosts(String status,int page,int size,UserPrincipal p) {
        author(p); boolean all=reviewer(p);
        return posts.findAll((Specification<ContentPost>)(root,q,cb) -> cb.and(all?cb.conjunction():cb.equal(root.get("authorId"),p.getId()),status==null?cb.conjunction():cb.equal(root.get("status"),status)),page(page,size)).map(post -> dto(post,true,false));
    }
    public PostDto adminPost(Long id,UserPrincipal p) { var post=required(posts.findById(id)); owner(post,p); return dto(post,true,false); }
    private void snapshot(ContentPost post,UserPrincipal p) {
        revisions.save(ContentRevision.builder().postId(post.getId()).revision(post.getRevision()).actorId(p.getId()).title(post.getTitle()).summary(post.getSummary()).content(post.getContent()).build());
    }
    private static void editable(ContentPost p) { if(!Set.of("DRAFT","CHANGES_REQUESTED","REJECTED","WITHDRAWN").contains(p.getStatus())) throw new AppException(HttpStatus.CONFLICT,"CONTENT_NOT_EDITABLE","Bài đang duyệt/đã lên lịch/xuất bản. Cần thu hồi trước khi sửa."); }
    private void image(UUID id,UUID previous,UserPrincipal p) {
        if(id==null) return; var file=required(files.findById(id));
        if(!Set.of("image/png","image/jpeg").contains(file.getContentType())) throw invalid("Ảnh đại diện phải là PNG hoặc JPEG");
        if(!p.getId().toString().equals(file.getUploadedBy()) && !id.equals(previous)) authorDenied();
    }
    public static void sourceUrl(String value) {
        if(value==null||value.isBlank()) return;
        try { var uri=URI.create(value); if(!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost()==null || uri.getUserInfo()!=null) throw invalid("Liên kết nguồn phải là HTTPS hợp lệ"); }
        catch(IllegalArgumentException e) { throw invalid("Liên kết nguồn không hợp lệ"); }
    }
    @Transactional public PostDto save(Long id,PostInput r,UserPrincipal p) {
        author(p); sourceUrl(r.sourceUrl()); var post=id==null?ContentPost.builder().authorId(p.getId()).build():required(posts.findForUpdate(id));
        if(id!=null) { owner(post,p); editable(post); version(r.version(),post.getVersion()); post.setRevision(post.getRevision()+1); }
        var c=required(categories.findById(r.category())); if(!c.isActive()) throw invalid("Danh mục đã ngừng sử dụng"); image(r.imageFileId(),post.getImageFileId(),p);
        post.setTitle(r.title().trim()); post.setSlug(r.slug()); post.setSummary(r.summary().trim()); post.setContent(r.content()); post.setCategory(c); post.setChannel(r.channel());
        post.setSourceUrl(r.sourceUrl()==null||r.sourceUrl().isBlank()?null:r.sourceUrl()); post.setImageFileId(r.imageFileId()); post.setFeatured(r.isFeatured()); post.setUrgency(r.urgency());
        post.setStatus("DRAFT"); post.setApprovedRevision(null); post.setScheduledAt(null); post.setPublishedAt(null); post.setUpdatedAt(Instant.now()); posts.saveAndFlush(post); snapshot(post,p); event(p.getId().toString(),"CONTENT_DRAFT_SAVED",post); return dto(post,true,false);
    }
    @Transactional public PostDto submit(Long id,TransitionInput r,UserPrincipal p) {
        var post=required(posts.findForUpdate(id)); owner(post,p); version(r.version(),post.getVersion()); editable(post);
        if(!post.getCategory().isActive()) throw invalid("Danh mục không hoạt động");
        post.setStatus("IN_REVIEW"); post.setUpdatedAt(Instant.now());
        approvals.save(ContentApprovalAction.builder().postId(id).revision(post.getRevision()).actorId(p.getId()).action("SUBMIT").notes(r.notes().trim()).build());
        posts.saveAndFlush(post); event(p.getId().toString(),"CONTENT_SUBMITTED",post); return dto(post,true,false);
    }
    @Transactional public PostDto review(Long id,ReviewInput r,UserPrincipal p) {
        if(!reviewer(p)) authorDenied(); var post=required(posts.findForUpdate(id)); version(r.version(),post.getVersion());
        if(!"IN_REVIEW".equals(post.getStatus())) throw new AppException(HttpStatus.CONFLICT,"CONTENT_NOT_IN_REVIEW","Bài không còn chờ duyệt");
        if("APPROVE".equals(r.action())) {
            if(!post.getCategory().isActive()) throw invalid("Danh mục không hoạt động");
            if(r.scheduledAt()!=null && !r.scheduledAt().isAfter(Instant.now())) throw invalid("Giờ lên lịch phải ở tương lai");
            post.setApprovedRevision(post.getRevision()); post.setScheduledAt(r.scheduledAt());
            if(r.scheduledAt()==null) { post.setStatus("PUBLISHED"); post.setPublishedAt(Instant.now()); } else post.setStatus("SCHEDULED");
        } else { post.setStatus("REJECT".equals(r.action())?"REJECTED":"CHANGES_REQUESTED"); post.setApprovedRevision(null); }
        post.setUpdatedAt(Instant.now()); approvals.save(ContentApprovalAction.builder().postId(id).revision(post.getRevision()).actorId(p.getId()).action(r.action()).notes(r.notes().trim()).build());
        posts.saveAndFlush(post); event(p.getId().toString(),"PUBLISHED".equals(post.getStatus())?"CONTENT_PUBLISHED":"CONTENT_REVIEWED",post); return dto(post,true,false);
    }
    @Transactional public PostDto withdraw(Long id,TransitionInput r,UserPrincipal p) {
        var post=required(posts.findForUpdate(id)); owner(post,p); version(r.version(),post.getVersion());
        post.setStatus("WITHDRAWN"); post.setApprovedRevision(null); post.setScheduledAt(null); post.setUpdatedAt(Instant.now());
        approvals.save(ContentApprovalAction.builder().postId(id).revision(post.getRevision()).actorId(p.getId()).action("WITHDRAW").notes(r.notes().trim()).build());
        posts.saveAndFlush(post); event(p.getId().toString(),"CONTENT_WITHDRAWN",post); return dto(post,true,false);
    }
    @Transactional public int publishDue() {
        int count=0;
        for(var post:posts.lockDuePosts()) {
            if(!"SCHEDULED".equals(post.getStatus()) || post.getScheduledAt()==null || post.getScheduledAt().isAfter(Instant.now())) continue;
            if(!Objects.equals(post.getApprovedRevision(),post.getRevision()) || !post.getCategory().isActive()) { post.setStatus("WITHDRAWN"); post.setApprovedRevision(null); event("SYSTEM","CONTENT_PUBLICATION_CANCELLED",post); continue; }
            post.setStatus("PUBLISHED"); post.setPublishedAt(Instant.now()); post.setUpdatedAt(Instant.now()); event("SYSTEM","CONTENT_PUBLISHED",post); count++;
        }
        posts.flush(); return count;
    }
    public List<RevisionDto> revisions(Long id,UserPrincipal p) { owner(required(posts.findById(id)),p); return revisions.findByPostIdOrderByRevisionDesc(id).stream().map(r -> new RevisionDto(r.getRevision(),r.getActorId(),r.getTitle(),r.getSummary(),r.getContent(),r.getCreatedAt())).toList(); }
    public List<ApprovalDto> approvals(Long id,UserPrincipal p) { owner(required(posts.findById(id)),p); return approvals.findByPostIdOrderByCreatedAtDesc(id).stream().map(a -> new ApprovalDto(a.getRevision(),a.getActorId(),a.getAction(),a.getNotes(),a.getCreatedAt())).toList(); }
    @Transactional public GalleryDto addGallery(GalleryInput r,UserPrincipal p) {
        var post=required(posts.findForUpdate(r.postId())); owner(post,p); editable(post); version(r.version(),post.getVersion());
        if((r.fileId()==null)==(r.videoUrl()==null||r.videoUrl().isBlank())) throw invalid("Chọn ảnh hoặc video, không chọn đồng thời cả hai");
        if(r.fileId()!=null) image(r.fileId(),null,p);
        if(r.videoUrl()!=null && !r.videoUrl().isBlank()) {
            sourceUrl(r.videoUrl()); var host=URI.create(r.videoUrl()).getHost(); if(!Set.of("youtube.com","www.youtube.com","youtu.be").contains(host.toLowerCase(Locale.ROOT))) throw invalid("Video dùng liên kết HTTPS YouTube");
        }
        var g=gallery.save(GalleryItem.builder().postId(post.getId()).fileId(r.fileId()).videoUrl(r.videoUrl()==null||r.videoUrl().isBlank()?null:r.videoUrl()).caption(r.caption().trim()).build());
        post.setRevision(post.getRevision()+1); post.setApprovedRevision(null); post.setUpdatedAt(Instant.now()); snapshot(post,p); posts.saveAndFlush(post); event(p.getId().toString(),"CONTENT_GALLERY_UPDATED",post); return galleryDto(g,false);
    }
    @Transactional public PostDto syncGalleryImages(Long postId,long expectedVersion,List<GalleryImageSyncItem> desired,UserPrincipal p) {
        var post=required(posts.findForUpdate(postId)); owner(post,p); editable(post); version(expectedVersion,post.getVersion());
        List<GalleryItem> existingImages=gallery.findByPostIdOrderByIdAsc(postId).stream().filter(g -> g.getFileId()!=null).toList();
        Set<UUID> existingFileIds=new HashSet<>();
        for(var g:existingImages) existingFileIds.add(g.getFileId());
        List<GalleryImageSyncItem> normalized=new ArrayList<>();
        Set<UUID> seen=new HashSet<>();
        if(desired!=null) {
            for(var item:desired) {
                if(item==null || item.fileId()==null || !seen.add(item.fileId())) continue;
                if(normalized.size()>=20) throw invalid("Tối đa 20 ảnh minh họa cho mỗi bài viết");
                image(item.fileId(),existingFileIds.contains(item.fileId())?item.fileId():null,p);
                String cap=item.caption()==null||item.caption().isBlank()?"Hình ảnh minh họa":item.caption().trim();
                if(cap.length()>500) cap=cap.substring(0,500);
                normalized.add(new GalleryImageSyncItem(item.fileId(),cap));
            }
        }
        boolean unchanged=existingImages.size()==normalized.size();
        for(int i=0;unchanged && i<existingImages.size();i++) {
            var oldItem=existingImages.get(i); var newItem=normalized.get(i);
            if(!Objects.equals(oldItem.getFileId(),newItem.fileId()) || !Objects.equals(oldItem.getCaption(),newItem.caption())) unchanged=false;
        }
        if(unchanged) return dto(post,true,false);
        if(!existingImages.isEmpty()) { gallery.deleteAll(existingImages); gallery.flush(); }
        for(var item:normalized) {
            gallery.save(GalleryItem.builder().postId(post.getId()).fileId(item.fileId()).caption(item.caption()).build());
        }
        post.setRevision(post.getRevision()+1); post.setApprovedRevision(null); post.setUpdatedAt(Instant.now());
        snapshot(post,p); posts.saveAndFlush(post); event(p.getId().toString(),"CONTENT_GALLERY_UPDATED",post);
        return dto(post,true,false);
    }
    private GalleryDto galleryDto(GalleryItem g,boolean publicView) { return new GalleryDto(g.getId(),g.getPostId(),g.getFileId()==null?null:(publicView?"/api/v1/public/assets/":"/api/v1/files/")+g.getFileId(),g.getVideoUrl(),g.getCaption()); }
    public List<GalleryDto> publicGallery(Long postId) {
        return (postId==null?gallery.findAll():gallery.findByPostId(postId)).stream().filter(g -> posts.findById(g.getPostId()).filter(p -> visible(p,Instant.now())).isPresent()).limit(100).map(g -> galleryDto(g,true)).toList();
    }
    public boolean publicAsset(UUID id) { return posts.findByImageFileId(id).stream().anyMatch(p -> visible(p,Instant.now())) || gallery.findByFileId(id).stream().anyMatch(g -> posts.findById(g.getPostId()).filter(p -> visible(p,Instant.now())).isPresent()); }
    public boolean privateAsset(UUID id,UserPrincipal p) {
        if(!access.global(p,"admin","principal","giao_vu","doan_truong","van_phong")) return false;
        return posts.findByImageFileId(id).stream().anyMatch(post -> reviewer(p)||post.getAuthorId().equals(p.getId())) || gallery.findByFileId(id).stream().anyMatch(g -> posts.findById(g.getPostId()).filter(post -> reviewer(p)||post.getAuthorId().equals(p.getId())).isPresent());
    }
    public List<AnnouncementDto> announcements() { return publicPosts(null,"ANNOUNCEMENT",null,1,20).getContent().stream().map(p -> new AnnouncementDto(p.id(),p.title(),p.summary(),p.urgency(),p.publishedAt(),p.isFeatured())).toList(); }
}
