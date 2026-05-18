package com.vigilant.alert_service.infrastructure.kafka.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record TransactionScoredEvent(
        String transactionId,
        String tenantId,
        Integer riskScore,
        String orchestrationResult,
        String rawContext
) {}
