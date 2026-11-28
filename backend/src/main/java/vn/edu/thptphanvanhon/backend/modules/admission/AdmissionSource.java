package vn.edu.thptphanvanhon.backend.modules.admission;

import java.util.List;

interface AdmissionSource {
    record Row(int number, AdmissionDtos.Applicant applicant, List<String> errors) {}
    List<Row> read(int intakeYear);
}
