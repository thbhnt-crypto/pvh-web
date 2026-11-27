package vn.edu.thptphanvanhon.backend.modules.academic;

import org.junit.jupiter.api.Test;
import vn.edu.thptphanvanhon.backend.modules.academic.service.StudentCsvService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import static org.junit.jupiter.api.Assertions.*;

class StudentCsvServiceTest {
    @Test void quotedCommasNewlinesAndEscapedQuotesArePreserved() {
        var rows=StudentCsvService.parse("code,name\r\n01,\"An, \"\"Bình\"\"\nChâu\"\r\n");
        assertEquals(2,rows.size()); assertEquals("An, \"Bình\"\nChâu",rows.get(1).get(1));
    }
    @Test void malformedQuotesAreRejectedInsteadOfShiftingColumns() {
        for(String csv:new String[]{"a,\"unterminated", "a,b\"c", "\"x\"oops,b"}) assertThrows(AppException.class,() -> StudentCsvService.parse(csv));
    }
    @Test void acceptsExactly500RecordsAndRejects501() {
        String csv="code,name\r\n"+"a,b\r\n".repeat(500);
        assertEquals(501,StudentCsvService.parse(csv).size());
        assertThrows(AppException.class,() -> StudentCsvService.parse(csv+"c,d\r\n"));
    }
    @Test void formulaExportIsEscapedIncludingLeadingWhitespace() {
        for(String cell:new String[]{"=HYPERLINK()"," +1","-2","@SUM(A1)","\t=1"}) assertTrue(StudentCsvService.cell(cell).startsWith("\"'"));
        assertEquals("\"Nguyễn \"\"An\"\"\"",StudentCsvService.cell("Nguyễn \"An\""));
    }
}
