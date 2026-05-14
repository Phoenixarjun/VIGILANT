package com.vigilant.feedback_service.application.service;

import com.vigilant.feedback_service.domain.model.TrainingDataset;
import com.vigilant.feedback_service.domain.repository.TrainingDatasetRepository;
import com.vigilant.feedback_service.infrastructure.persistence.AuditRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class FeedbackService {

    private final TrainingDatasetRepository trainingDatasetRepository;
    private final AuditRepository auditRepository;

    @Transactional
    public void processFeedback(String transactionId, String status, String investigatorId) {
        log.info("Processing feedback for transaction: {}, status: {}", transactionId, status);

        auditRepository.findFullPayloadByTransactionId(transactionId)
            .ifPresentOrElse(
                payload -> {
                    TrainingDataset dataset = TrainingDataset.builder()
                        .transactionId(transactionId)
                        .humanLabel(status)
                        .features(payload)
                        .investigatorId(investigatorId)
                        .build();
                    
                    trainingDatasetRepository.save(dataset);
                    log.info("Successfully stored training data for transaction: {}", transactionId);
                },
                () -> log.warn("No audit record found for transaction: {}. Skipping feedback storage.", transactionId)
            );
    }
}
