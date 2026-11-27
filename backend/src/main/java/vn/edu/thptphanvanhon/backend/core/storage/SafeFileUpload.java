package vn.edu.thptphanvanhon.backend.core.storage;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
@Service @RequiredArgsConstructor
public class SafeFileUpload {
    private final FileStorageService storage;
    public StoredFile upload(MultipartFile file,String owner) throws IOException {
        return upload(file,owner,false);
    }
    public StoredFile upload(MultipartFile file,String owner,boolean allowDocx) throws IOException {
        if(file.isEmpty() || file.getSize()>10*1024*1024) throw invalid("Tệp đính kèm tối đa 10 MB");
        String name=Optional.ofNullable(file.getOriginalFilename()).orElse("attachment").replace('\\','/'); name=name.substring(name.lastIndexOf('/')+1);
        if(name.isBlank() || name.length()>200 || name.chars().anyMatch(Character::isISOControl)) throw invalid("Tên tệp không hợp lệ");
        try(var input=new BufferedInputStream(file.getInputStream())) {
            input.mark(16); byte[] header=input.readNBytes(12); input.reset(); String type;
            if(header.length>=5 && new String(header,0,5,StandardCharsets.US_ASCII).equals("%PDF-")) type="application/pdf";
            else if(header.length>=8 && Arrays.equals(Arrays.copyOf(header,8),new byte[]{(byte)137,80,78,71,13,10,26,10})) type="image/png";
            else if(header.length>=3 && header[0]==(byte)255 && header[1]==(byte)216 && header[2]==(byte)255) type="image/jpeg";
            else if(allowDocx&&name.toLowerCase(Locale.ROOT).endsWith(".docx")&&header.length>=4&&header[0]==80&&header[1]==75&&header[2]==3&&header[3]==4) {
                byte[] data=input.readNBytes(10*1024*1024+1); if(data.length>10*1024*1024) throw invalid("DOCX quá lớn");
                boolean document=false,types=false; long expanded=0; int entries=0;
                try(var zip=new java.util.zip.ZipInputStream(new ByteArrayInputStream(data))) {
                    for(var entry=zip.getNextEntry();entry!=null;entry=zip.getNextEntry()) {
                        if(++entries>2000||entry.getName().contains("..")||entry.getName().startsWith("/")) throw invalid("DOCX không hợp lệ");
                        if(entry.getName().equals("word/document.xml")) document=true;
                        if(entry.getName().equals("[Content_Types].xml")) types=true;
                        if(entry.getName().endsWith("vbaProject.bin")) throw invalid("Không nhận tài liệu chứa macro");
                        byte[] buffer=new byte[8192]; int count; while((count=zip.read(buffer))!=-1) { expanded+=count; if(expanded>30*1024*1024) throw invalid("Nội dung DOCX giải nén quá lớn"); }
                    }
                }
                if(!document||!types) throw invalid("Nội dung không phải DOCX");
                return storage.storeFile(name,"application/vnd.openxmlformats-officedocument.wordprocessingml.document",data.length,new ByteArrayInputStream(data),owner,false);
            }
            else throw invalid(allowDocx?"Chỉ nhận PDF, DOCX, PNG hoặc JPEG":"Chỉ nhận nội dung PDF, PNG hoặc JPEG");
            return storage.storeFile(name,type,file.getSize(),input,owner,false);
        }
    }
}
