package com.vigilant.feedback_service.application.service;

import com.vigilant.feedback_service.domain.model.TrainingDataset;
import com.vigilant.feedback_service.domain.repository.TrainingDatasetRepository;
import com.vigilant.feedback_service.infrastructure.persistence.AuditRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FeedbackServiceTest {

    @Mock
    private TrainingDatasetRepository trainingDatasetRepository;

    @Mock
    private AuditRepository auditRepository;

    @InjectMocks
    private FeedbackService feedbackService;

    @Test
    void processFeedback_PayloadPresent_SavesDataset() {
        String txId = "TX-123";
        String status = "FRAUD";
        String investigatorId = "INV-999";
        String payload = "{\"amount\": 100}";

        when(auditRepository.findFullPayloadByTransactionId(txId)).thenReturn(Optional.of(payload));
        when(trainingDatasetRepository.save(any(TrainingDataset.class))).thenAnswer(invocation -> invocation.getArgument(0));

        feedbackService.processFeedback(txId, status, investigatorId);

        ArgumentCaptor<TrainingDataset> captor = ArgumentCaptor.forClass(TrainingDataset.class);
        verify(trainingDatasetRepository).save(captor.capture());

        TrainingDataset saved = captor.getValue();
        assertNotNull(saved);
        assertEquals(txId, saved.getTransactionId());
        assertEquals(status, saved.getHumanLabel());
        assertEquals(payload, saved.getFeatures());
        assertEquals(investigatorId, saved.getInvestigatorId());
    }

    @Test
    void processFeedback_PayloadAbsent_DoesNotSave() {
        String txId = "TX-123";
        String status = "FRAUD";
        String investigatorId = "INV-999";

        when(auditRepository.findFullPayloadByTransactionId(txId)).thenReturn(Optional.empty());

        feedbackService.processFeedback(txId, status, investigatorId);

        verify(trainingDatasetRepository, never()).save(any(TrainingDataset.class));
    }
}
