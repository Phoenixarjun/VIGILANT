package com.vigilant.user_auth_service.controller.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdateMeRequest(
        @NotBlank(message = "First name is required")
        String firstName,
        
        @NotBlank(message = "Last name is required")
        String lastName,
        
        String phoneNumber,
        
        String avatarUrl
) {}
