package com.vigilant.audit_service.service;

import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.controller.dto.FeedbackRequestDTO;
import java.util.Optional;

public interface AuditService {
    AuditRecord processAuditEvent(String transactionId, String decision, int riskScore, String fullPayload);
    AuditRecord processAuditEvent(String transactionId, String userId, String decision, int riskScore, String fullPayload);
    Optional<AuditRecord> getAuditByTransactionId(String transactionId);
    void syncElasticsearch();
    void submitFeedback(String transactionId, FeedbackRequestDTO feedback);
}