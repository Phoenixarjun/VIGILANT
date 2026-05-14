package com.vigilant.audit_service.domain.model;

import java.time.Instant;

public record FeedbackEvent(
    String transactionId,
    Integer originalScore,
    String newLabel, // fraud | safe
    String investigatorId,
    Instant timestamp
) {}
