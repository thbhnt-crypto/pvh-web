package vn.edu.thptphanvanhon.backend.modules.graduation;

import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static vn.edu.thptphanvanhon.backend.modules.graduation.GraduationDtos.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/graduation")
class GraduationController {
    private final GraduationService service;
    private final AcademicAccess access;

    @GetMapping("/exams")
    ResponseEntity<ApiResponse<List<Exam>>> exams(@RequestParam(required=false) Long yearId,Authentication auth) {
        return noStore(service.exams(yearId,actor(auth)));
    }
    @PostMapping("/exams")
    ResponseEntity<ApiResponse<Exam>> create(@RequestBody ExamInput input,Authentication auth) {
        return noStore(service.create(input,actor(auth)));
    }
    @GetMapping("/my-registrations")
    ResponseEntity<ApiResponse<List<MyRegistration>>> mine(Authentication auth) {
        return noStore(service.mine(actor(auth)));
    }
    @PostMapping("/exams/{id}/candidates/generate")
    ResponseEntity<ApiResponse<Counts>> generate(@PathVariable long id,Authentication auth) {
        return noStore(service.generate(id,actor(auth)));
    }
    @GetMapping("/exams/{id}/candidates")
    ResponseEntity<ApiResponse<List<Candidate>>> candidates(@PathVariable long id,@RequestParam(required=false) Long classId,
            @RequestParam(required=false) String status,Authentication auth) {
        return noStore(service.candidates(id,classId,status,actor(auth)));
    }
    @GetMapping("/exams/{id}/candidates/{studentId}")
    ResponseEntity<ApiResponse<Candidate>> candidate(@PathVariable long id,@PathVariable long studentId,Authentication auth) {
        return noStore(service.detail(id,studentId,actor(auth)));
    }
    @PutMapping("/exams/{id}/candidates/{studentId}/registration")
    ResponseEntity<ApiResponse<Candidate>> register(@PathVariable long id,@PathVariable long studentId,
            @RequestBody RegisterInput input,Authentication auth) {
        return noStore(service.register(id,studentId,input,actor(auth)));
    }
    @PostMapping("/exams/{id}/candidates/{studentId}/verify")
    ResponseEntity<ApiResponse<Candidate>> verify(@PathVariable long id,@PathVariable long studentId,
            @RequestBody VerifyInput input,Authentication auth) {
        return noStore(service.verify(id,studentId,input,actor(auth)));
    }
    @GetMapping("/exams/{id}/export.xlsx")
    ResponseEntity<byte[]> export(@PathVariable long id,Authentication auth) {
        return service.export(id,actor(auth));
    }
    @PutMapping("/exams/{id}/candidates/{studentId}/result")
    ResponseEntity<ApiResponse<Candidate>> result(@PathVariable long id,@PathVariable long studentId,
            @RequestBody ResultInput input,Authentication auth) {
        return noStore(service.result(id,studentId,input,actor(auth)));
    }
    @PostMapping("/exams/{id}/decisions")
    ResponseEntity<ApiResponse<Map<String,Integer>>> decide(@PathVariable long id,@RequestBody Decisions input,Authentication auth) {
        return noStore(Map.of("recorded",service.decide(id,input,actor(auth))));
    }
    @GetMapping("/exams/{id}/candidates/{studentId}/certificate.html")
    ResponseEntity<String> certificate(@PathVariable long id,@PathVariable long studentId,Authentication auth) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(new MediaType(MediaType.TEXT_HTML,StandardCharsets.UTF_8))
                .body(service.certificate(id,studentId,actor(auth)));
    }

    private UserPrincipal actor(Authentication auth) { return access.principal(auth); }
    private static <T> ResponseEntity<ApiResponse<T>> noStore(T result) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(result));
    }
}
