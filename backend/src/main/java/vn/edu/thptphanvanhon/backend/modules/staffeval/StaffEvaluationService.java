package vn.edu.thptphanvanhon.backend.modules.staffeval;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static vn.edu.thptphanvanhon.backend.modules.staffeval.StaffEvaluationRules.*;

@Service
@Transactional(readOnly=true)
@RequiredArgsConstructor
class StaffEvaluationService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final AcademicAccess access;
    private static final int TARGET=120;
    private static final String ROWS="""
            SELECT y.id AS year_id,p.user_id,u.full_name,d.name AS department_name,
                coalesce(e.framework,CASE WHEN y.start_date<'2026-08-01' THEN 'TT20_2018' ELSE 'TT30_2026' END) AS framework,
                coalesce(e.professional_rank,p.professional_rank) AS rank,
                CASE WHEN e.reviewed_at IS NOT NULL THEN 'REVIEWED' WHEN e.teacher_id IS NOT NULL THEN 'SUBMITTED'
                     ELSE 'NOT_STARTED' END AS state,e.final_level,coalesce(e.version,0) AS version,
                p.position,e.self_ratings::text AS self_ratings,e.principal_ratings::text AS review_ratings,e.self_note,e.principal_note,
                coalesce(t.periods,0) AS periods
            FROM academic_years y CROSS JOIN staff_profiles p JOIN users u ON u.id=p.user_id
            LEFT JOIN departments d ON d.id=p.department_id
            LEFT JOIN staff_evaluations e ON e.academic_year_id=y.id AND e.teacher_id=p.user_id
            LEFT JOIN LATERAL (SELECT sum(periods)::int AS periods FROM staff_training_entries
                WHERE academic_year_id=y.id AND teacher_id=p.user_id) t ON true
            WHERE y.id=? AND (p.main_subject_id IS NOT NULL OR p.position='HIEU_TRUONG') AND p.position<>'NHAN_VIEN' AND u.status='ACTIVE'
                AND (p.joined_school_at IS NULL OR p.joined_school_at<=y.end_date)
                AND (CAST(? AS bigint) IS NULL OR p.user_id=?)
            """;

    record Row(long yearId,long teacherId,String teacherName,String departmentName,String framework,String frameworkLabel,
               String rank,String rankLabel,String status,String statusLabel,String level,String levelLabel,
               int trainingPeriods,int targetPeriods,long version,boolean externalReviewRequired,String reviewAuthorityLabel) {}
    record Rating(String criterionCode,Level level) {}
    record ReviewInput(Long version,List<Rating> ratings,String note) {}
    record TrainingInput(String program,String title,LocalDate completedOn,int periods,String evidenceName) {}
    record Training(long id,String program,String programLabel,String title,LocalDate completedOn,int periods,String evidenceName) {}
    record CriterionView(String code,String label,String group,String groupLabel,Level selfLevel,Level reviewLevel,String selfLevelLabel,String reviewLevelLabel) {}
    record Detail(Row evaluation,List<CriterionView> criteria,String selfNote,String reviewNote,List<Training> training) {}
    record Summary(int teachers,long submitted,long reviewed,long onTrainingTarget) {}
    record Page(List<Row> items,Summary summary) {}
    record Paged(Page body,PageMeta meta) {}
    private record Record(Row row,String self,String review,String selfNote,String reviewNote) {}
    private record Year(long id,LocalDate start,LocalDate end) {}

    Paged list(Long yearId,String status,int page,int size,UserPrincipal actor) {
        if (!principal(actor) && !teacher(actor)) AcademicAccess.denied();
        if (page<1 || size<1 || size>100 || status!=null && !List.of("NOT_STARTED","SUBMITTED","REVIEWED").contains(status)) {
            throw invalid("Bộ lọc hoặc phân trang không hợp lệ.");
        }
        long year=year(yearId).id();
        Long scope=principal(actor)?null:actor.getId();
        var all=jdbc.query(ROWS+" ORDER BY u.full_name,p.user_id",this::map,year,scope,scope).stream()
                .map(Record::row).filter(r -> status==null || status.equals(r.status())).toList();
        var items=all.stream().skip((long)(page-1)*size).limit(size).toList();
        var summary=new Summary((int)all.stream().filter(r->!r.externalReviewRequired()).count(),all.stream().filter(r->"SUBMITTED".equals(r.status())).count(),
                all.stream().filter(r->"REVIEWED".equals(r.status())).count(),
                all.stream().filter(r->!r.externalReviewRequired() && r.trainingPeriods()>=TARGET).count());
        return new Paged(new Page(items,summary),new PageMeta(page,size,all.size(),Math.ceilDiv(all.size(),size)));
    }

    Detail detail(long yearId,long teacherId,UserPrincipal actor) {
        if (!principal(actor) && !(teacher(actor) && actor.getId()==teacherId)) AcademicAccess.denied();
        var evaluation=record(yearId,teacherId);
        Row r=evaluation.row();
        var self=decode(evaluation.self());
        var review=decode(evaluation.review());
        var criteria=criteria(r.framework(),r.rank()).stream().map(c -> new CriterionView(c.code(),c.label(),c.group(),
                c.groupLabel(),self.get(c.code()),review.get(c.code()),levelLabel(self.get(c.code())),levelLabel(review.get(c.code())))).toList();
        var training=jdbc.query("""
                SELECT id,program,title,completed_on,periods,evidence_name FROM staff_training_entries
                WHERE academic_year_id=? AND teacher_id=? ORDER BY completed_on DESC,id DESC
                """,(s,n)->new Training(s.getLong(1),s.getString(2),programLabel(s.getString(2)),s.getString(3),
                s.getObject(4,LocalDate.class),s.getInt(5),s.getString(6)),yearId,teacherId);
        return new Detail(r,criteria,evaluation.selfNote(),evaluation.reviewNote(),training);
    }

    @Transactional
    Row self(long year,long teacher,ReviewInput input,UserPrincipal actor) {
        if (!teacher(actor) || actor.getId()!=teacher) AcademicAccess.denied();
        Row row=locked(year,teacher,input.version());
        var values=ratings(row,input);
        String note=optional(input.note(),1500);
        jdbc.update("""
                INSERT INTO staff_evaluations(academic_year_id,teacher_id,framework,professional_rank,self_ratings,self_note)
                VALUES (?,?,?,?,CAST(? AS jsonb),?) ON CONFLICT(academic_year_id,teacher_id) DO UPDATE
                SET self_ratings=EXCLUDED.self_ratings,self_note=EXCLUDED.self_note,submitted_at=now(),
                    version=staff_evaluations.version+1
                """,year,teacher,row.framework(),row.rank(),json.writeValueAsString(values),note);
        return record(year,teacher).row();
    }

    @Transactional
    Row review(long year,long teacher,ReviewInput input,UserPrincipal actor) {
        if (!principal(actor) || actor.getId()==teacher) AcademicAccess.denied();
        Row row=locked(year,teacher,input.version());
        if(row.externalReviewRequired()) throw conflict("EXTERNAL_REVIEW_REQUIRED","Cấp có thẩm quyền đánh giá — ngoài phạm vi hệ thống.");
        if (!"SUBMITTED".equals(row.status())) throw conflict("SELF_REVIEW_REQUIRED","Cần bản tự đánh giá của giáo viên.");
        var values=ratings(row,input);
        Level outcome=overall(row.framework(),criteria(row.framework(),row.rank()),values);
        jdbc.update("""
                UPDATE staff_evaluations SET principal_ratings=CAST(? AS jsonb),principal_note=?,final_level=?,
                    reviewed_by=?,reviewed_at=now(),version=version+1
                WHERE academic_year_id=? AND teacher_id=?
                """,json.writeValueAsString(values),optional(input.note(),1500),outcome.name(),actor.getId(),year,teacher);
        return record(year,teacher).row();
    }

    @Transactional
    Training training(long yearId,long teacherId,TrainingInput input,UserPrincipal actor) {
        if (!principal(actor) && !(teacher(actor) && actor.getId()==teacherId)) AcademicAccess.denied();
        var year=year(yearId);
        record(yearId,teacherId);
        if (input.program()==null || !List.of("P1","P2","P3").contains(input.program())
                || input.periods()<1 || input.periods()>120 || input.completedOn()==null
                || input.completedOn().isBefore(year.start()) || input.completedOn().isAfter(year.end())
                || input.completedOn().isAfter(LocalDate.now(ExcelStyleKit.VN_ZONE))) {
            throw invalid("Chương trình, số tiết hoặc ngày hoàn thành BDTX không hợp lệ.");
        }
        String title=required(input.title(),180);
        String evidence=optional(input.evidenceName(),180);
        if (evidence!=null && (evidence.contains("/") || evidence.contains("\\"))) throw invalid("Chỉ nhập tên minh chứng.");
        try {
            Long id=jdbc.queryForObject("""
                    INSERT INTO staff_training_entries(academic_year_id,teacher_id,program,title,completed_on,
                        periods,evidence_name,entered_by) VALUES (?,?,?,?,?,?,?,?) RETURNING id
                    """,Long.class,yearId,teacherId,input.program(),title,input.completedOn(),input.periods(),evidence,actor.getId());
            return new Training(id,input.program(),programLabel(input.program()),title,input.completedOn(),input.periods(),evidence);
        } catch(DuplicateKeyException duplicate) {
            throw conflict("TRAINING_EXISTS","Hoạt động BDTX này đã được ghi nhận.");
        }
    }

    private Row locked(long year,long teacher,Long version) {
        if(year(year).start().isAfter(LocalDate.now(ExcelStyleKit.VN_ZONE))) {
            throw conflict("EVALUATION_YEAR_NOT_STARTED","Năm học chưa bắt đầu để gửi phiếu đánh giá.");
        }
        jdbc.query("SELECT user_id FROM staff_profiles WHERE user_id=? FOR UPDATE", (r,n)->r.getLong(1),teacher);
        var row=record(year,teacher).row();
        if (version==null || version!=row.version()) throw conflict("STALE_VERSION","Phiếu đã đổi. Vui lòng tải lại.");
        if ("REVIEWED".equals(row.status())) throw conflict("EVALUATION_FINALIZED","Phiếu đã được Hiệu trưởng chốt.");
        return row;
    }

    private Map<String,Level> ratings(Row row,ReviewInput input) {
        List<String> needed=criteria(row.framework(),row.rank()).stream().map(Criterion::code).toList();
        if (input.ratings()==null || input.ratings().size()!=needed.size()) throw invalid("Cần đánh giá đủ từng tiêu chí.");
        Map<String,Level> result=new LinkedHashMap<>();
        for (var r : input.ratings()) {
            if (r==null || r.level()==null || !needed.contains(r.criterionCode())
                    || result.putIfAbsent(r.criterionCode(),r.level())!=null) throw invalid("Tiêu chí hoặc mức đánh giá không hợp lệ.");
        }
        return result;
    }

    private Record record(long year,long teacher) {
        return jdbc.query(ROWS,this::map,year,teacher,teacher).stream().findFirst()
                .orElseThrow(()->new AppException(HttpStatus.NOT_FOUND,"TEACHER_NOT_FOUND","Không tìm thấy giáo viên trong năm học."));
    }

    private Record map(ResultSet r,int n) throws SQLException {
        String f=r.getString("framework"), rank=r.getString("rank"), level=r.getString("final_level"), state=r.getString("state");
        Row row=new Row(r.getLong("year_id"),r.getLong("user_id"),r.getString("full_name"),r.getString("department_name"),
                f,"TT20_2018".equals(f)?"Thông tư 20/2018":"Thông tư 30/2026 · đánh giá nội bộ",rank,
                rank==null?"Chưa cập nhật":rank.replace("HANG_","Hạng "),state,statusLabel(state),level,
                level==null?null:Level.valueOf(level).label,r.getInt("periods"),TARGET,r.getLong("version"),"HIEU_TRUONG".equals(r.getString("position")),
                "HIEU_TRUONG".equals(r.getString("position"))?"Cấp có thẩm quyền đánh giá — ngoài phạm vi hệ thống":"Hiệu trưởng");
        return new Record(row,r.getString("self_ratings"),r.getString("review_ratings"),r.getString("self_note"),r.getString("principal_note"));
    }

    private Map<String,Level> decode(String text) {
        return text==null?Map.of():json.readValue(text,new TypeReference<Map<String,Level>>() {});
    }

    private Year year(Long id) {
        return jdbc.query("""
                SELECT id,start_date,end_date FROM academic_years
                WHERE (CAST(? AS bigint) IS NULL AND is_current) OR id=?
                """,(r,n)->new Year(r.getLong(1),r.getObject(2,LocalDate.class),r.getObject(3,LocalDate.class)),id,id)
                .stream().findFirst().orElseThrow(()->new AppException(HttpStatus.NOT_FOUND,"YEAR_NOT_FOUND","Không tìm thấy năm học."));
    }

    private boolean principal(UserPrincipal a) { return access.global(a,"hieu_truong"); }
    private boolean teacher(UserPrincipal a) { return access.role(a,"teacher","gv_bomon","gv_chunhiem","to_truong","to_pho","hieu_truong"); }
    private static String statusLabel(String state) {
        return switch(state) { case "REVIEWED"->"Đã chốt"; case "SUBMITTED"->"Đã tự đánh giá"; default->"Chưa đánh giá"; };
    }
    private static String levelLabel(Level level) { return level==null?null:level.label; }
    private static String programLabel(String program) { return "Chương trình "+program.substring(1); }
    private static String optional(String value,int max) {
        if(value==null || value.isBlank()) return null;
        return required(value,max);
    }
    private static String required(String value,int max) {
        if(value==null || value.isBlank() || value.strip().length()>max) throw invalid("Nội dung bắt buộc hoặc vượt độ dài cho phép.");
        return value.strip();
    }
    private static AppException invalid(String msg) { return new AppException(HttpStatus.BAD_REQUEST,"INVALID_STAFF_EVALUATION",msg); }
    private static AppException conflict(String code,String msg) { return new AppException(HttpStatus.CONFLICT,code,msg); }
}
