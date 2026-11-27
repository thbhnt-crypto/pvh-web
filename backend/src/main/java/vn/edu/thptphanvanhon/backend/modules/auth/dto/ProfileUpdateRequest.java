package vn.edu.thptphanvanhon.backend.modules.auth.dto;
import jakarta.validation.constraints.*;
public record ProfileUpdateRequest(@NotBlank @Size(max=128) String fullName) {}
