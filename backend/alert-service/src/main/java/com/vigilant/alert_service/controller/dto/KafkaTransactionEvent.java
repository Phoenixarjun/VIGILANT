package com.vigilant.alert_service.controller.dto;

public record KafkaTransactionEvent(
        String transactionId,
        String tenantId,
        Integer riskScore,
        String rawContext
) {}
