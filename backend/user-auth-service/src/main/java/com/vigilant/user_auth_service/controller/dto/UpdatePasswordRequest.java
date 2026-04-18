package com.vigilant.user_auth_service.controller.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdatePasswordRequest(
        @NotBlank(message = "New password is required")
        String newPassword
) {}
