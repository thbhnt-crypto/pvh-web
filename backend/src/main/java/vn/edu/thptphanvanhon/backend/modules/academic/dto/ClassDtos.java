package vn.edu.thptphanvanhon.backend.modules.academic.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

public class ClassDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClassDto {
        private Long id;
        private Long academicYearId;
        private String name;
        private int gradeLevel;
        private Long homeroomTeacherId;
        private String homeroomTeacherName;
        private String roomNumber;
        private int studentCount;
        private String session;

        public ClassDto(Long id, Long academicYearId, String name, int gradeLevel,
                        Long homeroomTeacherId, String homeroomTeacherName, String roomNumber, int studentCount) {
            this(id, academicYearId, name, gradeLevel, homeroomTeacherId, homeroomTeacherName, roomNumber, studentCount, "BOTH");
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateClassRequest {
        @NotNull(message = "academicYearId is required")
        private Long academicYearId;

        @NotBlank(message = "Name is required")
        private String name;

        @Min(value = 10, message = "Grade level must be 10, 11, or 12")
        @Max(value = 12, message = "Grade level must be 10, 11, or 12")
        private int gradeLevel;

        private Long homeroomTeacherId;
        private String roomNumber;
        private String session;

        public CreateClassRequest(Long academicYearId, String name, int gradeLevel, Long homeroomTeacherId, String roomNumber) {
            this(academicYearId, name, gradeLevel, homeroomTeacherId, roomNumber, null);
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateClassRequest {
        @NotBlank(message = "Name is required")
        private String name;

        @Min(value = 10, message = "Grade level must be 10, 11, or 12")
        @Max(value = 12, message = "Grade level must be 10, 11, or 12")
        private int gradeLevel;

        private Long homeroomTeacherId;
        private String roomNumber;
    }
}
