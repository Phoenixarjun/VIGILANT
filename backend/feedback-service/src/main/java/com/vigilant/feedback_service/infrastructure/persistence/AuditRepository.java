package com.vigilant.feedback_service.infrastructure.persistence;

import java.util.Optional;

public interface AuditRepository {
    Optional<String> findFullPayloadByTransactionId(String transactionId);
}
