package vn.edu.thptphanvanhon.backend.modules.learning.controller;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.data.domain.Page;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.core.security.ClientIpResolver;
import vn.edu.thptphanvanhon.backend.core.security.PublicRateLimiter;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.learning.service.*;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.*;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.TransitionInput;
import java.util.List;
@RestController @RequestMapping("/api/v1") @RequiredArgsConstructor
public class LearningController {
 private final LearningService service; private final QuizService quiz; private final AcademicAccess access; private final PublicRateLimiter limiter;
 private <T> ApiResponse<List<T>> page(Page<T> result) { return ApiResponse.ok(result.getContent(),new PageMeta(result.getNumber()+1,result.getSize(),result.getTotalElements(),result.getTotalPages())); }
 @GetMapping({"/teacher/assignments","/student/assignments"}) public ApiResponse<List<AssignmentDto>> list(@RequestParam(required=false) Long classId,@RequestParam(required=false) Long termId,@RequestParam(required=false) String subjectId,@RequestParam(required=false) String status,@RequestParam(required=false) String deadline,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.list(classId,termId,subjectId,status,deadline,page,size,access.principal(a))); }
 @PostMapping("/teacher/assignments") @ResponseStatus(org.springframework.http.HttpStatus.CREATED) public ApiResponse<AssignmentDto> create(@Valid @RequestBody AssignmentInput r,Authentication a) { return ApiResponse.created(service.create(r,access.principal(a))); }
 @GetMapping("/teacher/assignments/{id}") public ApiResponse<AssignmentDto> read(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.read(id,access.principal(a))); }
 @PutMapping("/teacher/assignments/{id}/cancel") public ApiResponse<AssignmentDto> cancel(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(service.cancel(id,r.version(),access.principal(a))); }
 @PostMapping("/student/assignments/{id}/submit") public ApiResponse<SubmissionDto> submit(@PathVariable Long id,@Valid @RequestBody SubmissionInput r,Authentication a) { return ApiResponse.ok(service.submit(id,r,access.principal(a))); }
 @GetMapping("/teacher/assignments/{id}/submissions") public ApiResponse<List<SubmissionDto>> submissions(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.submissions(id,access.principal(a))); }
 @GetMapping("/teacher/assignments/{id}/roster") public ApiResponse<List<AssignmentStudentDto>> assignmentRoster(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.assignmentRoster(id,access.principal(a))); }
 @PutMapping("/teacher/submissions/{id}/grade") public ApiResponse<SubmissionDto> grade(@PathVariable Long id,@Valid @RequestBody GradeInput r,Authentication a) { return ApiResponse.ok(service.grade(id,r,access.principal(a))); }
 @GetMapping("/teacher/comments") public ApiResponse<List<CommentDto>> comments(@RequestParam Long studentId,@RequestParam Long termId,Authentication a) { return ApiResponse.ok(service.comments(studentId,termId,access.principal(a))); }
 @PostMapping("/teacher/comments") public ApiResponse<CommentDto> createComment(@Valid @RequestBody CommentInput r,Authentication a) { return ApiResponse.created(service.saveComment(null,r,access.principal(a))); }
 @PutMapping("/teacher/comments/{id}") public ApiResponse<CommentDto> updateComment(@PathVariable Long id,@Valid @RequestBody CommentInput r,Authentication a) { return ApiResponse.ok(service.saveComment(id,r,access.principal(a))); }
 @GetMapping("/teacher/questions") public ApiResponse<List<QuestionDto>> questions(@RequestParam Long classId,@RequestParam Long termId,@RequestParam String subjectId,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { return page(service.questions(classId,termId,subjectId,page,size,access.principal(a))); }
 @PostMapping("/teacher/questions") public ApiResponse<QuestionDto> createQuestion(@Valid @RequestBody QuestionInput r,Authentication a) { return ApiResponse.created(service.saveQuestion(null,r,access.principal(a))); }
 @PutMapping("/teacher/questions/{id}") public ApiResponse<QuestionDto> updateQuestion(@PathVariable Long id,@Valid @RequestBody QuestionInput r,Authentication a) { return ApiResponse.ok(service.saveQuestion(id,r,access.principal(a))); }
 @GetMapping("/teacher/learning-roster") public ApiResponse<List<RosterStudent>> roster(@RequestParam Long classId,@RequestParam Long termId,@RequestParam String subjectId,Authentication a) { return ApiResponse.ok(service.roster(classId,termId,subjectId,access.principal(a))); }
 @PostMapping("/teacher/games") public ApiResponse<RoomDto> createRoom(@Valid @RequestBody RoomInput r,Authentication a) { return ApiResponse.created(quiz.create(r,access.principal(a))); }
 @GetMapping("/teacher/games") public ApiResponse<List<RoomDto>> rooms(@RequestParam(defaultValue="1") int page,Authentication a) { return page(quiz.mine(page,access.principal(a))); }
 @GetMapping("/games/{id}") public ApiResponse<RoomDto> room(@PathVariable Long id,Authentication a) { return ApiResponse.ok(quiz.read(id,access.principal(a))); }
 @PostMapping("/student/games/join") public ApiResponse<RoomDto> join(@Valid @RequestBody JoinInput r,Authentication a,HttpServletRequest request) { var p=access.principal(a); limiter.check("quiz-join-"+p.getId(),ClientIpResolver.resolve(request),20,600); return ApiResponse.ok(quiz.join(r.pin(),p)); }
 @PutMapping("/teacher/games/{id}/next") public ApiResponse<RoomDto> next(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(quiz.advance(id,r.version(),false,access.principal(a))); }
 @PutMapping("/teacher/games/{id}/cancel") public ApiResponse<RoomDto> cancelRoom(@PathVariable Long id,@Valid @RequestBody TransitionInput r,Authentication a) { return ApiResponse.ok(quiz.advance(id,r.version(),true,access.principal(a))); }
 @PostMapping("/student/games/{id}/answer") public ApiResponse<RoomDto> answer(@PathVariable Long id,@Valid @RequestBody AnswerInput r,Authentication a) { return ApiResponse.ok(quiz.answer(id,r,access.principal(a))); }
}
