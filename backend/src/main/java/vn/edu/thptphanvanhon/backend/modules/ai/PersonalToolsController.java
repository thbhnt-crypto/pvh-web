package vn.edu.thptphanvanhon.backend.modules.ai;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;

@RestController
@RequestMapping("/api/v1/ai/personal-tools")
@RequiredArgsConstructor
public class PersonalToolsController {
    private final PersonalToolsService tools;
    private final AcademicAccess access;

    @PostMapping
    public ApiResponse<PersonalToolsService.Result> execute(
            @Valid @RequestBody PersonalToolsService.Request request, Authentication authentication) {
        return ApiResponse.ok(tools.execute(request, access.principal(authentication)));
    }
}
