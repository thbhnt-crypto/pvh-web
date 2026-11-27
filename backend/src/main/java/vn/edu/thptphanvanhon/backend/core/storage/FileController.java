package vn.edu.thptphanvanhon.backend.core.storage;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.security.core.Authentication;
import org.springframework.http.*;
import org.springframework.core.io.InputStreamResource;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService;
import vn.edu.thptphanvanhon.backend.modules.attendance.dto.AttendanceDtos.FileDto;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;

@RestController @RequestMapping("/api/v1/files") @RequiredArgsConstructor
public class FileController {
    private final FileStorageService storage;
    private final SafeFileUpload safeUpload;
    private final StoredFileRepository files;
    private final AcademicAccess access;
    private final AttendanceService attendance;
    private final vn.edu.thptphanvanhon.backend.modules.grading.service.ScheduleService schedules;
    private final vn.edu.thptphanvanhon.backend.modules.content.service.ContentService content;
    private final vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService library;
    private final vn.edu.thptphanvanhon.backend.modules.administration.service.AdministrativeService administration;
    private final vn.edu.thptphanvanhon.backend.modules.learning.service.LearningService learning;
    private final vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService grades;
    @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE) @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<FileDto> upload(@RequestParam MultipartFile file,Authentication auth) throws IOException {
        var p=access.principal(auth);
        var stored=safeUpload.upload(file,p.getId().toString());
        return ApiResponse.created(new FileDto(stored.getId(),stored.getOriginalName(),stored.getFileSize(),stored.getContentType()));
    }
    @GetMapping("/{id}") public ResponseEntity<InputStreamResource> download(@PathVariable UUID id,Authentication auth) {
        var p=access.principal(auth); var f=required(files.findById(id));
        if(!p.getId().toString().equals(f.getUploadedBy()) && !grades.canDownloadEvidence(id,p) && !schedules.canDownload(id,p) && !content.privateAsset(id,p) && !library.canDownload(id,p) && !administration.canDownload(id,p) && !learning.canDownload(id,p)) attendance.attachmentAccess(id,p);
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(f.getOriginalName(),StandardCharsets.UTF_8).build().toString())
            .header("X-Content-Type-Options","nosniff").cacheControl(CacheControl.noStore()).contentType(MediaType.parseMediaType(f.getContentType())).contentLength(f.getFileSize())
            .body(new InputStreamResource(storage.getFileContent(id)));
    }
    @PostMapping(value="/library",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<FileDto> libraryUpload(@RequestParam MultipartFile file,Authentication auth) throws IOException {
        var p=access.principal(auth); if(!access.global(p,"admin","principal","thu_thu")) throw new vn.edu.thptphanvanhon.backend.core.error.AppException(HttpStatus.FORBIDDEN,"LIBRARY_FORBIDDEN","Không có quyền tải tài liệu thư viện");
        var stored=safeUpload.upload(file,p.getId().toString(),true);
        return ApiResponse.created(new FileDto(stored.getId(),stored.getOriginalName(),stored.getFileSize(),stored.getContentType()));
    }
}
