package com.vigilant.user_auth_service.controller.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.vigilant.user_auth_service.domain.model.AccountStatus;
import com.vigilant.user_auth_service.domain.model.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record AdminUpdateUserRequest(
        @NotBlank(message = "First name is required")
        String firstName,
        
        @NotBlank(message = "Last name is required")
        String lastName,
        
        @NotNull(message = "Role is required")
        Role role,
        
        @NotNull(message = "Account status is required")
        AccountStatus accountStatus,
        
        @JsonProperty("tenant_scope")
        String tenantScope,
        
        String avatarUrl
) {}
