package vn.edu.thptphanvanhon.backend.modules.academic.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import jakarta.persistence.criteria.*;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicYearDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.ClassDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.TermDtos.*;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.*;
import java.time.*;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly=true)
public class AcademicService {
    private final AcademicYearRepository years;
    private final TermRepository terms;
    private final ClassEntityRepository classes;
    private final SubjectRepository subjects;
    private final TeachingAssignmentRepository assignments;
    private final StudentRepository students;
    private final EnrollmentRepository enrollments;
    private final UserRepository users;
    private final RoleRepository roles;
    private final GuardianRepository guardians;
    private final GuardianStudentLinkRepository links;
    private final DepartmentRepository departments;
    private final PasswordEncoder passwords;
    private final AcademicAccess access;
    private final AuditService audit;
    private final OutboxService outbox;
    private final JdbcTemplate jdbc;
    private final jakarta.persistence.EntityManager entityManager;

    public List<TeacherOption> teachers(UserPrincipal p) { access.manage(p); return users.findAcademicTeachers().stream().map(u -> new TeacherOption(u.getId(),u.getFullName())).toList(); }

    public static AppException invalid(String message) { return new AppException(HttpStatus.BAD_REQUEST,"INVALID_ACADEMIC_DATA",message); }
    public static <T> T required(Optional<T> value) { return value.orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND,"NOT_FOUND","Không tìm thấy dữ liệu")); }
    private static void dates(LocalDate start, LocalDate end) {
        if (start == null || end == null || !start.isBefore(end)) throw invalid("Ngày bắt đầu phải trước ngày kết thúc");
    }
    private void event(UserPrincipal p, String action, Object id) {
        audit.record(p.getId().toString(),"USER",action,"ACADEMIC",id.toString(),null,null,null,"SUCCESS");
        outbox.publishEvent(action,"ACADEMIC",id.toString(),"{}");
    }
    public AcademicYearDto yearDto(AcademicYear y) { return new AcademicYearDto(y.getId(),y.getName(),y.getStartDate(),y.getEndDate(),y.isCurrent()); }
    public TermDto termDto(Term t) { return new TermDto(t.getId(),t.getAcademicYear().getId(),t.getName(),t.getTermNumber(),t.getStartDate(),t.getEndDate(),t.isCurrent()); }
    public ClassDto classDto(ClassEntity c) { return new ClassDto(c.getId(),c.getAcademicYear().getId(),c.getName(),c.getGradeLevel(),
            c.getHomeroomTeacher()==null?null:c.getHomeroomTeacher().getId(),c.getHomeroomTeacher()==null?null:c.getHomeroomTeacher().getFullName(),
            c.getRoomNumber(),Math.toIntExact(enrollments.countByClassEntityIdAndStatus(c.getId(),"STUDYING")),c.getSession()); }
    public List<AcademicYearDto> years() { return years.findAll(Sort.by(Sort.Direction.DESC,"startDate")).stream().map(this::yearDto).toList(); }
    @Transactional public AcademicYearDto createYear(CreateAcademicYearRequest r, UserPrincipal p) {
        access.manage(p); dates(r.getStartDate(),r.getEndDate());
        var y=years.saveAndFlush(AcademicYear.builder().name(r.getName().trim()).startDate(r.getStartDate()).endDate(r.getEndDate()).build());
        if (r.isCurrent()) activateYear(y.getId(),p);
        event(p,"ACADEMIC_YEAR_CREATED",y.getId()); return yearDto(y);
    }
    @Transactional public AcademicYearDto updateYear(Long id, UpdateAcademicYearRequest r, UserPrincipal p) {
        access.manage(p); dates(r.getStartDate(),r.getEndDate()); var y=required(years.findById(id));
        if (terms.findByAcademicYearIdOrderByTermNumberAsc(id).stream().anyMatch(t -> t.getStartDate().isBefore(r.getStartDate()) || t.getEndDate().isAfter(r.getEndDate())))
            throw invalid("Khoảng ngày mới không bao gồm các học kỳ hiện có");
        y.setName(r.getName().trim()); y.setStartDate(r.getStartDate()); y.setEndDate(r.getEndDate()); y.setUpdatedAt(Instant.now());
        event(p,"ACADEMIC_YEAR_UPDATED",id); return yearDto(y);
    }
    @Transactional public AcademicYearDto activateYear(Long id, UserPrincipal p) {
        access.manage(p); var y=required(years.findById(id));
        years.deactivateOtherYears(id); years.flush();
        // A current term must always belong to the current year.
        terms.findByIsCurrentTrue().filter(t -> !t.getAcademicYear().getId().equals(id)).ifPresent(t -> t.setCurrent(false));
        y.setCurrent(true); event(p,"ACADEMIC_YEAR_ACTIVATED",id); return yearDto(y);
    }
    public List<TermDto> terms(Long year) { return terms.findByAcademicYearIdOrderByTermNumberAsc(year).stream().map(this::termDto).toList(); }
    @Transactional public TermDto saveTerm(Long yearId, Long id, CreateTermRequest r, UserPrincipal p) {
        access.manage(p); dates(r.getStartDate(),r.getEndDate()); var y=required(years.findById(yearId));
        if (r.getTermNumber()<1 || r.getTermNumber()>2 || r.getStartDate().isBefore(y.getStartDate()) || r.getEndDate().isAfter(y.getEndDate()))
            throw invalid("Học kỳ phải thuộc khoảng ngày của năm học và mang số 1 hoặc 2");
        var t=id==null?Term.builder().academicYear(y).build():required(terms.findById(id));
        if (!t.getAcademicYear().getId().equals(yearId)) throw invalid("Học kỳ không thuộc năm học");
        if (terms.findByAcademicYearIdOrderByTermNumberAsc(yearId).stream().anyMatch(other -> !Objects.equals(other.getId(),id)
                && !r.getEndDate().isBefore(other.getStartDate()) && !r.getStartDate().isAfter(other.getEndDate())))
            throw invalid("Các học kỳ không được chồng lấn ngày");
        t.setName(r.getName().trim()); t.setTermNumber(r.getTermNumber()); t.setStartDate(r.getStartDate()); t.setEndDate(r.getEndDate());
        t.setUpdatedAt(Instant.now()); t=terms.saveAndFlush(t);
        if (r.isCurrent()) activateTerm(t.getId(),p);
        event(p,"TERM_SAVED",t.getId()); return termDto(t);
    }
    @Transactional public TermDto activateTerm(Long id, UserPrincipal p) {
        access.manage(p); var t=required(terms.findById(id));
        if (!t.getAcademicYear().isCurrent()) throw invalid("Cần kích hoạt năm học trước");
        terms.deactivateOtherTerms(id); terms.flush(); t.setCurrent(true);
        event(p,"TERM_ACTIVATED",id); return termDto(t);
    }
    public Page<ClassDto> classes(Long yearId,Integer grade,String q,int page,int size,UserPrincipal p) {
        if (page<1 || size<1 || size>100) throw invalid("Phân trang không hợp lệ");
        // Catalog data only; student rosters use scoped /students.
        return classes.searchClasses(yearId,grade,q,PageRequest.of(page-1,size,Sort.by("name"))).map(this::classDto);
    }
    private User teacher(Long id) {
        var u=required(users.findById(id));
        if (!"ACTIVE".equals(u.getStatus()) || u.getGrants().stream().noneMatch(g -> List.of("teacher","gv_bomon","gv_chunhiem").contains(g.getRole().getId())))
            throw invalid("Phải chọn tài khoản giáo viên đang hoạt động");
        return u;
    }
    @Transactional public ClassDto saveClass(Long id,CreateClassRequest r,UserPrincipal p) {
        access.manage(p); if (r.getGradeLevel()<10 || r.getGradeLevel()>12) throw invalid("Khối phải từ 10 đến 12");
        var y=required(years.findById(r.getAcademicYearId()));
        var c=id==null?ClassEntity.builder().academicYear(y).build():required(classes.findById(id));
        if (!c.getAcademicYear().getId().equals(y.getId())) throw invalid("Không đổi năm học của lớp đang có hồ sơ");
        c.setName(r.getName().trim()); c.setGradeLevel(r.getGradeLevel()); c.setRoomNumber(r.getRoomNumber());
        if (r.getSession() != null && !r.getSession().isBlank()) {
            String normalizedSession = r.getSession().trim().toUpperCase(Locale.ROOT);
            if (!Set.of("MORNING", "AFTERNOON", "BOTH").contains(normalizedSession)) {
                throw invalid("Buổi học chỉ nhận MORNING, AFTERNOON hoặc BOTH");
            }
            c.setSession(normalizedSession);
        } else if (id == null) {
            c.setSession("BOTH");
        }
        c.setHomeroomTeacher(r.getHomeroomTeacherId()==null?null:teacher(r.getHomeroomTeacherId())); c.setUpdatedAt(Instant.now());
        c=classes.save(c); event(p,"CLASS_SAVED",c.getId()); return classDto(c);
    }
    public List<SubjectDto> subjects() { return subjects.findAll(Sort.by("name")).stream().map(this::subjectDto).toList(); }
    private SubjectDto subjectDto(Subject s) { return new SubjectDto(s.getId(),s.getName(),s.getDepartment()==null?null:s.getDepartment().getId(),s.getCredits(),s.getWeeklyPeriods()); }
    @Transactional public SubjectDto createSubject(SubjectInput r,UserPrincipal p) {
        access.manage(p);
        if (subjects.existsById(r.id())) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_SUBJECT", "Mã môn học đã tồn tại: " + r.id());
        }
        return saveSubject(r.id(), r, p);
    }
    @Transactional public SubjectDto saveSubject(String id,SubjectInput r,UserPrincipal p) {
        access.manage(p); if (!id.equals(r.id())) throw invalid("Không được đổi mã môn học");
        var s=subjects.findById(id).orElseGet(() -> Subject.builder().id(id).build());
        s.setName(r.name().trim()); s.setCredits(r.credits()); s.setWeeklyPeriods(r.weeklyPeriods());
        s.setPeriodsPerWeek(r.weeklyPeriods()); s.setPeriodsPerYear(r.weeklyPeriods() * 35);
        s.setDepartment(r.departmentId()==null || r.departmentId().isBlank()?null:required(departments.findById(r.departmentId())));
        subjects.save(s); event(p,"SUBJECT_SAVED",id); return subjectDto(s);
    }
    @Transactional public void deleteYear(Long id, UserPrincipal p) {
        access.manage(p);
        var y = required(years.findById(id));
        if (y.isCurrent()) {
            throw new AppException(HttpStatus.CONFLICT, "ACADEMIC_YEAR_IN_USE", "Không thể xóa năm học đang kích hoạt hiện hành.");
        }
        Long refs = jdbc.queryForObject("""
                SELECT (SELECT COUNT(*) FROM terms WHERE academic_year_id = ?)
                     + (SELECT COUNT(*) FROM classes WHERE academic_year_id = ?)
                     + (SELECT COUNT(*) FROM enrollments WHERE academic_year_id = ?)
                     + (SELECT COUNT(*) FROM teaching_assignments WHERE academic_year_id = ?)
                     + (SELECT COUNT(*) FROM subject_combinations WHERE academic_year_id = ?)
                """, Long.class, id, id, id, id, id);
        if (refs != null && refs > 0) {
            throw new AppException(HttpStatus.CONFLICT, "ACADEMIC_YEAR_IN_USE", "Không thể xóa năm học đang có dữ liệu học kỳ, lớp học hoặc hồ sơ học vụ.");
        }
        years.delete(y); years.flush(); event(p, "ACADEMIC_YEAR_DELETED", id);
    }
    @Transactional public void deleteTerm(Long yearId, Long id, UserPrincipal p) {
        access.manage(p);
        var t = required(terms.findById(id));
        if (!t.getAcademicYear().getId().equals(yearId)) throw invalid("Học kỳ không thuộc năm học");
        if (t.isCurrent()) {
            throw new AppException(HttpStatus.CONFLICT, "TERM_IN_USE", "Không thể xóa học kỳ đang kích hoạt hiện hành.");
        }
        Long refs = jdbc.queryForObject("""
                SELECT (SELECT COUNT(*) FROM teaching_assignments WHERE term_id = ?)
                     + (SELECT COUNT(*) FROM assessments WHERE term_id = ?)
                     + (SELECT COUNT(*) FROM gradebooks WHERE term_id = ?)
                     + (SELECT COUNT(*) FROM timetable_versions WHERE term_id = ?)
                     + (SELECT COUNT(*) FROM student_term_results WHERE term_id = ?)
                """, Long.class, id, id, id, id, id);
        if (refs != null && refs > 0) {
            throw new AppException(HttpStatus.CONFLICT, "TERM_IN_USE", "Không thể xóa học kỳ đang có dữ liệu phân công, điểm số hoặc thời khóa biểu.");
        }
        terms.delete(t); terms.flush(); event(p, "TERM_DELETED", id);
    }
    @Transactional public void deleteClass(Long id, UserPrincipal p) {
        access.manage(p);
        var c = required(classes.findById(id));
        Long refs = jdbc.queryForObject("""
                SELECT (SELECT COUNT(*) FROM enrollments WHERE class_id = ?)
                     + (SELECT COUNT(*) FROM teaching_assignments WHERE class_id = ?)
                     + (SELECT COUNT(*) FROM attendance_sessions WHERE class_id = ?)
                     + (SELECT COUNT(*) FROM gradebooks WHERE class_id = ?)
                     + (SELECT COUNT(*) FROM timetable_entries WHERE class_id = ?)
                     + (SELECT COUNT(*) FROM youth_branches WHERE class_id = ?)
                """, Long.class, id, id, id, id, id, id);
        if (refs != null && refs > 0) {
            throw new AppException(HttpStatus.CONFLICT, "CLASS_IN_USE", "Không thể xóa lớp học đang có học sinh hoặc dữ liệu giảng dạy.");
        }
        classes.delete(c); classes.flush(); event(p, "CLASS_DELETED", id);
    }
    @Transactional public void deleteSubject(String id, UserPrincipal p) {
        access.manage(p);
        var s = required(subjects.findById(id));
        Long refs = jdbc.queryForObject("""
                SELECT (SELECT COUNT(*) FROM teaching_assignments WHERE subject_id = ?)
                     + (SELECT COUNT(*) FROM subject_combination_items WHERE subject_id = ?)
                     + (SELECT COUNT(*) FROM subject_combination_study_topics WHERE subject_id = ?)
                     + (SELECT COUNT(*) FROM assessments WHERE subject_id = ?)
                     + (SELECT COUNT(*) FROM gradebooks WHERE subject_id = ?)
                     + (SELECT COUNT(*) FROM timetable_entries WHERE subject_id = ?)
                     + (SELECT COUNT(*) FROM qb_questions WHERE subject_id = ?)
                     + (SELECT COUNT(*) FROM qb_exams WHERE subject_id = ?)
                """, Long.class, id, id, id, id, id, id, id, id);
        if (refs != null && refs > 0) {
            throw new AppException(HttpStatus.CONFLICT, "SUBJECT_IN_USE", "Không thể xóa môn học đang được sử dụng trong chương trình hoặc dữ liệu điểm/đề.");
        }
        subjects.delete(s); subjects.flush(); event(p, "SUBJECT_DELETED", id);
    }
    public List<AssignmentDto> assignments(Long yearId,Long termId,Long classId,Long teacherId,UserPrincipal p) {
        var allowed=access.readableClasses(p,yearId);
        return assignments.findAll().stream().filter(a -> (access.schoolReader(p) || a.getTeacher().getId().equals(p.getId()) || allowed.contains(a.getClassEntity().getId()))
            && (yearId==null || yearId.equals(a.getAcademicYear().getId())) && (termId==null || a.getTerm()==null || termId.equals(a.getTerm().getId()))
            && (classId==null || classId.equals(a.getClassEntity().getId())) && (teacherId==null || teacherId.equals(a.getTeacher().getId())))
            .map(this::assignmentDto).toList();
    }
    private AssignmentDto assignmentDto(TeachingAssignment a) { return new AssignmentDto(a.getId(),a.getAcademicYear().getId(),a.getTerm()==null?null:a.getTerm().getId(),
            a.getClassEntity().getId(),a.getClassEntity().getName(),a.getSubject().getId(),a.getSubject().getName(),a.getTeacher().getId(),a.getTeacher().getFullName()); }
    @Transactional public AssignmentDto createAssignment(AssignmentInput r,UserPrincipal p) {
        access.manage(p); var c=required(classes.findById(r.classId())); var t=r.termId()==null?null:required(terms.findById(r.termId()));
        if (!c.getAcademicYear().getId().equals(r.academicYearId()) || (t!=null && !t.getAcademicYear().getId().equals(r.academicYearId())))
            throw invalid("Lớp và học kỳ phải cùng năm học");
        if (assignments.findByClassEntityId(c.getId()).stream().anyMatch(a -> a.getSubject().getId().equals(r.subjectId())
            && (t==null || a.getTerm()==null || a.getTerm().getId().equals(t.getId())))) throw invalid("Lớp đã có phân công môn học trong kỳ này");
        var a=assignments.save(TeachingAssignment.builder().academicYear(c.getAcademicYear()).term(t).classEntity(c)
            .subject(required(subjects.findById(r.subjectId()))).teacher(teacher(r.teacherId())).build());
        event(p,"TEACHING_ASSIGNED",a.getId()); return assignmentDto(a);
    }
    @Transactional public void deleteAssignment(Long id,UserPrincipal p) {
        access.manage(p);
        var a = required(assignments.findById(id));
        Long classId = a.getClassEntity().getId();
        String subjectId = a.getSubject().getId();
        Long yearId = a.getAcademicYear().getId();
        Long termId = a.getTerm() == null ? null : a.getTerm().getId();

        Long timetableRefs = jdbc.queryForObject("""
                SELECT count(*)
                FROM timetable_entries te
                JOIN timetable_versions tv ON tv.id = te.version_id
                JOIN terms t ON t.id = tv.term_id
                WHERE te.class_id = ?
                  AND te.subject_id = ?
                  AND t.academic_year_id = ?
                  AND (?::bigint IS NULL OR tv.term_id = ?::bigint)
                  AND tv.status <> 'ARCHIVED'
                """, Long.class, classId, subjectId, yearId, termId, termId);
        Long gradeRefs = jdbc.queryForObject("""
                SELECT (SELECT count(*) FROM scores sc
                        JOIN assessments asmt ON asmt.id = sc.assessment_id
                        JOIN terms t ON t.id = asmt.term_id
                        WHERE asmt.class_id = ? AND asmt.subject_id = ? AND t.academic_year_id = ?
                          AND (?::bigint IS NULL OR asmt.term_id = ?::bigint))
                     + (SELECT count(*) FROM gradebooks gb
                        JOIN terms t ON t.id = gb.term_id
                        WHERE gb.class_id = ? AND gb.subject_id = ? AND t.academic_year_id = ?
                          AND (?::bigint IS NULL OR gb.term_id = ?::bigint)
                          AND gb.status <> 'OPEN')
                """, Long.class,
                classId, subjectId, yearId, termId, termId,
                classId, subjectId, yearId, termId, termId);
        if ((timetableRefs != null && timetableRefs > 0) || (gradeRefs != null && gradeRefs > 0)) {
            throw new AppException(HttpStatus.CONFLICT, "ASSIGNMENT_IN_USE",
                    "Không thể xóa phân công giảng dạy đang có tiết trong thời khóa biểu hoặc dữ liệu điểm số.");
        }

        jdbc.update("""
                DELETE FROM timetable_requirements
                WHERE class_id = ? AND subject_id = ?
                  AND term_id IN (SELECT id FROM terms WHERE academic_year_id = ? AND (?::bigint IS NULL OR id = ?::bigint))
                """, classId, subjectId, yearId, termId, termId);
        assignments.delete(a);
        assignments.flush();
        event(p,"TEACHING_UNASSIGNED",id);
    }

    public Page<StudentDto> students(Long yearId,Long classId,Integer grade,String status,String q,int page,int size,UserPrincipal p) {
        if (page<1 || size<1 || size>100) throw invalid("Phân trang không hợp lệ");
        if (!access.role(p,"principal","giao_vu","gv_chunhiem","gv_bomon","teacher","student","guardian")) AcademicAccess.denied();
        var visibleClasses=access.readableClasses(p,yearId); var personal=access.personalStudents(p); boolean all=access.schoolReader(p);
        Specification<Student> spec=(root,query,cb) -> {
            List<Predicate> predicates=new ArrayList<>();
            if (q!=null && !q.isBlank()) { String pattern="%"+q.trim().toLowerCase(Locale.ROOT).replace("\\","\\\\").replace("%","\\%").replace("_","\\_")+"%";
                predicates.add(cb.or(cb.like(cb.lower(root.get("studentCode")),pattern,'\\'),cb.like(cb.lower(root.get("user").get("fullName")),pattern,'\\'))); }
            var e=query.subquery(Long.class); var er=e.from(Enrollment.class);
            List<Predicate> ep=new ArrayList<>(); ep.add(cb.equal(er.get("student").get("id"),root.get("id")));
            if(yearId!=null) ep.add(cb.equal(er.get("academicYear").get("id"),yearId));
            if(classId!=null) ep.add(cb.equal(er.get("classEntity").get("id"),classId));
            if(grade!=null) ep.add(cb.equal(er.get("classEntity").get("gradeLevel"),grade));
            if(status!=null && !status.isBlank()) ep.add(cb.equal(er.get("status"),status));
            if (!all) {
                Predicate own=personal.isEmpty()?cb.disjunction():root.get("id").in(personal);
                // Scope the same enrollment row as the requested year/class.
                ep.add(cb.or(own,visibleClasses.isEmpty()?cb.disjunction():cb.and(er.get("classEntity").get("id").in(visibleClasses),cb.equal(er.get("status"),"STUDYING"))));
                if(yearId==null && classId==null && grade==null && (status==null || status.isBlank())) {
                    e.select(er.get("id")).where(ep.toArray(Predicate[]::new)); predicates.add(cb.or(own,cb.exists(e)));
                } else { e.select(er.get("id")).where(ep.toArray(Predicate[]::new)); predicates.add(cb.exists(e)); }
            } else if(yearId!=null || classId!=null || grade!=null || (status!=null && !status.isBlank())) {
                e.select(er.get("id")).where(ep.toArray(Predicate[]::new)); predicates.add(cb.exists(e));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return students.findAll(spec,PageRequest.of(page-1,size,Sort.by("studentCode"))).map(s -> studentDto(s,yearId));
    }
    public StudentDto student(Long id,Long year,UserPrincipal p) {
        Long effectiveYear=year;
        if(effectiveYear==null && !access.schoolReader(p) && !access.personalStudents(p).contains(id)) {
            effectiveYear=required(years.findByIsCurrentTrue()).getId();
        }
        access.readStudent(p,id,effectiveYear); return studentDto(required(students.findById(id)),effectiveYear);
    }
    public StudentDto studentDto(Student s,Long year) {
        var e=s.getEnrollments().stream().filter(x -> year==null || year.equals(x.getAcademicYear().getId()))
            .max(Comparator.comparing(x -> x.getAcademicYear().getStartDate())).orElse(null);
        return new StudentDto(s.getId(),s.getUser().getId(),s.getStudentCode(),s.getUser().getFullName(),s.getDateOfBirth(),s.getGender(),s.getEthnicity(),s.getBirthPlace(),s.getAddress(),
            s.getEnrollmentYear(),s.getIdentityNumber(),e==null?null:e.getAcademicYear().getId(),e==null?null:e.getClassEntity().getId(),e==null?null:e.getClassEntity().getName(),e==null?"STUDYING":e.getStatus());
    }
    @Transactional public StudentDto createStudent(StudentInput r,UserPrincipal p) {
        access.manage(p);
        if (students.existsByStudentCode(r.studentCode()) || users.existsByUsername(r.studentCode())) throw invalid("Mã học sinh đã tồn tại");
        if ((r.classId()==null)!=(r.academicYearId()==null)) throw invalid("Cần cung cấp cả lớp và năm học");
        var u=User.builder().username(r.studentCode()).email(r.email()==null || r.email().isBlank()?r.studentCode().toLowerCase(Locale.ROOT)+"@students.invalid":r.email().trim().toLowerCase(Locale.ROOT))
            .fullName(r.fullName().trim()).passwordHash(passwords.encode(UUID.randomUUID().toString())).mustChangePassword(true).build();
        u.getGrants().add(UserRoleScope.builder().user(u).role(required(roles.findById("student"))).scopeType("GLOBAL").scopeId("*").build());
        users.saveAndFlush(u);
        var s=Student.builder().user(u).studentCode(r.studentCode()).dateOfBirth(r.dateOfBirth()).gender(r.gender()).ethnicity(r.ethnicity()==null||r.ethnicity().isBlank()?"Kinh":r.ethnicity())
            .birthPlace(r.birthPlace()).address(r.address()).enrollmentYear(r.enrollmentYear()).identityNumber(blankNull(r.identityNumber())).build();
        students.saveAndFlush(s);
        if (r.classId()!=null) { var e=enroll(s,new EnrollmentInput(r.academicYearId(),r.classId(),"STUDYING"),p.getId()); s.getEnrollments().add(e); }
        event(p,"STUDENT_CREATED",s.getId()); return studentDto(s,r.academicYearId());
    }
    static String blankNull(String s) { return s==null||s.isBlank()?null:s.trim(); }
    @Transactional public StudentDto updateStudent(Long id,StudentUpdate r,UserPrincipal p) {
        access.manage(p); var s=required(students.findForUpdate(id)); s.getUser().setFullName(r.fullName().trim());
        s.setDateOfBirth(r.dateOfBirth()); s.setGender(r.gender()); s.setEthnicity(r.ethnicity()==null?"Kinh":r.ethnicity()); s.setBirthPlace(r.birthPlace());
        s.setAddress(r.address()); s.setIdentityNumber(blankNull(r.identityNumber())); s.setUpdatedAt(Instant.now()); event(p,"STUDENT_UPDATED",id); return studentDto(s,null);
    }
    private static final Set<String> HISTORY_STATUSES = Set.of("STUDYING","RESERVED","TRANSFERRED_OUT","DROPPED","GRADUATED");
    private static String normalizeHistoryStatus(String raw) {
        if (raw == null) return null;
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if ("TRANSFERRED".equals(up)) return "TRANSFERRED_OUT";
        return HISTORY_STATUSES.contains(up) ? up : null;
    }
    private Enrollment enroll(Student s,EnrollmentInput r,Long actorId) {
        var c=required(classes.findById(r.classId()));
        if(!c.getAcademicYear().getId().equals(r.academicYearId())) throw invalid("Lớp không thuộc năm học được chọn");
        var existingOpt=enrollments.findByStudentIdAndAcademicYearId(s.getId(),r.academicYearId());
        Long oldClassId=existingOpt.map(x -> x.getClassEntity().getId()).orElse(null);
        String oldStatus=existingOpt.map(Enrollment::getStatus).orElse(null);
        if (existingOpt.isPresent() && !Objects.equals(oldClassId, c.getId())
                && existingOpt.get().getClassEntity().getGradeLevel() != c.getGradeLevel()) {
            throw invalid("Không thể chuyển lớp khác khối trong cùng một năm học");
        }
        var e=existingOpt.orElseGet(() -> Enrollment.builder().student(s).academicYear(c.getAcademicYear()).build());
        e.setClassEntity(c); e.setStatus(r.status()); e.setUpdatedAt(Instant.now());
        var saved=enrollments.saveAndFlush(e);

        if (oldClassId != null && !Objects.equals(oldClassId, c.getId())) {
            migrateStudentClassAcademicData(s.getId(), r.academicYearId(), oldClassId, c.getId());
        }
        String histTo = normalizeHistoryStatus(r.status());
        String histFrom = normalizeHistoryStatus(oldStatus);
        if (histTo != null && (existingOpt.isEmpty() || !Objects.equals(oldClassId, c.getId()) || !Objects.equals(oldStatus, r.status()))) {
            String reason = existingOpt.isEmpty() ? "Xếp lớp năm học"
                    : (!Objects.equals(oldClassId, c.getId()) ? "Chuyển lớp giữa kỳ trong năm học" : "Cập nhật trạng thái học vụ");
            jdbc.update("""
                    INSERT INTO student_status_history (student_id, from_status, to_status, from_class_id, to_class_id, effective_date, reason, actor_id)
                    VALUES (?, ?, ?, ?, ?, CURRENT_DATE, ?, (SELECT id FROM users WHERE id = ?))
                    """, s.getId(), histFrom, histTo, oldClassId, c.getId(), reason, actorId);
            jdbc.update("UPDATE students SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", histTo, s.getId());
        }
        return saved;
    }
    private void migrateStudentClassAcademicData(Long studentId, Long academicYearId, Long oldClassId, Long newClassId) {
        // 1. Chuyển class_id của tổng hợp học kỳ và cả năm sang lớp mới để GVCN lớp mới nhập tiếp hạnh kiểm / nhận xét
        jdbc.update("""
                UPDATE student_term_results
                SET class_id = ?
                WHERE student_id = ? AND term_id IN (SELECT id FROM terms WHERE academic_year_id = ?)
                """, newClassId, studentId, academicYearId);
        jdbc.update("""
                UPDATE student_year_results
                SET class_id = ?
                WHERE student_id = ? AND academic_year_id = ?
                """, newClassId, studentId, academicYearId);

        // 2. Bảo toàn điểm thành phần của các môn chung giữa lớp cũ và lớp mới (khởi tạo cột tương ứng ở lớp mới nếu chưa có)
        List<Map<String, Object>> oldScores = jdbc.queryForList("""
                SELECT sc.id AS score_id, a.term_id, a.subject_id, a.title, a.assessment_type, a.legacy_assessment_type,
                       a.ordinal, a.scheduled_date, a.is_published
                FROM scores sc
                JOIN assessments a ON a.id = sc.assessment_id
                JOIN terms t ON t.id = a.term_id
                WHERE sc.student_id = ? AND a.class_id = ? AND t.academic_year_id = ?
                  AND (
                      EXISTS (SELECT 1 FROM teaching_assignments ta WHERE ta.class_id = ? AND ta.subject_id = a.subject_id AND (ta.term_id = a.term_id OR ta.term_id IS NULL))
                      OR EXISTS (SELECT 1 FROM assessments na WHERE na.class_id = ? AND na.term_id = a.term_id AND na.subject_id = a.subject_id)
                      OR EXISTS (SELECT 1 FROM subjects sb WHERE sb.id = a.subject_id AND sb.is_compulsory = TRUE)
                  )
                ORDER BY sc.id ASC
                """, studentId, oldClassId, academicYearId, newClassId, newClassId);

        for (Map<String, Object> row : oldScores) {
            long scoreId = ((Number) row.get("score_id")).longValue();
            long termId = ((Number) row.get("term_id")).longValue();
            String subjectId = String.valueOf(row.get("subject_id"));
            String aType = String.valueOf(row.get("assessment_type"));
            short ordinal = ((Number) row.get("ordinal")).shortValue();

            jdbc.update("""
                    INSERT INTO gradebooks (class_id, term_id, subject_id, status, version)
                    VALUES (?, ?, ?, 'OPEN', 0)
                    ON CONFLICT (class_id, term_id, subject_id) DO NOTHING
                    """, newClassId, termId, subjectId);

            List<Long> targetIds = jdbc.queryForList("""
                    SELECT id FROM assessments
                    WHERE class_id = ? AND term_id = ? AND subject_id = ? AND assessment_type = ? AND ordinal = ?
                    ORDER BY id ASC LIMIT 1
                    """, Long.class, newClassId, termId, subjectId, aType, ordinal);
            Long targetAssessmentId;
            if (!targetIds.isEmpty()) {
                targetAssessmentId = targetIds.getFirst();
            } else {
                targetAssessmentId = jdbc.queryForObject("""
                        INSERT INTO assessments (class_id, term_id, subject_id, title, assessment_type, legacy_assessment_type, ordinal, scheduled_date, is_published)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, FALSE)
                        RETURNING id
                        """, Long.class, newClassId, termId, subjectId,
                        String.valueOf(row.get("title")), aType, row.get("legacy_assessment_type"),
                        ordinal, row.get("scheduled_date"));
            }

            Integer conflictInNew = jdbc.queryForObject("""
                    SELECT count(*) FROM scores s2
                    WHERE s2.assessment_id = ? AND s2.student_id = ?
                      AND s2.attempt = (SELECT attempt FROM scores WHERE id = ?)
                    """, Integer.class, targetAssessmentId, studentId, scoreId);
            if (conflictInNew == null || conflictInNew == 0) {
                jdbc.update("UPDATE scores SET assessment_id = ?, version = version + 1 WHERE id = ?", targetAssessmentId, scoreId);
            }
        }
        entityManager.flush();
        entityManager.clear();
    }
    @Transactional public EnrollmentDto enrollStudent(Long id,EnrollmentInput r,UserPrincipal p) {
        access.manage(p); var student=required(students.findForUpdate(id));
        String before=enrollments.findByStudentIdAndAcademicYearId(id,r.academicYearId()).map(AcademicService::enrollmentSnapshot).orElse("null");
        var e=enroll(student,r,p.getId());
        audit.record(p.getId().toString(),"USER","STUDENT_ENROLLED","ACADEMIC",id.toString(),null,null,
            "{\"before\":"+before+",\"after\":"+enrollmentSnapshot(e)+"}","SUCCESS");
        outbox.publishEvent("STUDENT_ENROLLED","ACADEMIC",id.toString(),"{}");
        return new EnrollmentDto(e.getId(),id,r.academicYearId(),r.classId(),e.getStatus(),e.getEnrollDate());
    }
    private static String enrollmentSnapshot(Enrollment e) {
        return "{\"academicYearId\":"+e.getAcademicYear().getId()+",\"classId\":"+e.getClassEntity().getId()+",\"status\":\""+e.getStatus()+"\"}";
    }
    private GuardianLinkDto linkDto(GuardianStudentLink l, boolean revealStudent) {
        // A pending claim is not evidence of parentage for self-view. Do not reveal a child's name/code.
        var s = revealStudent ? students.findById(l.getStudent().getId()).orElse(null) : null;
        Long classId = null;
        String className = null;
        if (s != null) {
            var cur = s.getEnrollments().stream()
                    .filter(e -> "STUDYING".equals(e.getStatus()))
                    .max(Comparator.comparing(e -> e.getAcademicYear().getStartDate()))
                    .orElse(null);
            if (cur != null) {
                classId = cur.getClassEntity().getId();
                className = cur.getClassEntity().getName();
            }
        }
        String gPhone = l.getGuardian().getUser().getPhone();
        String normPhone = vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.normalize(gPhone);
        boolean inFamily = false;
        if (normPhone != null) {
            List<String> famPhones = jdbc.queryForList(
                    "SELECT phone FROM student_family_members WHERE student_id = ? AND phone IS NOT NULL",
                    String.class, l.getStudent().getId());
            for (String fp : famPhones) {
                if (normPhone.equals(vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.normalize(fp))) {
                    inFamily = true;
                    break;
                }
            }
        }
        return new GuardianLinkDto(
                l.getId(),
                l.getGuardian().getId(),
                l.getGuardian().getUser().getId(),
                l.getGuardian().getUser().getFullName(),
                gPhone,
                l.getGuardian().getUser().getEmail(),
                l.getStudent().getId(),
                s == null ? null : s.getStudentCode(),
                s == null ? null : s.getUser().getFullName(),
                classId,
                className,
                l.getRelationship(),
                l.getStatus(),
                l.getSource(),
                inFamily,
                l.getVerifiedBy(),
                l.getVerifiedAt(),
                l.getVerificationNotes(),
                l.getCreatedAt()
        );
    }

    @Transactional
    public GuardianLinkDto requestLink(LinkRequest r, UserPrincipal p) {
        if (!access.role(p, "guardian")) AcademicAccess.denied();
        var guardian = required(guardians.findByUserId(p.getId()));
        var student = students.findByStudentCode(r.studentCode().trim())
                .filter(s -> r.studentDateOfBirth().equals(s.getDateOfBirth()))
                .orElseThrow(() -> new AppException(HttpStatus.BAD_REQUEST, "INVALID_STUDENT_VERIFICATION",
                        "Thông tin mã học sinh và ngày sinh không khớp hồ sơ nhà trường."));
        if (links.findByGuardianIdAndStudentId(guardian.getId(), student.getId()).isPresent()) {
            throw invalid("Đã có yêu cầu liên kết với học sinh này");
        }
        String normPhone = vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.normalize(guardian.getUser().getPhone());
        boolean inFamily = false;
        if (normPhone != null) {
            List<String> famPhones = jdbc.queryForList(
                    "SELECT phone FROM student_family_members WHERE student_id = ? AND phone IS NOT NULL",
                    String.class, student.getId());
            for (String fp : famPhones) {
                if (normPhone.equals(vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer.normalize(fp))) {
                    inFamily = true;
                    break;
                }
            }
        }
        var l = GuardianStudentLink.builder()
                .guardian(guardian)
                .student(student.getUser())
                .relationship(r.relationship())
                .status(inFamily ? "VERIFIED" : "PENDING")
                .source(inFamily ? "AUTO_FAMILY_RECORD" : "PHONE_REGISTRATION")
                .verifiedAt(inFamily ? Instant.now() : null)
                .verificationNotes(inFamily ? "Tự động xác minh khớp SĐT hồ sơ gia đình" : null)
                .build();
        l = links.save(l);
        if (inFamily) {
            jdbc.update("UPDATE student_family_members SET guardian_user_id = ? WHERE student_id = ? AND phone = ?",
                    guardian.getUser().getId(), student.getId(), normPhone);
        }
        event(p, inFamily ? "GUARDIAN_LINK_AUTO_VERIFIED" : "GUARDIAN_LINK_REQUESTED", l.getId());
        return linkDto(l, inFamily);
    }

    public List<GuardianLinkDto> myLinks(UserPrincipal p) {
        if (!access.role(p, "guardian")) AcademicAccess.denied();
        var g = required(guardians.findByUserId(p.getId()));
        return links.findByGuardianId(g.getId()).stream().map(l -> linkDto(l, "VERIFIED".equals(l.getStatus()))).toList();
    }

    public List<GuardianLinkDto> pendingLinks(String status, Long classId, UserPrincipal p) {
        boolean isSchoolManager = access.schoolReader(p);
        Set<Long> homeroomClasses = Set.of();
        if (!isSchoolManager) {
            homeroomClasses = homeroomClassIds(p);
            if (homeroomClasses.isEmpty()) {
                AcademicAccess.denied();
            }
            if (classId != null && !homeroomClasses.contains(classId)) {
                AcademicAccess.denied();
            }
        }
        List<GuardianStudentLink> raw = (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status))
                ? links.findAll(Sort.by(Sort.Direction.DESC, "createdAt"))
                : links.findByStatus(status.trim().toUpperCase(Locale.ROOT));

        Set<Long> allowedHomerooms = homeroomClasses;
        return raw.stream()
                .map(l -> linkDto(l, true))
                .filter(dto -> classId == null || classId.equals(dto.classId()))
                .filter(dto -> isSchoolManager || (dto.classId() != null && allowedHomerooms.contains(dto.classId())))
                .toList();
    }

    @Transactional
    public GuardianLinkDto decideLink(LinkDecision r, UserPrincipal p) {
        var l = required(links.findForUpdate(r.linkId()));
        if (!access.schoolReader(p)) {
            Set<Long> ownClasses = homeroomClassIds(p);
            Long studentCurrentClassId = findStudentCurrentClassId(l.getStudent().getId());
            if (studentCurrentClassId == null || !ownClasses.contains(studentCurrentClassId)) {
                AcademicAccess.denied();
            }
        }
        if (l.getGuardian().getUser().getId().equals(p.getId())) {
            throw invalid("Người xác minh phải độc lập với người yêu cầu");
        }
        if (!"PENDING".equals(l.getStatus()) && !("VERIFIED".equals(l.getStatus()) && "REJECTED".equals(r.status()))) {
            throw invalid("Liên kết không còn chờ duyệt");
        }
        l.setStatus(r.status());
        l.setVerifiedBy(p.getId());
        l.setVerifiedAt(Instant.now());
        l.setVerificationNotes(r.verificationNotes().trim());

        if ("VERIFIED".equals(r.status())) {
            Long guardianUserId = l.getGuardian().getUser().getId();
            String gPhone = vn.edu.thptphanvanhon.backend.modules.account.PhoneNormalizer
                    .normalize(l.getGuardian().getUser().getPhone());
            String gName = l.getGuardian().getUser().getFullName();
            String gEmail = l.getGuardian().getUser().getEmail();
            Integer existingFm = gPhone == null ? 0 : jdbc.queryForObject(
                    "SELECT count(*) FROM student_family_members WHERE student_id = ? AND phone = ?",
                    Integer.class, l.getStudent().getId(), gPhone);
            if (existingFm != null && existingFm > 0) {
                jdbc.update("UPDATE student_family_members SET guardian_user_id = ? WHERE student_id = ? AND phone = ?",
                        guardianUserId, l.getStudent().getId(), gPhone);
            } else {
                String fmRel = Set.of("FATHER", "MOTHER", "GUARDIAN", "OTHER").contains(l.getRelationship())
                        ? l.getRelationship() : "GUARDIAN";
                jdbc.update("""
                        INSERT INTO student_family_members(student_id, relation, full_name, phone, email, is_primary_contact, guardian_user_id)
                        VALUES (?, ?, ?, ?, ?, FALSE, ?)
                        """, l.getStudent().getId(), fmRel, gName, gPhone, gEmail, guardianUserId);
            }
        } else if ("REJECTED".equals(r.status())) {
            jdbc.update("UPDATE student_family_members SET guardian_user_id = NULL WHERE student_id = ? AND guardian_user_id = ?",
                    l.getStudent().getId(), l.getGuardian().getUser().getId());
        }

        event(p, "GUARDIAN_LINK_" + r.status(), l.getId());
        return linkDto(l, true);
    }

    private Set<Long> homeroomClassIds(UserPrincipal p) {
        Set<Long> ids = new HashSet<>();
        for (var c : classes.findByHomeroomTeacherId(p.getId())) {
            if (access.homeroom(p, c.getId())) {
                ids.add(c.getId());
            }
        }
        return ids;
    }

    private Long findStudentCurrentClassId(Long studentId) {
        List<Long> ids = jdbc.queryForList("""
                SELECT e.class_id
                FROM enrollments e
                JOIN academic_years ay ON ay.id = e.academic_year_id
                WHERE e.student_id = ? AND e.status = 'STUDYING'
                ORDER BY ay.is_current DESC, ay.start_date DESC
                LIMIT 1
                """, Long.class, studentId);
        return ids.isEmpty() ? null : ids.getFirst();
    }
}
