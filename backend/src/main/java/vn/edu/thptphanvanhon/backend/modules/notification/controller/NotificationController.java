package vn.edu.thptphanvanhon.backend.modules.notification.controller;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import vn.edu.thptphanvanhon.backend.core.common.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.notification.service.NotificationService;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.Notification;
import java.util.*;
@RestController @RequestMapping("/api/v1/notifications") @RequiredArgsConstructor
public class NotificationController {
 private final NotificationService service; private final AcademicAccess access;
 @GetMapping public ApiResponse<List<Notification>> list(@RequestParam(required=false) Boolean unread,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="20") int size,Authentication a) { var result=service.inbox(unread,page,size,access.principal(a)); return ApiResponse.ok(result.getContent(),new PageMeta(result.getNumber()+1,result.getSize(),result.getTotalElements(),result.getTotalPages())); }
 @GetMapping("/unread-count") public ApiResponse<Map<String,Long>> unread(Authentication a) { return ApiResponse.ok(Map.of("count",service.unread(access.principal(a)))); }
 @PutMapping("/{id}/read") public ApiResponse<Notification> read(@PathVariable Long id,Authentication a) { return ApiResponse.ok(service.read(id,access.principal(a))); }
 @PutMapping("/read-all") public ApiResponse<Map<String,Integer>> readAll(Authentication a) { return ApiResponse.ok(Map.of("updated",service.readAll(access.principal(a)))); }
}
