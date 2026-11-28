package vn.edu.thptphanvanhon.backend.modules.sdoreports;

import lombok.RequiredArgsConstructor;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.io.IOException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly=true)
@RequiredArgsConstructor
class SdoReportService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final AcademicAccess access;
    private static final List<String> KINDS=List.of("START_YEAR","MID_YEAR","END_YEAR");
    private static final String PERIODS="""
            SELECT p.*,y.name AS year_name FROM sdo_reporting_periods p JOIN academic_years y ON y.id=p.academic_year_id
            """;
    private static final String EXCLUDED="Loại lớp DEMO-12A1 và DEMO-12A2 vì là lớp fixture kiểm thử, không thuộc bộ lớp trường mô phỏng.";

    record Input(Long yearId,String title,String kind,LocalDate asOfDate) {}
    record Version(Long version) {}
    record Period(long id,long yearId,String academicYearName,String title,String kind,String kindLabel,LocalDate asOfDate,
                  String status,String statusLabel,long version,OffsetDateTime lockedAt) {}
    record Column(String key,String label) {}
    record Report(String code,String label,LocalDate asOfDate,String source,List<Column> columns,List<JsonNode> rows,List<String> notes) {}
    record Detail(Period period,List<Report> reports) {}
    record Summary(int periods,long open,long locked,int forms) {}
    record Page(List<Period> items,Summary summary) {}
    record Paged(Page body,PageMeta meta) {}
    private record Stored(Period period,String snapshot) {}
    private record Form(String code,String title,String source,List<Column> columns) {}
    private static final List<Form> FORMS=List.of(
            new Form("ENROLLMENT","Sĩ số theo khối, giới tính và dân tộc","enrollments, classes, students",
                    List.of(new Column("grade","Khối"),new Column("gender","Giới tính"),new Column("ethnicity","Dân tộc"),new Column("students","Học sinh"))),
            new Form("LEARNING_CONDUCT","Kết quả học tập và rèn luyện","student_year_results, retest_revisions",
                    List.of(new Column("grade","Khối"),new Column("learning","Học tập"),new Column("conduct","Rèn luyện"),new Column("students","Học sinh"))),
            new Form("STAFF_QUALIFICATIONS","Cán bộ, giáo viên theo trình độ","staff_profiles, users",
                    List.of(new Column("qualification","Trình độ"),new Column("staff","Cán bộ, nhân viên"),new Column("teachers","Giáo viên"))),
            new Form("FACILITIES","Cơ sở vật chất","rooms, facility_assets",
                    List.of(new Column("category","Loại phòng"),new Column("quantity","Số lượng"),new Column("capacity","Tổng chỗ"),new Column("source","Nguồn"))));

    Paged list(Long year,String status,int page,int size,UserPrincipal actor) {
        access.manage(actor);
        if(page<1 || size<1 || size>100 || status!=null && !List.of("OPEN","LOCKED").contains(status)) throw bad("Phân trang hoặc trạng thái không hợp lệ.");
        var all=jdbc.query(PERIODS+"""
                WHERE (CAST(? AS bigint) IS NULL OR p.academic_year_id=?)
                  AND (CAST(? AS text) IS NULL OR (?='OPEN' AND p.locked_at IS NULL) OR (?='LOCKED' AND p.locked_at IS NOT NULL))
                ORDER BY p.as_of_date DESC,p.id DESC
                """,SdoReportService::map,year,year,status,status,status).stream().map(Stored::period).toList();
        long locked=all.stream().filter(p->"LOCKED".equals(p.status())).count();
        return new Paged(new Page(all.stream().skip((long)(page-1)*size).limit(size).toList(),
                new Summary(all.size(),all.size()-locked,locked,FORMS.size())),
                new PageMeta(page,size,all.size(),Math.ceilDiv(all.size(),size)));
    }

    @Transactional
    Period create(Input input,UserPrincipal actor) {
        access.manage(actor);
        if(input.yearId()==null || input.kind()==null || !KINDS.contains(input.kind()) || input.asOfDate()==null
                || input.asOfDate().isAfter(LocalDate.now(ExcelStyleKit.VN_ZONE))) throw bad("Kiểm tra năm, loại kỳ và ngày chốt số liệu.");
        var dates=jdbc.query("""
                SELECT start_date,end_date FROM academic_years WHERE id=?
                """,(r,n)->List.of(r.getObject(1,LocalDate.class),r.getObject(2,LocalDate.class)),input.yearId())
                .stream().findFirst().orElseThrow(()->new AppException(HttpStatus.NOT_FOUND,"YEAR_NOT_FOUND","Không tìm thấy năm học."));
        if(input.asOfDate().isBefore(dates.getFirst()) || input.asOfDate().isAfter(dates.getLast().plusMonths(3))) throw bad("Ngày báo cáo nằm ngoài năm học.");
        try {
            long id=jdbc.queryForObject("""
                    INSERT INTO sdo_reporting_periods(academic_year_id,title,kind,as_of_date,created_by) VALUES (?,?,?,?,?) RETURNING id
                    """,Long.class,input.yearId(),text(input.title(),140),input.kind(),input.asOfDate(),actor.getId());
            return stored(id,false).period();
        }catch(DuplicateKeyException duplicate){throw conflict("PERIOD_EXISTS","Năm học đã có kỳ báo cáo loại này.");}
    }

    Detail detail(long id,UserPrincipal actor) {
        access.manage(actor);
        var stored=stored(id,false);
        return new Detail(stored.period(),forms(stored.period(),data(stored)));
    }

    @Transactional
    Detail lock(long id,Version input,UserPrincipal actor) {
        if(!access.global(actor,"principal")) AcademicAccess.denied();
        var row=stored(id,true);
        if(input.version()==null || input.version()!=row.period().version()) throw conflict("STALE_VERSION","Kỳ báo cáo đã thay đổi.");
        if(row.snapshot()!=null) throw conflict("PERIOD_LOCKED","Kỳ báo cáo đã khóa.");
        JsonNode data=data(row);
        jdbc.update("""
                UPDATE sdo_reporting_periods SET snapshot=CAST(? AS jsonb),locked_at=now(),locked_by=?,version=version+1 WHERE id=?
                """,data.toString(),actor.getId(),id);
        var locked=stored(id,false);
        return new Detail(locked.period(),forms(locked.period(),data));
    }

    ResponseEntity<byte[]> export(long id,String code,UserPrincipal actor) {
        Detail detail=detail(id,actor);
        if(code!=null && FORMS.stream().noneMatch(f->f.code().equals(code))) throw bad("Biểu báo cáo không hợp lệ.");
        var selected=detail.reports().stream().filter(r->code==null || code.equals(r.code())).toList();
        try(var workbook=new XSSFWorkbook()){
            var style=ExcelStyleKit.createStyles(workbook);
            for(var report:selected){
                var sheet=workbook.createSheet(ExcelStyleKit.safeSheetName(workbook,report.label()));
                ExcelStyleKit.setText(sheet.createRow(0),0,"TRƯỜNG THPT PHAN VĂN HỚN",style.schoolHeader());
                ExcelStyleKit.setText(sheet.createRow(1),0,report.label(),style.titleHeader());
                String date=report.asOfDate().format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
                ExcelStyleKit.setText(sheet.createRow(2),0,("LOCKED".equals(detail.period().status())?"Số liệu chốt ngày ":"Số liệu tính đến ngày ")+date,style.metaText());
                ExcelStyleKit.setText(sheet.createRow(3),0,"Nguồn "+report.source(),style.metaText());
                var header=sheet.createRow(5);
                for(int c=0;c<report.columns().size();c++){
                    ExcelStyleKit.setText(header,c,report.columns().get(c).label(),style.tableHeader());
                    sheet.setColumnWidth(c,25*256);
                }
                int row=6;
                for(var value:report.rows()){
                    var line=sheet.createRow(row++);
                    for(int c=0;c<report.columns().size();c++){
                        var col=report.columns().get(c);
                        var cell=value.get(col.key());
                        if(cell!=null && cell.isNumber()) line.createCell(c).setCellValue(cell.asDouble());
                        else ExcelStyleKit.setText(line,c,label(cell==null?"":cell.asText()),style.leftText());
                    }
                }
                for(var note:report.notes())ExcelStyleKit.setText(sheet.createRow(++row),0,note,style.noteItalic());
                sheet.createFreezePane(0,6);
            }
            return ExcelStyleKit.toXlsxResponse(workbook,"bao-cao-thong-ke-so");
        }catch(IOException failure){throw new IllegalStateException("Không tạo được file thống kê.",failure);}
    }

    private JsonNode data(Stored row) {
        return json.readTree(row.snapshot()!=null?row.snapshot():jdbc.queryForObject(
                "SELECT sdo_report_data(?,?)::text",String.class,row.period().yearId(),row.period().asOfDate()));
    }

    private List<Report> forms(Period period,JsonNode node) {
        return FORMS.stream().map(f->new Report(f.code(),f.title(),period.asOfDate(),f.source(),f.columns(),
                list(node.get(f.code())),List.of(EXCLUDED,"FACILITIES".equals(f.code())
                ?"Phòng và tài sản tính từ danh mục hiện có theo năm đưa vào sử dụng. Số liệu lịch sử cần đối chiếu biên bản kiểm kê."
                :"Số liệu tổng hợp nội bộ để đối chiếu trước khi gửi."))).toList();
    }

    private static List<JsonNode> list(JsonNode array) {
        if(array==null || !array.isArray())throw new IllegalStateException("Snapshot báo cáo không hợp lệ.");
        var out=new java.util.ArrayList<JsonNode>();
        for(var item:array){
            var object=(tools.jackson.databind.node.ObjectNode)item.deepCopy();
            for(String key:List.of("gender","learning","conduct","qualification","category","source")){
                if(object.has(key)) object.put(key+"Label",label(object.get(key).asText()));
            }
            out.add(object);
        }
        return List.copyOf(out);
    }

    private Stored stored(long id,boolean lock) {
        return jdbc.query(PERIODS+" WHERE p.id=?"+(lock?" FOR UPDATE OF p":""),SdoReportService::map,id)
                .stream().findFirst().orElseThrow(()->new AppException(HttpStatus.NOT_FOUND,"REPORT_PERIOD_NOT_FOUND","Không tìm thấy kỳ báo cáo."));
    }

    private static Stored map(ResultSet r,int n)throws SQLException {
        String kind=r.getString("kind"), snapshot=r.getString("snapshot");
        String state=snapshot==null?"OPEN":"LOCKED";
        return new Stored(new Period(r.getLong("id"),r.getLong("academic_year_id"),r.getString("year_name"),r.getString("title"),
                kind,switch(kind){case "START_YEAR"->"Đầu năm";case "MID_YEAR"->"Giữa năm";default->"Cuối năm";},
                r.getObject("as_of_date",LocalDate.class),state,snapshot==null?"Đang mở":"Đã khóa",r.getLong("version"),
                r.getObject("locked_at",OffsetDateTime.class)),snapshot);
    }

    static String label(String value) {
        return switch(value){
            case "MALE","NAM"->"Nam";case "FEMALE","NU"->"Nữ";case "OTHER"->"Khác";
            case "PENDING"->"Chưa tổng kết";case "UNSPECIFIED"->"Chưa cập nhật";
            case "TOT"->"Tốt";case "KHA"->"Khá";case "DAT"->"Đạt";case "CHUA_DAT"->"Chưa đạt";
            case "CU_NHAN"->"Cử nhân";case "THAC_SI"->"Thạc sĩ";case "TIEN_SI"->"Tiến sĩ";
            case "CLASSROOM"->"Phòng học";case "LAB"->"Phòng thí nghiệm";case "GYM"->"Nhà thể chất";
            case "LIBRARY"->"Thư viện";case "ROOMS"->"Danh mục phòng";case "FACILITY_ASSETS"->"Danh mục tài sản M9";
            case "COMPUTER"->"Máy tính";case "PROJECTOR"->"Máy chiếu";case "LAB_EQUIPMENT"->"Thiết bị thí nghiệm";
            case "FURNITURE"->"Bàn ghế";case "AUDIO_VISUAL"->"Thiết bị nghe nhìn";case "SPORTS"->"Thiết bị thể thao";
            default->value;
        };
    }

    private static String text(String value,int max) {
        if(value==null || value.isBlank() || value.strip().length()>max) throw bad("Nội dung bắt buộc hoặc vượt độ dài cho phép.");
        return value.strip();
    }
    private static AppException bad(String detail){return new AppException(HttpStatus.BAD_REQUEST,"INVALID_REPORT_PERIOD",detail);}
    private static AppException conflict(String code,String detail){return new AppException(HttpStatus.CONFLICT,code,detail);}
}
