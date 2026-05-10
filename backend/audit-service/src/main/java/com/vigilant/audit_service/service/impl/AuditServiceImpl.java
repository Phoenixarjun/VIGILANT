package com.vigilant.audit_service.service.impl;

import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.domain.repository.AuditRecordRepository;
import com.vigilant.audit_service.service.AuditSearchService;
import com.vigilant.audit_service.service.AuditService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuditServiceImpl implements AuditService {

    private final AuditRecordRepository auditRecordRepository;
    private final AuditSearchService searchService;

    @Override
    @Transactional
    public AuditRecord processAuditEvent(String transactionId, String decision, 
                                      int riskScore, String fullPayload) {
        if (auditRecordRepository.existsByTransactionId(transactionId)) {
            log.info("Audit record already exists for transaction: {}", transactionId);
            return auditRecordRepository.findByTransactionId(transactionId)
                    .orElseThrow();
        }

        AuditRecord auditRecord = AuditRecord.builder()
                .transactionId(transactionId)
                .decision(decision)
                .riskScore(riskScore)
                .fullPayload(fullPayload)
                .createdAt(Instant.now())
                .build();

        try {
            AuditRecord saved = auditRecordRepository.save(auditRecord);
            log.info("Audit record persisted for transaction: {} with decision: {}", 
                    transactionId, decision);
            
            // Dual-write to Elasticsearch (CQRS Read Model)
            searchService.indexAuditRecord(saved);
            
            return saved;
        } catch (DataIntegrityViolationException e) {
            log.warn("Duplicate audit event received for transaction: {}", transactionId);
            return auditRecordRepository.findByTransactionId(transactionId)
                    .orElseThrow();
        }
    }

    @Override
    public Optional<AuditRecord> getAuditByTransactionId(String transactionId) {
        return auditRecordRepository.findByTransactionId(transactionId);
    }
}