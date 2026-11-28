package vn.edu.thptphanvanhon.backend.modules.graduation;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

final class GraduationDtos {
    private GraduationDtos() {}

    record Counts(int created,int existing) {}
    record ExamInput(Long yearId,String name,LocalDate registrationOpens,LocalDate registrationCloses,LocalDate examDate,
                     String technologyTrack) {}
    record RegisterInput(Long version,List<String> electiveSubjects) {}
    record Documents(boolean application,boolean photo,boolean identity,boolean awardsEvidence) {}
    record VerifyInput(Long version,Documents documents,BigDecimal priorityPoints,BigDecimal incentivePoints) {}
    record Score(String subjectId,BigDecimal score) {}
    record ResultInput(Long version,String examNumber,List<Score> scores,boolean absent,boolean cancelled) {}
    record DecisionInput(long studentId,Long version,Boolean graduated) {}
    record Decisions(String decisionReference,LocalDate decisionDate,List<DecisionInput> candidates) {}
    record Decision(boolean graduated,String decisionReference,LocalDate decisionDate) {}
    record Exam(long id,long yearId,String name,LocalDate registrationOpens,LocalDate registrationCloses,
                LocalDate examDate,String technologyTrack,boolean demo,String status,String statusLabel) {}
    record ExamSubject(String code,String label) {}
    record YearAverage(int gradeLevel,BigDecimal average,boolean signed,String source,String sourceLabel) {}
    record Eligibility(boolean eligible,boolean pending,List<String> blockers,
                       String learningResult,String conductResult,Integer absenceSessions,List<YearAverage> yearAverages) {}
    record Result(String examNumber,List<Score> scores,boolean absent,boolean cancelled,
                  BigDecimal examAverage,BigDecimal schoolAverage,BigDecimal graduationScore,Boolean recommendedGraduated) {}
    record Candidate(long studentId,String studentCode,String fullName,long classId,String className,String status,
                     String statusLabel,long version,List<String> electiveSubjects,List<String> requiredSubjects,
                     List<ExamSubject> selectableSubjects,Documents documents,BigDecimal priorityPoints,
                     BigDecimal incentivePoints,Eligibility eligibility,Result result,Decision decision) {}
    record MyRegistration(Exam exam,Candidate candidate) {}
}
