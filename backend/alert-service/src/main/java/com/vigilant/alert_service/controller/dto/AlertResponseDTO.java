package com.vigilant.alert_service.controller.dto;

import com.vigilant.alert_service.domain.model.AlertStatus;
import java.time.LocalDateTime;
import java.util.UUID;

public record AlertResponseDTO(
        UUID id,
        String transactionId,
        String tenantId,
        Integer riskScore,
        AlertStatus status,
        String assignedInvestigatorId,
        String rawContext,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
