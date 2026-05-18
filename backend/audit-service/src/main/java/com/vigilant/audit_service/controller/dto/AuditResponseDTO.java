package com.vigilant.audit_service.controller.dto;

import java.time.Instant;

public record AuditResponseDTO(
        String transactionId,
        String userId,
        String decision,
        int riskScore,
        String fullPayload,
        Instant createdAt,
        String resolutionStatus,
        String investigatorId,
        Instant resolvedAt
) {}