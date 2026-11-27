package vn.edu.thptphanvanhon.backend.modules.academic.service;

import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import java.nio.*;
import java.nio.charset.*;
import java.time.*;
import java.util.*;
import java.io.IOException;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;

@Service
@RequiredArgsConstructor
public class StudentCsvService {
    private static final int MAX_BYTES=2*1024*1024;
    private final AcademicService academics;
    private final AcademicAccess access;
    private final StudentRepository students;
    private final UserRepository users;
    private final ClassEntityRepository classes;
    private final Validator validator;

    @Transactional
    public CsvResult importCsv(MultipartFile file,Long yearId,Long classId,String mode,UserPrincipal p) {
        access.manage(p);
        if (!List.of("validate","apply").contains(mode)) throw invalid("mode phải là validate hoặc apply");
        var target=required(classes.findById(classId));
        if (!target.getAcademicYear().getId().equals(yearId)) throw invalid("Lớp không thuộc năm học");
        String text;
        try (var input=file.getInputStream()) {
            byte[] bytes=input.readNBytes(MAX_BYTES+1);
            if(bytes.length>MAX_BYTES) throw invalid("Tệp CSV tối đa 2 MB");
            text=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
        } catch(IOException e) { throw invalid("Không đọc được tệp CSV UTF-8"); }
        List<List<String>> table=parse(text);
        if(table.size()<2) throw invalid("CSV cần tiêu đề và ít nhất một học sinh");
        if(table.size()>501) throw invalid("Mỗi lần nhập tối đa 500 học sinh");
        var headers=new ArrayList<>(table.getFirst()); headers.set(0,headers.getFirst().replace("\uFEFF",""));
        if(new HashSet<>(headers).size()!=headers.size() || !headers.containsAll(List.of("studentCode","fullName","dateOfBirth","gender","email","identityNumber")))
            throw invalid("Tiêu đề CSV thiếu cột bắt buộc hoặc bị trùng");
        List<CsvError> errors=new ArrayList<>(); List<StudentInput> valid=new ArrayList<>();
        Set<String> codes=new HashSet<>(), emails=new HashSet<>(), identities=new HashSet<>();
        for(int index=1;index<table.size();index++) {
            int row=index+1; var cells=table.get(index);
            if(cells.size()!=headers.size()) { errors.add(new CsvError(row,"row","Số cột không khớp tiêu đề")); continue; }
            Map<String,String> values=new HashMap<>(); for(int col=0;col<headers.size();col++) values.put(headers.get(col),cells.get(col).trim());
            LocalDate dob;
            try { dob=LocalDate.parse(values.get("dateOfBirth")); }
            catch(RuntimeException e) { errors.add(new CsvError(row,"dateOfBirth","Ngày sinh phải có dạng YYYY-MM-DD và là ngày hợp lệ")); continue; }
            String code=values.get("studentCode"), email=values.get("email").toLowerCase(Locale.ROOT), identity=blankNull(values.get("identityNumber"));
            var dto=new StudentInput(code,values.get("fullName"),dob,values.get("gender"),values.get("ethnicity"),values.get("birthPlace"),values.get("address"),
                target.getAcademicYear().getStartDate().getYear(),identity,yearId,classId,email);
            validator.validate(dto).forEach(v -> errors.add(new CsvError(row,v.getPropertyPath().toString(),v.getMessage())));
            if(!codes.add(code.toLowerCase(Locale.ROOT)) || students.existsByStudentCode(code) || users.findByUsernameOrEmail(code).isPresent())
                errors.add(new CsvError(row,"studentCode","Mã học sinh đã tồn tại hoặc trùng trong tệp"));
            String effectiveEmail=email.isBlank()?code.toLowerCase(Locale.ROOT)+"@students.invalid":email;
            if(!emails.add(effectiveEmail) || users.findByUsernameOrEmail(effectiveEmail).isPresent()) errors.add(new CsvError(row,"email","Email đã tồn tại hoặc trùng trong tệp"));
            if(identity!=null && (!identities.add(identity) || students.existsByIdentityNumber(identity))) errors.add(new CsvError(row,"identityNumber","CCCD đã tồn tại hoặc trùng trong tệp"));
            valid.add(dto);
        }
        int total=table.size()-1, rejected=(int)errors.stream().map(CsvError::row).distinct().count();
        if(!errors.isEmpty()) return new CsvResult(false,total,total-rejected,List.copyOf(errors),0);
        int imported=0;
        if("apply".equals(mode)) for(var dto:valid) { academics.createStudent(dto,p); imported++; }
        return new CsvResult(true,total,total,List.of(),imported);
    }

    /** RFC 4180 quoting, embedded newlines, CRLF and UTF-8 BOM. Strict malformed quote handling. */
    public static List<List<String>> parse(String source) {
        if(source.startsWith("\uFEFF")) source=source.substring(1);
        List<List<String>> rows=new ArrayList<>(); List<String> row=new ArrayList<>(); StringBuilder field=new StringBuilder();
        boolean quoted=false,closed=false;
        for(int i=0;i<source.length();i++) {
            char c=source.charAt(i);
            if(quoted) {
                if(c=='"') { if(i+1<source.length() && source.charAt(i+1)=='"') { field.append('"'); i++; } else { quoted=false; closed=true; } }
                else field.append(c);
            } else if(c=='"') {
                if(!field.isEmpty() || closed) throw invalid("Dấu ngoặc kép CSV không hợp lệ"); quoted=true;
            } else if(c==',' || c=='\r' || c=='\n') {
                row.add(field.toString()); field.setLength(0); closed=false;
                if(c!=',') { rows.add(List.copyOf(row)); row.clear(); if(c=='\r' && i+1<source.length() && source.charAt(i+1)=='\n') i++;
                    if(rows.size()>501) throw invalid("Mỗi lần nhập tối đa 500 học sinh"); }
            } else { if(closed) throw invalid("Có ký tự sau dấu đóng ngoặc kép CSV"); field.append(c); }
        }
        if(quoted) throw invalid("CSV có chuỗi chưa đóng ngoặc kép");
        if(!field.isEmpty() || !row.isEmpty() || closed) { row.add(field.toString()); rows.add(List.copyOf(row)); }
        return rows;
    }

    public static String cell(String value) {
        if(value==null) return "\"\"";
        String normalized=value.stripLeading();
        if((!normalized.isEmpty() && "=+-@".indexOf(normalized.charAt(0))>=0) || value.startsWith("\t") || value.startsWith("\r")) value="'"+value;
        return "\""+value.replace("\"","\"\"")+"\"";
    }

    @Transactional(readOnly=true)
    public String exportCsv(Long year,Long classId,UserPrincipal p) {
        access.manage(p); StringBuilder csv=new StringBuilder("\uFEFFstudentCode,fullName,dateOfBirth,gender,identityNumber,className\r\n");
        int page=1;
        while(true) {
            var data=academics.students(year,classId,null,null,null,page++,100,p);
            for(var s:data) csv.append(String.join(",",cell(s.studentCode()),cell(s.fullName()),cell(s.dateOfBirth().toString()),cell(s.gender()),cell(s.identityNumber()),cell(s.className()))).append("\r\n");
            if(!data.hasNext()) break;
        }
        return csv.toString();
    }
}
