package com.vigilant.user_auth_service.controller.dto;

import com.vigilant.user_auth_service.domain.model.Role;
import java.time.Instant;
import java.util.UUID;

public record UserResponse(UUID id, String email, Role role, Instant createdAt) {}