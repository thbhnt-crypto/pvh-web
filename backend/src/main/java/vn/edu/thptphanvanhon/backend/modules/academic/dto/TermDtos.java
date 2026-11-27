package vn.edu.thptphanvanhon.backend.modules.academic.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.time.LocalDate;

public class TermDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TermDto {
        private Long id;
        private Long academicYearId;
        private String name;
        private int termNumber;
        private LocalDate startDate;
        private LocalDate endDate;
        @com.fasterxml.jackson.annotation.JsonProperty("isCurrent")
        private boolean current;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateTermRequest {
        @NotBlank(message = "Name is required")
        private String name;

        @Min(value = 1, message = "Term number must be at least 1")
        private int termNumber;

        @NotNull(message = "Start date is required")
        private LocalDate startDate;

        @NotNull(message = "End date is required")
        private LocalDate endDate;

        @com.fasterxml.jackson.annotation.JsonProperty("isCurrent")
        private boolean current;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateTermRequest {
        @NotBlank(message = "Name is required")
        private String name;

        @Min(value = 1, message = "Term number must be at least 1")
        private int termNumber;

        @NotNull(message = "Start date is required")
        private LocalDate startDate;

        @NotNull(message = "End date is required")
        private LocalDate endDate;
    }
}
