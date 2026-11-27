package vn.edu.thptphanvanhon.backend.modules.grading;
import org.junit.jupiter.api.Test;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.StudentGradeCell;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.math.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class GradeCalculationTest {
    StudentGradeCell cell(String type,BigDecimal value) { return new StudentGradeCell(1L,type,type,GradeService.weight(type),true,value); }
    @Test void weightedDemoFormulaMatches100DifferentGradeSets() {
        for(int sample=0;sample<100;sample++) {
            int oral=sample%101,quiz=(sample*3)%101,test=(sample*7)%101,mid=(sample*11)%101,fin=(sample*13)%101;
            var cells=List.of(cell("ORAL",BigDecimal.valueOf(oral,1)),cell("QUIZ15",BigDecimal.valueOf(quiz,1)),cell("TEST1",BigDecimal.valueOf(test,1)),cell("MIDTERM",BigDecimal.valueOf(mid,1)),cell("FINAL",BigDecimal.valueOf(fin,1)));
            var expected=BigDecimal.valueOf(oral+quiz+2L*test+2L*mid+3L*fin,1).divide(BigDecimal.valueOf(9),1,RoundingMode.HALF_UP);
            assertEquals(expected,GradeService.average(cells),"sample "+sample);
        }
    }
    @Test void missingScoresAreExcludedAndNoScoreHasNoAverage() {
        assertNull(GradeService.average(List.of()));
        assertEquals(new BigDecimal("8.0"),GradeService.average(List.of(cell("ORAL",new BigDecimal("8")),cell("FINAL",null))));
    }
    @Test void rejectsOutOfRangeAndSubTenthScores() {
        for(String value:List.of("-0.1","10.1","5.55")) assertThrows(AppException.class,() -> GradeService.validScore(new BigDecimal(value)));
        for(String value:List.of("0","10","5.1","5.00")) assertDoesNotThrow(() -> GradeService.validScore(new BigDecimal(value)));
    }
}
