package com.vigilant.alert_service.controller.dto;

import com.vigilant.alert_service.domain.model.AlertStatus;

public record AlertStatusUpdateDTO(
        String investigatorId,
        AlertStatus resolution
) {}
