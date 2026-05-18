package com.vigilant.audit_service.service.impl;

import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.domain.repository.AuditRecordRepository;
import com.vigilant.audit_service.service.AuditSearchService;
import com.vigilant.audit_service.service.AuditService;
import com.vigilant.audit_service.service.KafkaProducerService;
import com.vigilant.audit_service.controller.dto.FeedbackRequestDTO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.scheduling.annotation.Async;

import java.time.Instant;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuditServiceImpl implements AuditService {

    private final AuditRecordRepository auditRecordRepository;
    private final AuditSearchService searchService;
    private final com.vigilant.audit_service.service.parser.OutboxEventParser eventParser;
    private final KafkaProducerService kafkaProducerService;

    @Override
    @Transactional
    public AuditRecord processAuditEvent(String transactionId, String decision, 
                                      int riskScore, String fullPayload) {
        return processAuditEvent(transactionId, "UNKNOWN", decision, riskScore, fullPayload);
    }

    @Override
    @Transactional
    public AuditRecord processAuditEvent(String transactionId, String userId, String decision, 
                                      int riskScore, String fullPayload) {
        if (auditRecordRepository.existsByTransactionId(transactionId)) {
            AuditRecord existing = auditRecordRepository.findByTransactionId(transactionId)
                    .orElseThrow();

            boolean changed = false;

            // Update userId if it was UNKNOWN
            if (("UNKNOWN".equals(existing.getUserId()) || existing.getUserId() == null) && !"UNKNOWN".equals(userId)) {
                existing.setUserId(userId);
                changed = true;
            }

            // Upsert: if the decision or risk score changed (e.g. REVIEW -> BLOCK), update and resurface the record
            if (!decision.equals(existing.getDecision()) || riskScore != existing.getRiskScore()) {
                log.info("Audit record updated for transaction: {} [{} {} -> {} {}]",
                        transactionId, existing.getDecision(), existing.getRiskScore(), decision, riskScore);
                existing.setDecision(decision);
                existing.setRiskScore(riskScore);
                existing.setFullPayload(fullPayload);
                existing.setUpdatedAt(Instant.now()); // resurface at top of queue
                changed = true;
            }

            if (changed) {
                auditRecordRepository.save(existing);
            }

            // Re-index to Elasticsearch (CQRS Read Model)
            searchService.indexAuditRecord(existing);
            return existing;
        }

        AuditRecord auditRecord = AuditRecord.builder()
                .transactionId(transactionId)
                .userId(userId)
                .decision(decision)
                .riskScore(riskScore)
                .fullPayload(fullPayload)
                .createdAt(Instant.now())
                .build();

        try {
            AuditRecord saved = auditRecordRepository.save(auditRecord);
            log.info("Audit record persisted for transaction: {} with decision: {} and userId: {}", 
                    transactionId, decision, userId);
            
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

    @Override
    @Async
    public void syncElasticsearch() {
        log.info("Starting manual synchronization of Review and Block records to Elasticsearch...");
        java.util.List<AuditRecord> records = auditRecordRepository.findAllByDecisionIn(
                java.util.List.of("REVIEW", "BLOCK")
        );
        
        log.info("Found {} records to sync.", records.size());
        int count = 0;
        for (AuditRecord record : records) {
            try {
                // Recover userId if missing
                if ("UNKNOWN".equals(record.getUserId()) || record.getUserId() == null) {
                    eventParser.parseRiskEvent(record.getFullPayload()).ifPresent(event -> {
                        if (!"UNKNOWN".equals(event.getUserId())) {
                            record.setUserId(event.getUserId());
                            auditRecordRepository.save(record);
                        }
                    });
                }
                
                searchService.indexAuditRecord(record);
                count++;
            } catch (Exception e) {
                log.error("Failed to sync record {}: {}", record.getTransactionId(), e.getMessage());
            }
        }
        log.info("Synchronization complete. Successfully indexed {} records.", count);
    }

    @Override
    @Transactional
    public void submitFeedback(String transactionId, FeedbackRequestDTO feedback) {
        log.info("Processing feedback for transaction: {} [Status: {}]", transactionId, feedback.getStatus());
        
        AuditRecord record = auditRecordRepository.findByTransactionId(transactionId)
                .orElseThrow(() -> new RuntimeException("Transaction not found: " + transactionId));

        // 1. Update Database
        record.setResolutionStatus(feedback.getStatus());
        record.setInvestigatorId(feedback.getInvestigatorId());
        record.setResolvedAt(Instant.now());
        auditRecordRepository.save(record);

        // 2. Dual-write to Elasticsearch
        searchService.indexAuditRecord(record);

        // 3. Publish to Kafka for ML Feedback Loop
        String newLabel = "CONFIRM_FRAUD".equals(feedback.getStatus()) ? "fraud" : "safe";
        com.vigilant.audit_service.domain.model.FeedbackEvent event = new com.vigilant.audit_service.domain.model.FeedbackEvent(
                transactionId,
                record.getRiskScore(),
                newLabel,
                feedback.getInvestigatorId(),
                Instant.now()
        );
        
        kafkaProducerService.publishFeedback(event);
    }
}