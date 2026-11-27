package vn.edu.thptphanvanhon.backend.modules.library.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.criteria.Predicate;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.*;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.DepartmentMemberId;
import vn.edu.thptphanvanhon.backend.modules.user.repository.*;
import vn.edu.thptphanvanhon.backend.modules.library.repository.*;
import vn.edu.thptphanvanhon.backend.modules.library.entity.*;
import vn.edu.thptphanvanhon.backend.modules.library.dto.LibraryDtos.*;
import vn.edu.thptphanvanhon.backend.modules.content.dto.ContentDtos.TransitionInput;
import java.time.*;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class LibraryService {
    private final DocumentRepository documents;
    private final DocumentRevisionRepository revisions;
    private final BorrowingRepository borrowings;
    private final StoredFileRepository files;
    private final AcademicAccess access;
    private final EnrollmentRepository enrollments;
    private final ClassEntityRepository classes;
    private final DepartmentRepository departments;
    private final DepartmentMemberRepository members;
    private final RoleRepository roles;
    private final UserRepository users;
    private final AuditService audit;
    private final OutboxService outbox;
    public boolean manager(UserPrincipal p) { return p!=null && access.global(p,"principal","thu_thu"); }
    private boolean editor(UserPrincipal p) { return p!=null && access.global(p,"admin","principal","thu_thu"); }
    private void manage(UserPrincipal p) { if(!manager(p)) denied(); }
    private void owner(Document d,UserPrincipal p) { if(!editor(p)||(!manager(p)&&!d.getAuthorId().equals(p.getId()))) denied(); }
    private static void denied() { throw new AppException(HttpStatus.FORBIDDEN,"LIBRARY_FORBIDDEN","Không có quyền truy cập tài liệu này"); }
    public static boolean published(Document d,Instant now) { return "PUBLISHED".equals(d.getStatus()) && Objects.equals(d.getApprovedRevision(),d.getRevision()) && d.getPublishedAt()!=null && !d.getPublishedAt().isAfter(now) && (d.getExpiresAt()==null||d.getExpiresAt().isAfter(now)); }
    private Set<String> classIds(UserPrincipal p) {
        if(p==null) return Set.of(); Set<String> ids=new HashSet<>();
        access.personalStudents(p).forEach(id -> enrollments.findByStudentId(id).stream().filter(e -> "STUDYING".equals(e.getStatus())).forEach(e -> ids.add(e.getClassEntity().getId().toString())));
        access.readableClasses(p,null).forEach(id -> ids.add(id.toString())); return ids;
    }
    public boolean canRead(Document d,UserPrincipal p) {
        if(!published(d,Instant.now())) return false; Set<String> cs=classIds(p);
        return d.getRules().stream().anyMatch(r -> switch(r.getScopeType()) {
            case "PUBLIC" -> true;
            case "AUTHENTICATED" -> p!=null;
            case "ROLE" -> p!=null && access.role(p,r.getScopeId());
            case "CLASS" -> p!=null && cs.contains(r.getScopeId());
            case "DEPARTMENT" -> p!=null && members.existsById(new DepartmentMemberId(r.getScopeId(),p.getId()));
            default -> false;
        });
    }
    private DocumentDto dto(Document d) { return dto(d,false); }
    private DocumentDto dto(Document d,boolean editing) { return new DocumentDto(d.getId(),d.getTitle(),d.getCategory(),d.getDescription(),d.getFileId(),d.getAuthorId(),d.getStatus(),d.getRevision(),d.getApprovedRevision(),d.getPublishedAt(),d.getExpiresAt(),d.getRules().stream().map(r -> new Rule(r.getScopeType(),r.getScopeId())).toList(),d.getVersion(),editing?d.getReviewNotes():null); }
    public DocumentDto read(Long id,UserPrincipal p) { var d=required(documents.findById(id)); if(!canRead(d,p)) denied(); return dto(d); }
    private Pageable page(int page,int size) { if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ"); return PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id")); }
    public Page<DocumentDto> list(String query,String category,int page,int size,UserPrincipal p,boolean editing) {
        if(editing&&!editor(p)) denied(); Set<String> cs=classIds(p); Instant now=Instant.now();
        Specification<Document> scope=(root,q,cb) -> {
            q.distinct(true); var predicates=new ArrayList<Predicate>();
            if(editing) predicates.add(manager(p)?cb.conjunction():cb.equal(root.get("authorId"),p.getId()));
            else {
                predicates.add(cb.equal(root.get("status"),"PUBLISHED")); predicates.add(cb.equal(root.get("revision"),root.get("approvedRevision")));
                predicates.add(cb.lessThanOrEqualTo(root.get("publishedAt"),now)); predicates.add(cb.or(cb.isNull(root.get("expiresAt")),cb.greaterThan(root.get("expiresAt"),now)));
                var rule=root.join("rules"); var allowed=new ArrayList<Predicate>(); allowed.add(cb.equal(rule.get("scopeType"),"PUBLIC"));
                if(p!=null) {
                    allowed.add(cb.equal(rule.get("scopeType"),"AUTHENTICATED"));
                    if(p.getGrants()!=null&&!p.getGrants().isEmpty()) allowed.add(cb.and(cb.equal(rule.get("scopeType"),"ROLE"),rule.get("scopeId").in(p.getGrants().stream().map(g -> g.getRoleId()).toList())));
                    if(!cs.isEmpty()) allowed.add(cb.and(cb.equal(rule.get("scopeType"),"CLASS"),rule.get("scopeId").in(cs)));
                    var ds=members.findByIdUserId(p.getId()).stream().map(m -> m.getId().getDepartmentId()).toList();
                    if(!ds.isEmpty()) allowed.add(cb.and(cb.equal(rule.get("scopeType"),"DEPARTMENT"),rule.get("scopeId").in(ds)));
                }
                predicates.add(cb.or(allowed.toArray(Predicate[]::new)));
            }
            if(query!=null&&!query.isBlank()) predicates.add(cb.like(cb.lower(root.get("title")),"%"+query.toLowerCase(Locale.ROOT)+"%"));
            if(category!=null&&!category.isBlank()) predicates.add(cb.equal(root.get("category"),category));
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return documents.findAll(scope,page(page,size)).map(d -> dto(d,editing));
    }
    private void event(Document d,UserPrincipal p,String action) {
        audit.record(p.getId().toString(),"LIBRARY",action,"DOCUMENT",d.getId().toString(),null,null,"{\"revision\":"+d.getRevision()+"}","SUCCESS");
        outbox.publishEvent(action,"DOCUMENT",d.getId().toString(),"{\"revision\":"+d.getRevision()+"}");
    }
    @Transactional public DocumentDto save(Long id,DocumentInput r,UserPrincipal p) {
        if(!editor(p)) denied(); var d=id==null?Document.builder().authorId(p.getId()).build():required(documents.findForUpdate(id));
        if(id!=null) { owner(d,p); version(r.version(),d.getVersion()); if(Set.of("PUBLISHED","IN_REVIEW").contains(d.getStatus())) throw invalid("Thu hồi trước khi sửa tài liệu"); d.setRevision(d.getRevision()+1); }
        if(r.expiresAt()!=null&&!r.expiresAt().isAfter(Instant.now())) throw invalid("Hạn tài liệu phải ở tương lai");
        if(r.fileId()!=null) { var f=required(files.findById(r.fileId())); if(!Objects.equals(r.fileId(),d.getFileId())&&!p.getId().toString().equals(f.getUploadedBy())) denied(); }
        var rules=new HashSet<Document.AccessRule>();
        for(var rule:r.rules()) {
            boolean valid=switch(rule.scopeType()) {
                case "PUBLIC","AUTHENTICATED" -> "*".equals(rule.scopeId());
                case "ROLE" -> roles.existsById(rule.scopeId());
                case "DEPARTMENT" -> departments.existsById(rule.scopeId());
                case "CLASS" -> { try { yield classes.existsById(Long.valueOf(rule.scopeId())); } catch(NumberFormatException e) { yield false; } }
                default -> false;
            }; if(!valid) throw invalid("Phạm vi tài liệu không tồn tại"); rules.add(new Document.AccessRule(rule.scopeType(),rule.scopeId()));
        }
        d.setTitle(r.title().trim()); d.setCategory(r.category().trim()); d.setDescription(r.description()); d.setFileId(r.fileId()); d.setExpiresAt(r.expiresAt()); d.getRules().clear(); d.getRules().addAll(rules);
        d.setStatus("DRAFT"); d.setApprovedRevision(null); d.setPublishedAt(null); d.setUpdatedAt(Instant.now()); documents.saveAndFlush(d);
        revisions.save(DocumentRevision.builder().documentId(d.getId()).revision(d.getRevision()).title(d.getTitle()).description(d.getDescription()).fileId(d.getFileId()).accessSnapshot(rules.toString()).actorId(p.getId()).build());
        event(d,p,"DOCUMENT_DRAFT_SAVED"); return dto(d,true);
    }
    @Transactional public DocumentDto transition(Long id,TransitionInput r,UserPrincipal p,boolean submit) {
        var d=required(documents.findForUpdate(id)); owner(d,p); version(r.version(),d.getVersion());
        if(submit) { if(!Set.of("DRAFT","REJECTED","WITHDRAWN").contains(d.getStatus())) throw invalid("Tài liệu không còn ở trạng thái có thể gửi duyệt"); if(d.getRules().isEmpty()) throw invalid("Tài liệu chưa có phạm vi"); }
        d.setStatus(submit?"IN_REVIEW":"WITHDRAWN"); d.setApprovedRevision(null); d.setReviewNotes(r.notes()); d.setUpdatedAt(Instant.now()); documents.saveAndFlush(d); event(d,p,submit?"DOCUMENT_SUBMITTED":"DOCUMENT_WITHDRAWN"); return dto(d,true);
    }
    @Transactional public DocumentDto review(Long id,DocumentReview r,UserPrincipal p) {
        manage(p); var d=required(documents.findForUpdate(id)); version(r.version(),d.getVersion()); if(!"IN_REVIEW".equals(d.getStatus())) throw invalid("Tài liệu không còn chờ duyệt");
        if(r.action().equals("APPROVE")&&d.getExpiresAt()!=null&&!d.getExpiresAt().isAfter(Instant.now())) throw invalid("Tài liệu đã hết hạn");
        d.setStatus(r.action().equals("APPROVE")?"PUBLISHED":"REJECTED"); d.setApprovedRevision(r.action().equals("APPROVE")?d.getRevision():null); d.setReviewerId(p.getId()); d.setReviewNotes(r.notes()); d.setPublishedAt(r.action().equals("APPROVE")?Instant.now():null); d.setUpdatedAt(Instant.now()); documents.saveAndFlush(d); event(d,p,"PUBLISHED".equals(d.getStatus())?"DOCUMENT_PUBLISHED":"DOCUMENT_REJECTED"); return dto(d,true);
    }
    public List<DocumentRevision> history(Long id,UserPrincipal p) { var d=required(documents.findById(id)); owner(d,p); return revisions.findByDocumentIdOrderByRevisionDesc(id); }
    public boolean canDownload(UUID file,UserPrincipal p) { return documents.findByFileId(file).stream().anyMatch(d -> canRead(d,p)||(editor(p)&&(manager(p)||d.getAuthorId().equals(p.getId())))); }
    private BorrowDto borrowing(BorrowingRequest b) { return new BorrowDto(b.getId(),b.getDocumentId(),required(documents.findById(b.getDocumentId())).getTitle(),b.getRequesterId(),required(users.findById(b.getRequesterId())).getFullName(),b.getRequestedAt(),b.getStatus(),b.getNotes(),b.getDueDate(),b.getVersion()); }
    @Transactional public BorrowDto borrow(BorrowInput r,UserPrincipal p) {
        read(r.documentId(),p); var b=borrowings.saveAndFlush(BorrowingRequest.builder().documentId(r.documentId()).requesterId(p.getId()).notes(r.notes()).build());
        audit.record(p.getId().toString(),"LIBRARY","BORROW_REQUESTED","BORROWING",b.getId().toString(),null,null,null,"SUCCESS"); return borrowing(b);
    }
    public Page<BorrowDto> borrowings(String status,int page,int size,UserPrincipal p) {
        return borrowings.findAll((Specification<BorrowingRequest>)(root,q,cb) -> cb.and(manager(p)?cb.conjunction():cb.equal(root.get("requesterId"),p.getId()),status==null?cb.conjunction():cb.equal(root.get("status"),status)),page(page,size)).map(this::borrowing);
    }
    public static boolean borrowTransition(String from,String to) { return switch(from) { case "PENDING" -> Set.of("APPROVED","REJECTED","CANCELLED").contains(to); case "APPROVED" -> Set.of("BORROWED","CANCELLED").contains(to); case "BORROWED" -> "RETURNED".equals(to); default -> false; }; }
    @Transactional public BorrowDto reviewBorrow(Long id,BorrowReview r,UserPrincipal p) {
        var b=required(borrowings.findForUpdate(id)); version(r.version(),b.getVersion()); if(!manager(p)&&!(b.getRequesterId().equals(p.getId())&&"CANCELLED".equals(r.status()))) denied();
        if(!borrowTransition(b.getStatus(),r.status())) throw invalid("Không thể chuyển trạng thái mượn sách");
        if(Set.of("APPROVED","BORROWED").contains(r.status())) {
            if(!published(required(documents.findForUpdate(b.getDocumentId())),Instant.now())) throw invalid("Tài liệu không còn hiệu lực để duyệt hoặc giao sách");
            var dueDate=r.dueDate()==null?b.getDueDate():r.dueDate();
            if(dueDate==null||dueDate.isBefore(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")))) throw invalid("Cần hạn trả hợp lệ");
            b.setDueDate(dueDate);
        }
        b.setStatus(r.status()); b.setNotes(r.notes()); b.setReviewerId(p.getId()); borrowings.saveAndFlush(b);
        audit.record(p.getId().toString(),"LIBRARY","BORROW_"+r.status(),"BORROWING",b.getId().toString(),null,null,null,"SUCCESS"); return borrowing(b);
    }
}
