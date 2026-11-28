package vn.edu.thptphanvanhon.backend.modules.academic.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.*;
import org.springframework.data.domain.Page;
import org.springframework.security.core.Authentication;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicYearDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.TermDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.ClassDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.*;
import java.util.List;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AcademicController {
    private final AcademicService service;
    private final StudentCsvService csv;
    private final AcademicAccess access;
    private UserPrincipal p(Authentication auth) { return access.principal(auth); }
    @GetMapping("/academic-teachers") public ApiResponse<List<TeacherOption>> teachers(Authentication a) { return ApiResponse.ok(service.teachers(p(a))); }
    private <T> ApiResponse<List<T>> page(Page<T> page) {
        return ApiResponse.ok(page.getContent(),new PageMeta(page.getNumber()+1,page.getSize(),page.getTotalElements(),page.getTotalPages()));
    }
    @GetMapping("/academic-years") public ApiResponse<List<AcademicYearDto>> years() { return ApiResponse.ok(service.years()); }
    @PostMapping("/academic-years") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AcademicYearDto> createYear(@Valid @RequestBody CreateAcademicYearRequest r,Authentication a) { return ApiResponse.created(service.createYear(r,p(a))); }
    @PutMapping("/academic-years/{id}") public ApiResponse<AcademicYearDto> updateYear(@PathVariable Long id,@Valid @RequestBody UpdateAcademicYearRequest r,Authentication a) { return ApiResponse.ok(service.updateYear(id,r,p(a))); }
    @PostMapping("/academic-years/{id}/activate") public ApiResponse<AcademicYearDto> activateYear(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.activateYear(id,p(a))); }
    @DeleteMapping("/academic-years/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteYear(@PathVariable Long id, Authentication a) { service.deleteYear(id, p(a)); }
    @GetMapping("/academic-years/{id}/terms") public ApiResponse<List<TermDto>> terms(@PathVariable Long id) { return ApiResponse.ok(service.terms(id)); }
    @PostMapping("/academic-years/{id}/terms") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<TermDto> createTerm(@PathVariable Long id,@Valid @RequestBody CreateTermRequest r,Authentication a) { return ApiResponse.created(service.saveTerm(id,null,r,p(a))); }
    @PutMapping("/academic-years/{yearId}/terms/{id}") public ApiResponse<TermDto> updateTerm(@PathVariable Long yearId,@PathVariable Long id,@Valid @RequestBody UpdateTermRequest r,Authentication a) {
        return ApiResponse.ok(service.saveTerm(yearId,id,new CreateTermRequest(r.getName(),r.getTermNumber(),r.getStartDate(),r.getEndDate(),false),p(a)));
    }
    @DeleteMapping("/academic-years/{yearId}/terms/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTerm(@PathVariable Long yearId, @PathVariable Long id, Authentication a) { service.deleteTerm(yearId, id, p(a)); }
    @PostMapping("/terms/{id}/activate") public ApiResponse<TermDto> activateTerm(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.activateTerm(id,p(a))); }
    @GetMapping("/classes") public ApiResponse<List<ClassDto>> classes(@RequestParam(required=false) Long academicYearId,@RequestParam(required=false) Integer gradeLevel,
        @RequestParam(required=false) String q,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.classes(academicYearId,gradeLevel,q,page,size,p(a))); }
    @PostMapping("/classes") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ClassDto> createClass(@Valid @RequestBody CreateClassRequest r,Authentication a) { return ApiResponse.created(service.saveClass(null,r,p(a))); }
    @PutMapping("/classes/{id}") public ApiResponse<ClassDto> updateClass(@PathVariable Long id,@Valid @RequestBody CreateClassRequest r,Authentication a) { return ApiResponse.ok(service.saveClass(id,r,p(a))); }
    @DeleteMapping("/classes/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteClass(@PathVariable Long id, Authentication a) { service.deleteClass(id, p(a)); }
    @GetMapping("/subjects") public ApiResponse<List<SubjectDto>> subjects() { return ApiResponse.ok(service.subjects()); }
    @PostMapping("/subjects") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<SubjectDto> createSubject(@Valid @RequestBody SubjectInput r,Authentication a) { return ApiResponse.created(service.createSubject(r,p(a))); }
    @PutMapping("/subjects/{id}") public ApiResponse<SubjectDto> updateSubject(@PathVariable String id,@Valid @RequestBody SubjectInput r,Authentication a) { return ApiResponse.ok(service.saveSubject(id,r,p(a))); }
    @DeleteMapping("/subjects/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSubject(@PathVariable String id, Authentication a) { service.deleteSubject(id, p(a)); }
    @GetMapping("/teaching-assignments") public ApiResponse<List<AssignmentDto>> assignments(@RequestParam(required=false) Long academicYearId,@RequestParam(required=false) Long termId,
        @RequestParam(required=false) Long classId,@RequestParam(required=false) Long teacherId,Authentication a) { return ApiResponse.ok(service.assignments(academicYearId,termId,classId,teacherId,p(a))); }
    @PostMapping("/teaching-assignments") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AssignmentDto> createAssignment(@Valid @RequestBody AssignmentInput r,Authentication a) { return ApiResponse.created(service.createAssignment(r,p(a))); }
    @DeleteMapping("/teaching-assignments/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAssignment(@PathVariable Long id,Authentication a) { service.deleteAssignment(id,p(a)); }
    @GetMapping("/students") public ApiResponse<List<StudentDto>> students(@RequestParam(required=false) Long academicYearId,@RequestParam(required=false) Long classId,
        @RequestParam(required=false) Integer gradeLevel,@RequestParam(required=false) String status,@RequestParam(required=false) String q,
        @RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.students(academicYearId,classId,gradeLevel,status,q,page,size,p(a))); }
    @GetMapping("/students/{id}") public ApiResponse<StudentDto> student(@PathVariable Long id,@RequestParam(required=false) Long academicYearId,Authentication a) { return ApiResponse.ok(service.student(id,academicYearId,p(a))); }
    @PostMapping("/students") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<StudentDto> createStudent(@Valid @RequestBody StudentInput r,Authentication a) { return ApiResponse.created(service.createStudent(r,p(a))); }
    @PutMapping("/students/{id}") public ApiResponse<StudentDto> updateStudent(@PathVariable Long id,@Valid @RequestBody StudentUpdate r,Authentication a) { return ApiResponse.ok(service.updateStudent(id,r,p(a))); }
    @PostMapping("/students/{id}/enrollments") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<EnrollmentDto> enroll(@PathVariable Long id,@Valid @RequestBody EnrollmentInput r,Authentication a) { return ApiResponse.created(service.enrollStudent(id,r,p(a))); }
    @PostMapping(value="/students/import-csv",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<CsvResult> importCsv(@RequestParam MultipartFile file,@RequestParam Long academicYearId,@RequestParam Long classId,@RequestParam String mode,Authentication a) { return ApiResponse.ok(csv.importCsv(file,academicYearId,classId,mode,p(a))); }
    @GetMapping("/students/export-csv") public ResponseEntity<byte[]> exportCsv(@RequestParam Long academicYearId,@RequestParam(required=false) Long classId,Authentication a) {
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=students.csv").contentType(new MediaType("text","csv",StandardCharsets.UTF_8))
            .body(csv.exportCsv(academicYearId,classId,p(a)).getBytes(StandardCharsets.UTF_8));
    }
    @PostMapping("/guardians/link-requests") @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<GuardianLinkDto> link(@Valid @RequestBody LinkRequest r,Authentication a) { return ApiResponse.created(service.requestLink(r,p(a))); }
    @GetMapping("/guardians/my-links") public ApiResponse<List<GuardianLinkDto>> myLinks(Authentication a) { return ApiResponse.ok(service.myLinks(p(a))); }
    @GetMapping("/guardians/links") public ApiResponse<List<GuardianLinkDto>> links(
            @RequestParam(defaultValue="PENDING") String status,
            @RequestParam(required=false) Long classId,
            Authentication a) { return ApiResponse.ok(service.pendingLinks(status,classId,p(a))); }
    @PostMapping("/guardians/verify-link") public ApiResponse<GuardianLinkDto> verifyLink(@Valid @RequestBody LinkDecision r,Authentication a) { return ApiResponse.ok(service.decideLink(r,p(a))); }
}
