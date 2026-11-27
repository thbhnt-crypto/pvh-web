package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.storage.*;
import java.io.ByteArrayOutputStream;
import java.util.zip.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SafeFileUploadTest {
    private byte[] document(String extraEntry) throws Exception {
        var bytes = new ByteArrayOutputStream();
        try (var zip = new ZipOutputStream(bytes)) {
            for (String name : new String[]{"[Content_Types].xml", "word/document.xml", extraEntry}) {
                zip.putNextEntry(new ZipEntry(name)); zip.write("<test/>".getBytes()); zip.closeEntry();
            }
        }
        return bytes.toByteArray();
    }
    @Test void docxIsAcceptedOnlyByExplicitLibraryUpload() throws Exception {
        var storage = mock(FileStorageService.class); var upload = new SafeFileUpload(storage);
        var file = new MockMultipartFile("file", "document.docx", "application/octet-stream", document("_rels/.rels"));
        assertThrows(AppException.class, () -> upload.upload(file, "1"));
        verifyNoInteractions(storage);
        upload.upload(file, "1", true);
        verify(storage).storeFile(eq("document.docx"), eq("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), eq(file.getSize()), any(), eq("1"), eq(false));
    }
    @Test void rejectsMacroAndTraversalBeforeStorage() throws Exception {
        var storage = mock(FileStorageService.class); var upload = new SafeFileUpload(storage);
        for (String entry : new String[]{"word/vbaProject.bin", "../escape.xml"}) {
            var file = new MockMultipartFile("file", "document.docx", "application/octet-stream", document(entry));
            assertThrows(AppException.class, () -> upload.upload(file, "1", true));
        }
        verifyNoInteractions(storage);
    }
}
