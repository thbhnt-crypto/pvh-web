package vn.edu.thptphanvanhon.backend.modules.administration.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.*;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.administration.dto.AdministrativeDtos.*;
import vn.edu.thptphanvanhon.backend.modules.administration.entity.*;
import vn.edu.thptphanvanhon.backend.modules.administration.repository.*;
import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class AdministrativeService {
    private final AdministrativeRequestRepository requests;
    private final RequestMessageRepository messages;
    private final StoredFileRepository files;
    private final UserRepository users;
    private final AcademicAccess access;
    private final AuditService audit;
    private final OutboxService outbox;
    private static final SecureRandom RANDOM=new SecureRandom();
    public static String newCode() { byte[] data=new byte[24]; RANDOM.nextBytes(data); return "HS-"+HexFormat.of().withUpperCase().formatHex(data); }
    public static String secretHash(String code) { return PublicRateLimiter.digest(code); }
    public boolean staff(UserPrincipal p) { return p!=null && access.global(p,"principal","giao_vu","van_phong"); }
    private void manage(UserPrincipal p) { if(!staff(p)) throw new AppException(HttpStatus.FORBIDDEN,"REQUEST_FORBIDDEN","Chỉ cán bộ tiếp nhận được truy cập hồ sơ hành chính"); }
    public List<StaffOption> staffOptions(UserPrincipal p) { manage(p); return users.findOfficeStaff().stream().map(u -> new StaffOption(u.getId(),u.getFullName())).toList(); }
    public static String guestOwner(String sessionId) { return "guest:"+PublicRateLimiter.digest(sessionId).substring(0,48); }
    @Transactional public PublicReceipt submit(RequestInput r,String owner) {
        Set<UUID> ids=r.attachmentIds()==null?Set.of():new HashSet<>(r.attachmentIds());
        if(r.attachmentIds()!=null&&ids.size()!=r.attachmentIds().size()) throw invalid("Tệp đính kèm bị lặp");
        for(UUID id:ids) { var file=required(files.findById(id)); if(!owner.equals(file.getUploadedBy())) throw invalid("Tệp không thuộc phiên nộp hồ sơ này"); }
        String code=newCode(); var saved=requests.saveAndFlush(AdministrativeRequest.builder().secretHash(secretHash(code)).fullName(r.fullName().trim()).studentCode(r.studentCode()).studentClass(r.studentClass()).phone(r.phone()).email(r.email()).procedureType(r.procedureType()).reason(r.reason()).attachments(new HashSet<>(ids)).build());
        audit.record("ANONYMOUS","PUBLIC","ADMIN_REQUEST_SUBMITTED","ADMIN_REQUEST",saved.getId().toString(),null,null,null,"SUCCESS");
        outbox.publishEvent("ADMIN_REQUEST_SUBMITTED","ADMIN_REQUEST",saved.getId().toString(),"{}");
        return receipt(saved,code);
    }
    public PublicReceipt lookup(String code) {
        if(code==null||!code.matches("HS-[A-F0-9]{48}")) throw notFound();
        var r=requests.findBySecretHash(secretHash(code)).orElseThrow(AdministrativeService::notFound);
        return receipt(r,code);
    }
    private PublicReceipt receipt(AdministrativeRequest r,String code) {
        var history=new ArrayList<PublicRequestEvent>();
        history.add(new PublicRequestEvent("SUBMITTED","Hồ sơ đã được gửi tới hệ thống.",r.getSubmittedAt(),null));
        messages.findByRequestIdOrderByCreatedAtAsc(r.getId()).forEach(m -> history.add(new PublicRequestEvent(m.getAction(),m.getMessage(),m.getCreatedAt(),m.getAppointmentDate())));
        String assignee=r.getAssignedTo()==null?null:users.findById(r.getAssignedTo()).map(u -> u.getFullName()).orElse(null);
        return new PublicReceipt(code,r.getProcedureType(),r.getStatus(),r.getSubmittedAt(),r.getNote(),r.getAppointmentDate(),assignee,List.copyOf(history));
    }
    private static AppException notFound() { return new AppException(HttpStatus.NOT_FOUND,"REQUEST_NOT_FOUND","Không tìm thấy hồ sơ với mã đã cung cấp"); }
    private StaffRequest dto(AdministrativeRequest r) { return new StaffRequest(r.getId(),r.getFullName(),r.getStudentCode(),r.getStudentClass(),r.getPhone(),r.getEmail(),r.getProcedureType(),r.getReason(),r.getStatus(),r.getSubmittedAt(),r.getAssignedTo(),r.getNote(),Set.copyOf(r.getAttachments()),r.getVersion(),r.getAppointmentDate()); }
    public Page<StaffRequest> list(String status,int page,int size,UserPrincipal p) {
        manage(p); if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ");
        return requests.findAll((Specification<AdministrativeRequest>)(root,q,cb) -> status==null?cb.conjunction():cb.equal(root.get("status"),status),PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id"))).map(this::dto);
    }
    public List<RequestMessage> history(Long id,UserPrincipal p) { manage(p); required(requests.findById(id)); return messages.findByRequestIdOrderByCreatedAtAsc(id); }
    public static boolean transition(String from,String to) { return from.equals(to)||switch(from) { case "PENDING" -> Set.of("PROCESSING","REJECTED").contains(to); case "PROCESSING" -> Set.of("APPROVED","REJECTED").contains(to); default -> false; }; }
    public static void appointment(LocalDate previous,LocalDate requested,LocalDate submitted,LocalDate today) {
        if(requested!=null && (requested.isBefore(submitted)||(!requested.equals(previous)&&requested.isBefore(today)))) throw invalid("Ngày hẹn trả kết quả mới không được trước hôm nay hoặc ngày gửi hồ sơ");
    }
    @Transactional public StaffRequest update(Long id,UpdateRequest r,UserPrincipal p) {
        manage(p); var item=required(requests.findForUpdate(id)); version(r.version(),item.getVersion());
        if(!transition(item.getStatus(),r.status())) throw invalid("Trạng thái hồ sơ không cho phép chuyển tiếp như vậy");
        if(r.assignedTo()!=null) { var assignee=required(users.findById(r.assignedTo())); if(!"ACTIVE".equals(assignee.getStatus())||!staff(UserPrincipal.create(assignee))) throw invalid("Người tiếp nhận phải là cán bộ có quyền và đang hoạt động"); }
        var zone=ZoneId.of("Asia/Ho_Chi_Minh"); appointment(item.getAppointmentDate(),r.appointmentDate(),item.getSubmittedAt().atZone(zone).toLocalDate(),LocalDate.now(zone));
        item.setStatus(r.status()); item.setAssignedTo(r.assignedTo()); item.setNote(r.note().trim()); item.setAppointmentDate(r.appointmentDate()); requests.saveAndFlush(item);
        messages.save(RequestMessage.builder().requestId(id).actorId(p.getId()).action(r.status()).message(r.note().trim()).assignedTo(r.assignedTo()).appointmentDate(r.appointmentDate()).build());
        audit.record(p.getId().toString(),"OFFICE","ADMIN_REQUEST_UPDATED","ADMIN_REQUEST",id.toString(),null,null,null,"SUCCESS");
        outbox.publishEvent("ADMIN_REQUEST_UPDATED","ADMIN_REQUEST",id.toString(),"{}"); return dto(item);
    }
    public boolean canDownload(UUID file,UserPrincipal p) { return staff(p)&&!requests.findByAttachment(file).isEmpty(); }
}
