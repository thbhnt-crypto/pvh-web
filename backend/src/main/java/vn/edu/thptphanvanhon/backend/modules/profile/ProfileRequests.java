package vn.edu.thptphanvanhon.backend.modules.profile;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.List;

final class ProfileRequests {

    private ProfileRequests() {
    }

    record Contact(@NotNull @PositiveOrZero Long version,
                   @Size(max = 300) String permanentAddress, @Size(max = 300) String currentAddress,
                   @Size(max = 32) String phone, @Email @Size(max = 160) String personalEmail) {
    }

    record Family(@NotNull @PositiveOrZero Long version,
                  @NotNull @Size(max = 20) List<@NotNull @Valid FamilyMember> members) {
    }

    record FamilyMember(@Positive Long id,
                        @NotNull @Pattern(regexp = "FATHER|MOTHER|GUARDIAN|OTHER") String relation,
                        @NotBlank @Size(max = 128) String fullName, @Min(1900) @Max(2100) Integer birthYear,
                        @Size(max = 128) String occupation, @Size(max = 200) String workplace,
                        @Size(max = 32) String phone, @Email @Size(max = 160) String email, @JsonProperty("isPrimaryContact") Boolean isPrimaryContact) {
    }
}
