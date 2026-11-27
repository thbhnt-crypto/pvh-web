package vn.edu.thptphanvanhon.backend.modules.profile;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.library.PhysicalLibraryService;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static vn.edu.thptphanvanhon.backend.modules.profile.ProfileAccess.outside;
import static vn.edu.thptphanvanhon.backend.modules.profile.ProfileViews.fields;

@Service
class ProfileService {
    private static final String STUDENT = "STUDENT_PROFILE";
    private static final String STAFF = "STAFF_PROFILE";
    private final AcademicAccess academic;
    private final ProfileAccess access;
    private final ProfileStore store;
    private final AuditService audit;
    private final PhysicalLibraryService physicalLibrary;

    ProfileService(AcademicAccess academic, ProfileAccess access, ProfileStore store,
                   AuditService audit, PhysicalLibraryService physicalLibrary) {
        this.academic = academic;
        this.access = access;
        this.store = store;
        this.audit = audit;
        this.physicalLibrary = physicalLibrary;
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> students(UserPrincipal viewer, ProfileStore.StudentFilter filter) {
        var scope = access.students(viewer);
        if (!scope.canRead()) {
            throw outside("Vai trò của bạn không có quyền xem danh sách học sinh.");
        }
        return store.students(scope, filter);
    }

    @Transactional
    public Map<String, Object> student(UserPrincipal viewer, long id) {
        var scoped = authorizedStudent(viewer, id);
        return studentResponse(viewer, id, scoped.row(), scoped.permissions());
    }

    @Transactional
    public Map<String, Object> updateContact(UserPrincipal viewer, long id, ProfileRequests.Contact request) {
        var scoped = editableStudent(viewer, id);
        requireVersion(id, request.version());
        store.updateContact(id, request);
        record(viewer, "PROFILE_CONTACT_UPDATE", STUDENT, id);
        return studentResponse(viewer, id, store.student(id).orElseThrow(), scoped.permissions());
    }

    @Transactional
    public Map<String, Object> updateFamily(UserPrincipal viewer, long id, ProfileRequests.Family request) {
        var scoped = editableStudent(viewer, id);
        requireVersion(id, request.version());
        var current = store.family(id);
        Set<Long> existing = new HashSet<>();
        Set<Long> linked = new HashSet<>();
        current.forEach(row -> {
            Long memberId = (Long) row.get("id");
            existing.add(memberId);
            if (row.get("guardian_user_id") != null) {
                linked.add(memberId);
            }
        });
        Set<Long> retained = new HashSet<>();
        for (var member : request.members()) {
            Long key = member.id();
            if (key != null && (!existing.contains(key) || !retained.add(key))) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FAMILY_MEMBER",
                        "Thành viên gia đình không thuộc hồ sơ này hoặc được gửi nhiều lần.");
            }
        }
        if (!retained.containsAll(linked)) {
            throw new AppException(HttpStatus.CONFLICT, "LINKED_FAMILY_MEMBER",
                    "Cần giữ thành viên gia đình đã liên kết tài khoản phụ huynh.");
        }
        store.deleteFamily(id, retained);
        request.members().forEach(member -> store.saveFamily(id, member));
        record(viewer, "PROFILE_FAMILY_UPDATE", STUDENT, id);
        return studentResponse(viewer, id, store.student(id).orElseThrow(), scoped.permissions());
    }

    @Transactional(readOnly = true)
    public List<Object> studentTab(UserPrincipal viewer, long id) {
        authorizedStudent(viewer, id);
        return List.of();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> studentLibraryTab(UserPrincipal viewer, long id) {
        authorizedStudent(viewer, id);
        return physicalLibrary.listStudentProfileLibraryItems(id);
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> staff(UserPrincipal viewer, ProfileStore.StaffFilter filter) {
        var scope = access.staff(viewer);
        if (!scope.canRead()) {
            throw outside("Vai trò của bạn không có quyền xem danh sách cán bộ.");
        }
        return store.staff(scope, viewer.getId(), filter);
    }

    @Transactional
    public Map<String, Object> staff(UserPrincipal viewer, long id) {
        return staffResponse(viewer, id);
    }

    @Transactional
    public Map<String, Object> me(UserPrincipal viewer) {
        long id = viewer.getId();
        if (academic.role(viewer, "student")) {
            var scoped = authorizedStudent(viewer, id);
            return fields("kind", "STUDENT", "profile", studentResponse(viewer, id, scoped.row(), scoped.permissions()));
        }
        if (academic.role(viewer, "guardian")) {
            Map<String, Object> guardian = store.guardian(id).orElseThrow(() -> notFound("Không tìm thấy hồ sơ phụ huynh."));
            var profile = fields("userId", id, "fullName", guardian.get("full_name"), "email", guardian.get("email"),
                    "phone", ProfileViews.mask(guardian.get("phone"), false, 2, 3),
                    "children", store.children(academic.personalStudents(viewer)));
            return fields("kind", "GUARDIAN", "profile", profile);
        }
        if (access.staff(viewer).self()) {
            return fields("kind", "STAFF", "profile", staffResponse(viewer, id));
        }
        throw outside("Tài khoản này không có hồ sơ học sinh, cán bộ hoặc phụ huynh.");
    }

    private Map<String, Object> staffResponse(UserPrincipal viewer, long id) {
        var scope = access.staff(viewer);
        if (!scope.canRead()) {
            throw outside("Vai trò của bạn không có quyền xem hồ sơ cán bộ.");
        }
        boolean self = scope.self() && viewer.getId().equals(id);
        var row = store.staff(id).orElseThrow(() -> scope.schoolReader() || self
                ? notFound("Không tìm thấy hồ sơ cán bộ.") : outside("Bạn không có quyền xem hồ sơ cán bộ này."));
        String department = (String) row.get("department_id");
        if (!scope.schoolReader() && !self && (department == null || !scope.departments().contains(department))) {
            throw outside("Bạn không có quyền xem hồ sơ cán bộ này.");
        }
        boolean sensitive = scope.schoolReader() || self;
        if (sensitive) {
            record(viewer, "PROFILE_SENSITIVE_READ", STAFF, id);
        }
        return ProfileViews.staff(row, scope.schoolEditor(), sensitive, store.workHistory(id), store.rewards(id), store.teaching(id));
    }

    private ScopedStudent authorizedStudent(UserPrincipal viewer, long id) {
        var scope = access.students(viewer);
        if (!scope.canRead()) {
            throw outside("Vai trò của bạn không có quyền xem hồ sơ học sinh.");
        }
        var row = store.student(id).orElseThrow(() ->
                scope.schoolReader() || scope.personal().contains(id) ? notFound("Không tìm thấy hồ sơ học sinh.")
                        : outside("Bạn không có quyền xem hồ sơ của học sinh này."));
        return new ScopedStudent(row, access.student(viewer, scope, row));
    }

    private ScopedStudent editableStudent(UserPrincipal viewer, long id) {
        var scoped = authorizedStudent(viewer, id);
        if (!scoped.permissions().canEditContact()) {
            throw outside("Bạn không có quyền sửa thông tin liên lạc và gia đình của học sinh này.");
        }
        return scoped;
    }

    private Map<String, Object> studentResponse(UserPrincipal viewer, long id, Map<String, Object> row,
                                                ProfileAccess.StudentDetail permissions) {
        if (permissions.canViewSensitive()) {
            record(viewer, "PROFILE_SENSITIVE_READ", STUDENT, id);
        }
        List<Map<String, Object>> family = permissions.basicOnly() ? List.of() : store.family(id);
        List<Map<String, Object>> history = permissions.basicOnly() ? List.of() : store.schoolingHistory(id);
        return ProfileViews.student(row, permissions, family, history);
    }

    private void requireVersion(long id, long version) {
        if (!store.reserveVersion(id, version)) {
            throw new AppException(HttpStatus.CONFLICT, "PROFILE_VERSION_CONFLICT",
                    "Hồ sơ đã được cập nhật. Vui lòng tải lại trước khi chỉnh sửa.");
        }
    }

    private void record(UserPrincipal viewer, String action, String resource, long id) {
        audit.record(viewer.getId().toString(), null, action, resource, Long.toString(id),
                null, null, null, "SUCCESS");
    }

    private static AppException notFound(String message) {
        return new AppException(HttpStatus.NOT_FOUND, "PROFILE_NOT_FOUND", message);
    }

    private record ScopedStudent(Map<String, Object> row, ProfileAccess.StudentDetail permissions) {
    }
}
