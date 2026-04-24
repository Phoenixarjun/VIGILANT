package com.vigilant.audit_service.controller.dto;

import java.time.Instant;
import java.util.UUID;

public record AuditResponseDTO(
        UUID id,
        String transactionId,
        String decision,
        Integer riskScore,
        Instant createdAt
) {}