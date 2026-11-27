package vn.edu.thptphanvanhon.backend.modules.library.controller;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.http.*;
import org.springframework.core.io.InputStreamResource;
import org.springframework.data.domain.Page;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.storage.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService;
import vn.edu.thptphanvanhon.backend.modules.library.dto.LibraryDtos.*;
import vn.edu.thptphanvanhon.backend.modules.library.entity.DocumentRevision;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.TransitionInput;
import java.nio.charset.StandardCharsets;
import java.util.List;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class LibraryController {
    private final LibraryService service;
    private final AcademicAccess access;
    private final StoredFileRepository files;
    private final FileStorageService storage;
    private UserPrincipal optional(Authentication a) { return a!=null&&a.getPrincipal() instanceof UserPrincipal p?p:null; }
    private <T> ApiResponse<List<T>> page(Page<T> result) { return ApiResponse.ok(result.getContent(),new PageMeta(result.getNumber()+1,result.getSize(),result.getTotalElements(),result.getTotalPages())); }
    @GetMapping({"/public/documents","/documents"}) public ApiResponse<List<DocumentDto>> list(@RequestParam(required=false) String q,@RequestParam(required=false) String category,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.list(q,category,page,size,optional(a),false)); }
    @GetMapping({"/public/documents/{id}","/documents/{id}"}) public ApiResponse<DocumentDto> read(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.read(id,optional(a))); }
    @GetMapping("/admin/documents") public ApiResponse<List<DocumentDto>> admin(@RequestParam(required=false) String q,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.list(q,null,page,size,access.principal(a),true)); }
    @PostMapping("/documents") @ResponseStatus(HttpStatus.CREATED) public ApiResponse<DocumentDto> create(@Valid @RequestBody DocumentInput r,Authentication a) { return ApiResponse.created(service.save(null,r,access.principal(a))); }
    @PutMapping("/documents/{id}") public ApiResponse<DocumentDto> update(@PathVariable Long id,@Valid @RequestBody DocumentInput r,Authentication a) { return ApiResponse.ok(service.save(id,r,access.principal(a))); }
    @PutMapping("/documents/{id}/submit") public ApiResponse<DocumentDto> submit(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(service.transition(id,r,access.principal(a),true)); }
    @PutMapping("/documents/{id}/withdraw") public ApiResponse<DocumentDto> withdraw(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(service.transition(id,r,access.principal(a),false)); }
    @PutMapping("/documents/{id}/review") public ApiResponse<DocumentDto> review(@PathVariable Long id,@Valid @RequestBody DocumentReview r,Authentication a) { return ApiResponse.ok(service.review(id,r,access.principal(a))); }
    @GetMapping("/documents/{id}/revisions") public ApiResponse<List<DocumentRevision>> history(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.history(id,access.principal(a))); }
    @GetMapping({"/public/documents/{id}/download","/documents/{id}/download"}) public ResponseEntity<InputStreamResource> download(@PathVariable Long id,Authentication a) {
        var d=service.read(id,optional(a)); if(d.fileId()==null) throw invalid("Đây là sách giấy, chưa có bản điện tử"); var f=required(files.findById(d.fileId()));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("X-Content-Type-Options","nosniff").header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(f.getOriginalName(),StandardCharsets.UTF_8).build().toString()).contentType(MediaType.parseMediaType(f.getContentType())).contentLength(f.getFileSize()).body(new InputStreamResource(storage.getFileContent(f.getId())));
    }
    @PostMapping("/borrowing-requests") @ResponseStatus(HttpStatus.CREATED) public ApiResponse<BorrowDto> borrow(@Valid @RequestBody BorrowInput r,Authentication a) { return ApiResponse.created(service.borrow(r,access.principal(a))); }
    @GetMapping("/borrowing-requests") public ApiResponse<List<BorrowDto>> borrowings(@RequestParam(required=false) String status,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.borrowings(status,page,size,access.principal(a))); }
    @PutMapping("/borrowing-requests/{id}") public ApiResponse<BorrowDto> reviewBorrow(@PathVariable Long id,@Valid @RequestBody BorrowReview r,Authentication a) { return ApiResponse.ok(service.reviewBorrow(id,r,access.principal(a))); }
}
