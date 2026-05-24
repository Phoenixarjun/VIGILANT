package com.vigilant.audit_service.service;

import com.vigilant.audit_service.controller.dto.FeedbackRequestDTO;
import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.domain.model.FeedbackEvent;
import com.vigilant.audit_service.domain.repository.AuditRecordRepository;
import com.vigilant.audit_service.service.impl.AuditServiceImpl;
import com.vigilant.audit_service.service.parser.OutboxEventParser;
import com.vigilant.audit_service.service.parser.RiskDecisionEvent;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuditServiceTest {

    @Mock
    private AuditRecordRepository auditRecordRepository;

    @Mock
    private AuditSearchService searchService;

    @Mock
    private OutboxEventParser eventParser;

    @Mock
    private KafkaProducerService kafkaProducerService;

    @InjectMocks
    private AuditServiceImpl auditService;

    @Test
    void testProcessAuditEvent_WhenRecordExists_UpdateFields() {
        String txId = "TX-99";
        AuditRecord existing = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId(txId)
                .userId("UNKNOWN")
                .decision("REVIEW")
                .riskScore(75)
                .fullPayload("{}")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(auditRecordRepository.existsByTransactionId(txId)).thenReturn(true);
        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.of(existing));

        // Update to a new userId and decision
        AuditRecord result = auditService.processAuditEvent(txId, "USER-7", "BLOCK", 90, "{\"new\": true}");

        assertNotNull(result);
        assertEquals("USER-7", result.getUserId());
        assertEquals("BLOCK", result.getDecision());
        assertEquals(90, result.getRiskScore());
        assertEquals("{\"new\": true}", result.getFullPayload());

        verify(auditRecordRepository).save(existing);
        verify(searchService).indexAuditRecord(existing);
    }

    @Test
    void testProcessAuditEvent_WhenRecordExists_NoChanges() {
        String txId = "TX-99";
        AuditRecord existing = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId(txId)
                .userId("USER-7")
                .decision("BLOCK")
                .riskScore(90)
                .fullPayload("{}")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(auditRecordRepository.existsByTransactionId(txId)).thenReturn(true);
        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.of(existing));

        AuditRecord result = auditService.processAuditEvent(txId, "USER-7", "BLOCK", 90, "{}");

        assertNotNull(result);
        verify(auditRecordRepository, never()).save(any());
        verify(searchService).indexAuditRecord(existing);
    }

    @Test
    void testProcessAuditEvent_NewRecord_Success() {
        String txId = "TX-100";
        when(auditRecordRepository.existsByTransactionId(txId)).thenReturn(false);
        when(auditRecordRepository.save(any(AuditRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        AuditRecord result = auditService.processAuditEvent(txId, "USER-10", "ALLOW", 15, "{}");

        assertNotNull(result);
        assertEquals("TX-100", result.getTransactionId());
        assertEquals("USER-10", result.getUserId());
        assertEquals("ALLOW", result.getDecision());
        assertEquals(15, result.getRiskScore());

        verify(searchService).indexAuditRecord(any(AuditRecord.class));
    }

    @Test
    void testProcessAuditEvent_NewRecord_DuplicateDataIntegrityViolation() {
        String txId = "TX-100";
        AuditRecord existing = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId(txId)
                .userId("USER-10")
                .decision("ALLOW")
                .riskScore(15)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(auditRecordRepository.existsByTransactionId(txId)).thenReturn(false);
        when(auditRecordRepository.save(any(AuditRecord.class))).thenThrow(DataIntegrityViolationException.class);
        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.of(existing));

        AuditRecord result = auditService.processAuditEvent(txId, "USER-10", "ALLOW", 15, "{}");

        assertNotNull(result);
        assertEquals(txId, result.getTransactionId());
        verify(searchService, never()).indexAuditRecord(any());
    }

    @Test
    void testGetAuditByTransactionId() {
        String txId = "TX-5";
        AuditRecord record = AuditRecord.builder().transactionId(txId).build();
        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.of(record));

        Optional<AuditRecord> result = auditService.getAuditByTransactionId(txId);
        assertTrue(result.isPresent());
        assertEquals(txId, result.get().getTransactionId());
    }

    @Test
    void testSyncElasticsearch_WithRecovery() {
        AuditRecord record1 = AuditRecord.builder()
                .transactionId("TX-1")
                .userId("UNKNOWN")
                .decision("REVIEW")
                .fullPayload("payload-1")
                .build();

        AuditRecord record2 = AuditRecord.builder()
                .transactionId("TX-2")
                .userId("USER-EXIST")
                .decision("BLOCK")
                .fullPayload("payload-2")
                .build();

        when(auditRecordRepository.findAllByDecisionIn(anyList())).thenReturn(List.of(record1, record2));
        
        // Mock parser recovery
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .userId("USER-RECOVERED")
                .build();
        when(eventParser.parseRiskEvent("payload-1")).thenReturn(Optional.of(event));

        auditService.syncElasticsearch();

        assertEquals("USER-RECOVERED", record1.getUserId());
        verify(auditRecordRepository).save(record1);
        verify(searchService).indexAuditRecord(record1);
        verify(searchService).indexAuditRecord(record2);
    }

    @Test
    void testSyncElasticsearch_SyncFailureSafety() {
        AuditRecord record = AuditRecord.builder()
                .transactionId("TX-1")
                .userId("USER-1")
                .decision("REVIEW")
                .build();

        when(auditRecordRepository.findAllByDecisionIn(anyList())).thenReturn(List.of(record));
        doThrow(new RuntimeException("Elasticsearch connection timeout")).when(searchService).indexAuditRecord(record);

        // Should complete safely without propagating the exception
        assertDoesNotThrow(() -> auditService.syncElasticsearch());
    }

    @Test
    void testSubmitFeedback_Success() {
        String txId = "TX-88";
        AuditRecord record = AuditRecord.builder()
                .transactionId(txId)
                .riskScore(85)
                .build();

        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.of(record));

        FeedbackRequestDTO feedback = FeedbackRequestDTO.builder()
                .status("CONFIRM_FRAUD")
                .investigatorId("INV-5")
                .build();

        auditService.submitFeedback(txId, feedback);

        assertEquals("CONFIRM_FRAUD", record.getResolutionStatus());
        assertEquals("INV-5", record.getInvestigatorId());
        assertNotNull(record.getResolvedAt());

        verify(auditRecordRepository).save(record);
        verify(searchService).indexAuditRecord(record);
        verify(kafkaProducerService).publishFeedback(any(FeedbackEvent.class));
    }

    @Test
    void testSubmitFeedback_TransactionNotFound() {
        String txId = "TX-MISS";
        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.empty());

        FeedbackRequestDTO feedback = FeedbackRequestDTO.builder()
                .status("MARK_SAFE")
                .investigatorId("INV-5")
                .build();

        assertThrows(RuntimeException.class, () -> {
            auditService.submitFeedback(txId, feedback);
        });
    }

    @Test
    void testSubmitFeedback_KafkaPublishFailure() {
        String txId = "TX-88";
        AuditRecord record = AuditRecord.builder()
                .transactionId(txId)
                .riskScore(85)
                .build();

        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.of(record));
        doThrow(new RuntimeException("Kafka producer connection refused")).when(kafkaProducerService).publishFeedback(any());

        FeedbackRequestDTO feedback = FeedbackRequestDTO.builder()
                .status("MARK_SAFE")
                .investigatorId("INV-5")
                .build();

        // Database and search update should still execute before the publisher failure propagates or is caught
        assertThrows(RuntimeException.class, () -> {
            auditService.submitFeedback(txId, feedback);
        });

        assertEquals("MARK_SAFE", record.getResolutionStatus());
        assertEquals("INV-5", record.getInvestigatorId());
        verify(auditRecordRepository).save(record);
        verify(searchService).indexAuditRecord(record);
    }

    @Test
    void testProcessAuditEvent_FourArgumentOverload() {
        String txId = "TX-100";
        when(auditRecordRepository.existsByTransactionId(txId)).thenReturn(false);
        when(auditRecordRepository.save(any(AuditRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        AuditRecord result = auditService.processAuditEvent(txId, "ALLOW", 15, "{}");

        assertNotNull(result);
        assertEquals("TX-100", result.getTransactionId());
        assertEquals("UNKNOWN", result.getUserId());
        assertEquals("ALLOW", result.getDecision());
        assertEquals(15, result.getRiskScore());
    }

    @Test
    void testProcessAuditEvent_WhenRecordExists_UserIdIsNull() {
        String txId = "TX-99";
        AuditRecord existing = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId(txId)
                .userId(null)
                .decision("REVIEW")
                .riskScore(75)
                .fullPayload("{}")
                .createdAt(Instant.now())
                .build();

        when(auditRecordRepository.existsByTransactionId(txId)).thenReturn(true);
        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.of(existing));

        AuditRecord result = auditService.processAuditEvent(txId, "USER-7", "REVIEW", 75, "{}");

        assertNotNull(result);
        assertEquals("USER-7", result.getUserId());
        verify(auditRecordRepository).save(existing);
    }

    @Test
    void testSyncElasticsearch_UserIdIsNull_Recovered() {
        AuditRecord record = AuditRecord.builder()
                .transactionId("TX-1")
                .userId(null)
                .decision("REVIEW")
                .fullPayload("payload-1")
                .build();

        when(auditRecordRepository.findAllByDecisionIn(anyList())).thenReturn(List.of(record));
        
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .userId("USER-RECOVERED")
                .build();
        when(eventParser.parseRiskEvent("payload-1")).thenReturn(Optional.of(event));

        auditService.syncElasticsearch();

        assertEquals("USER-RECOVERED", record.getUserId());
        verify(auditRecordRepository).save(record);
        verify(searchService).indexAuditRecord(record);
    }

    @Test
    void testSyncElasticsearch_UserIdIsUnknown_ParserReturnsUnknownUser() {
        AuditRecord record = AuditRecord.builder()
                .transactionId("TX-1")
                .userId("UNKNOWN")
                .decision("REVIEW")
                .fullPayload("payload-1")
                .build();

        when(auditRecordRepository.findAllByDecisionIn(anyList())).thenReturn(List.of(record));
        
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .userId("UNKNOWN")
                .build();
        when(eventParser.parseRiskEvent("payload-1")).thenReturn(Optional.of(event));

        auditService.syncElasticsearch();

        assertEquals("UNKNOWN", record.getUserId());
        verify(auditRecordRepository, never()).save(record);
        verify(searchService).indexAuditRecord(record);
    }

    @Test
    void testProcessAuditEvent_NewRecord_DuplicateViolation_NotFoundInDb() {
        String txId = "TX-100";
        when(auditRecordRepository.existsByTransactionId(txId)).thenReturn(false);
        when(auditRecordRepository.save(any(AuditRecord.class))).thenThrow(DataIntegrityViolationException.class);
        when(auditRecordRepository.findByTransactionId(txId)).thenReturn(Optional.empty());

        assertThrows(java.util.NoSuchElementException.class, () -> {
            auditService.processAuditEvent(txId, "USER-10", "ALLOW", 15, "{}");
        });
    }
}
