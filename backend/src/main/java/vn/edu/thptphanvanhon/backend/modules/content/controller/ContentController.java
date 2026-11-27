package vn.edu.thptphanvanhon.backend.modules.content.controller;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.data.domain.Page;
import org.springframework.security.core.Authentication;
import org.springframework.core.io.InputStreamResource;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.storage.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.content.service.ContentService;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.*;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;

@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class ContentController {
    private final ContentService service;
    private final AcademicAccess access;
    private final StoredFileRepository files;
    private final FileStorageService storage;
    private UserPrincipal p(Authentication a) { return access.principal(a); }
    private <T> ApiResponse<List<T>> page(Page<T> data) { return ApiResponse.ok(data.getContent(),new PageMeta(data.getNumber()+1,data.getSize(),data.getTotalElements(),data.getTotalPages())); }
    @GetMapping("/public/articles") public ResponseEntity<ApiResponse<List<PostDto>>> articles(@RequestParam(required=false) String category,@RequestParam(required=false) String channel,
        @RequestParam(required=false) String q,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(page(service.publicPosts(category,channel,q,page,size)));
    }
    @GetMapping("/public/articles/{id}") public ResponseEntity<ApiResponse<PostDto>> article(@PathVariable Long id) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(service.publicPost(id))); }
    @GetMapping("/public/categories") public ApiResponse<List<CategoryDto>> categories() { return ApiResponse.ok(service.categories(true)); }
    @GetMapping("/public/announcements") public ApiResponse<List<AnnouncementDto>> announcements() { return ApiResponse.ok(service.announcements()); }
    @GetMapping("/public/department-feed") public ApiResponse<List<PostDto>> feed(@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size) { return page(service.publicPosts(null,"DEPARTMENT_FEED",null,page,size)); }
    @GetMapping("/public/gallery") public ApiResponse<List<GalleryDto>> gallery(@RequestParam(required=false) Long postId) { return ApiResponse.ok(service.publicGallery(postId)); }
    @GetMapping("/public/assets/{id}") public ResponseEntity<InputStreamResource> asset(@PathVariable UUID id) {
        if(!service.publicAsset(id)) throw new vn.edu.thptphanvanhon.backend.core.error.AppException(HttpStatus.NOT_FOUND,"ASSET_NOT_FOUND","Không tìm thấy ảnh công khai");
        var file=required(files.findById(id));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("X-Content-Type-Options","nosniff").contentType(MediaType.parseMediaType(file.getContentType())).contentLength(file.getFileSize()).body(new InputStreamResource(storage.getFileContent(id)));
    }
    @GetMapping("/admin/articles") public ApiResponse<List<PostDto>> admin(@RequestParam(required=false) String status,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.adminPosts(status,page,size,p(a))); }
    @GetMapping("/admin/articles/{id}") public ApiResponse<PostDto> adminPost(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.adminPost(id,p(a))); }
    @PostMapping("/admin/articles") @ResponseStatus(HttpStatus.CREATED) public ApiResponse<PostDto> create(@Valid @RequestBody PostInput r,Authentication a) { return ApiResponse.created(service.save(null,r,p(a))); }
    @PutMapping("/admin/articles/{id}") public ApiResponse<PostDto> update(@PathVariable Long id,@Valid @RequestBody PostInput r,Authentication a) { return ApiResponse.ok(service.save(id,r,p(a))); }
    @PutMapping("/admin/articles/{id}/submit") public ApiResponse<PostDto> submit(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(service.submit(id,r,p(a))); }
    @PutMapping("/admin/articles/{id}/withdraw") public ApiResponse<PostDto> withdraw(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(service.withdraw(id,r,p(a))); }
    @DeleteMapping("/admin/articles/{id}") public ApiResponse<PostDto> remove(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(service.withdraw(id,r,p(a))); }
    @PutMapping("/principal/articles/{id}/review") public ApiResponse<PostDto> review(@PathVariable Long id,@Valid @RequestBody ReviewInput r,Authentication a) { return ApiResponse.ok(service.review(id,r,p(a))); }
    @GetMapping("/admin/articles/{id}/revisions") public ApiResponse<List<RevisionDto>> revisions(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.revisions(id,p(a))); }
    @GetMapping("/admin/articles/{id}/approvals") public ApiResponse<List<ApprovalDto>> approvals(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.approvals(id,p(a))); }
    @GetMapping("/admin/categories") public ApiResponse<List<CategoryDto>> adminCategories(Authentication a) { access.principal(a); return ApiResponse.ok(service.categories(false)); }
    @PostMapping("/admin/categories") public ApiResponse<CategoryDto> saveCategory(@Valid @RequestBody CategoryInput r,Authentication a) { return ApiResponse.ok(service.saveCategory(r,p(a))); }
    @PostMapping("/admin/gallery") @ResponseStatus(HttpStatus.CREATED) public ApiResponse<GalleryDto> addGallery(@Valid @RequestBody GalleryInput r,Authentication a) { return ApiResponse.created(service.addGallery(r,p(a))); }
}
