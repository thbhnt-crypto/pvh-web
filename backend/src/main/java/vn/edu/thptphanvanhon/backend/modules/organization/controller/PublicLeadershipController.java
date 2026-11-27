package vn.edu.thptphanvanhon.backend.modules.organization.controller;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.organization.service.PublicLeadershipService;
import vn.edu.thptphanvanhon.backend.modules.organization.service.PublicLeadershipService.*;
import java.util.List;

@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class PublicLeadershipController {
 private final PublicLeadershipService profiles; private final AcademicAccess access;
 @GetMapping("/principal/public-profile") public ApiResponse<Profile> own(Authentication a) { return ApiResponse.ok(profiles.own(access.principal(a))); }
 @PutMapping("/principal/public-profile") public ApiResponse<Profile> save(@Valid @RequestBody Profile input,Authentication a) { return ApiResponse.ok(profiles.save(input,access.principal(a))); }
 @GetMapping("/public/leadership") public ResponseEntity<ApiResponse<List<PublicProfile>>> published() { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(profiles.published())); }
}
