package com.vigilant.feedback_service.domain.model;

public record FeedbackEvent(
    String transactionId,
    String status,
    String investigatorId,
    String timestamp
) {}
