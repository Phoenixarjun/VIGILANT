package com.vigilant.alert_service.controller.dto;

import com.vigilant.alert_service.domain.model.AlertStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;

public record AlertStatusUpdateDTO(
        @NotBlank String investigatorId,
        @NotNull AlertStatus resolution
) {}
