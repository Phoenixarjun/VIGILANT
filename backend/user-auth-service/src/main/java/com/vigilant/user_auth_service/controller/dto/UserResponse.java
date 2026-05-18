package com.vigilant.user_auth_service.controller.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.vigilant.user_auth_service.domain.model.AccountStatus;
import com.vigilant.user_auth_service.domain.model.Role;
import java.time.Instant;
import java.util.UUID;

public record UserResponse(
        UUID id,
        String employeeId,
        String firstName,
        String lastName,
        String email,
        String phoneNumber,
        String avatarUrl,
        Role role,
        @JsonProperty("tenant_scope")
        String tenantScope,
        AccountStatus accountStatus,
        Boolean requiresPasswordChange,
        Instant lastLoginAt,
        Instant createdAt) {}