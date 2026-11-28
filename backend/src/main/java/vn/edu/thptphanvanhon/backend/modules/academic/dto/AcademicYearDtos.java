package vn.edu.thptphanvanhon.backend.modules.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.time.LocalDate;

public class AcademicYearDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AcademicYearDto {
        private Long id;
        private String name;
        private LocalDate startDate;
        private LocalDate endDate;
        @com.fasterxml.jackson.annotation.JsonProperty("isCurrent")
        private boolean current;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateAcademicYearRequest {
        @NotBlank(message = "Name is required")
        private String name;

        @NotNull(message = "Start date is required")
        private LocalDate startDate;

        @NotNull(message = "End date is required")
        private LocalDate endDate;

        @Builder.Default
        @com.fasterxml.jackson.annotation.JsonProperty("isCurrent")
        private Boolean current = Boolean.FALSE;

        public boolean isCurrent() {
            return Boolean.TRUE.equals(current);
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateAcademicYearRequest {
        @NotBlank(message = "Name is required")
        private String name;

        @NotNull(message = "Start date is required")
        private LocalDate startDate;

        @NotNull(message = "End date is required")
        private LocalDate endDate;
    }
}
