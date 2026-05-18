package com.vigilant.alert_service.controller.dto;

public record AlertRequestDTO(
        String transactionId,
        String tenantId,
        Integer riskScore,
        String rawContext
) {}
