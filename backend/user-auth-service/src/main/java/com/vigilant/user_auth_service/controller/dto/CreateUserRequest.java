package com.vigilant.user_auth_service.controller.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.vigilant.user_auth_service.domain.model.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateUserRequest(
        @NotBlank(message = "First name is required")
        @Size(max = 100, message = "First name must not exceed 100 characters")
        String firstName,

        @NotBlank(message = "Last name is required")
        @Size(max = 100, message = "Last name must not exceed 100 characters")
        String lastName,

        @NotBlank(message = "Email prefix is required")
        @Size(max = 100, message = "Email prefix must not exceed 100 characters")
        String emailPrefix,

        @NotNull(message = "Role is required")
        Role role,
        
        @JsonProperty("tenant_scope")
        String tenantScope) {}