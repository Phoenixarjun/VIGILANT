package com.vigilant.audit_service.domain.model;

import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class DomainModelTest {

    @Test
    void testAuditRecord_GettersSettersAndBuilder() {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();

        AuditRecord record = AuditRecord.builder()
                .id(id)
                .transactionId("TX-123")
                .userId("USER-1")
                .decision("ALLOW")
                .riskScore(20)
                .fullPayload("{}")
                .createdAt(now)
                .updatedAt(now)
                .resolutionStatus("SAFE")
                .investigatorId("INV-1")
                .resolvedAt(now)
                .build();

        assertEquals(id, record.getId());
        assertEquals("TX-123", record.getTransactionId());
        assertEquals("USER-1", record.getUserId());
        assertEquals("ALLOW", record.getDecision());
        assertEquals(20, record.getRiskScore());
        assertEquals("{}", record.getFullPayload());
        assertEquals(now, record.getCreatedAt());
        assertEquals(now, record.getUpdatedAt());
        assertEquals("SAFE", record.getResolutionStatus());
        assertEquals("INV-1", record.getInvestigatorId());
        assertEquals(now, record.getResolvedAt());

        // Setter verification
        UUID newId = UUID.randomUUID();
        Instant later = Instant.now().plusSeconds(100);
        record.setId(newId);
        record.setTransactionId("TX-456");
        record.setUserId("USER-2");
        record.setDecision("BLOCK");
        record.setRiskScore(99);
        record.setFullPayload("{\"val\":1}");
        record.setCreatedAt(later);
        record.setUpdatedAt(later);
        record.setResolutionStatus("FRAUD");
        record.setInvestigatorId("INV-2");
        record.setResolvedAt(later);

        assertEquals(newId, record.getId());
        assertEquals("TX-456", record.getTransactionId());
        assertEquals("USER-2", record.getUserId());
        assertEquals("BLOCK", record.getDecision());
        assertEquals(99, record.getRiskScore());
        assertEquals("{\"val\":1}", record.getFullPayload());
        assertEquals(later, record.getCreatedAt());
        assertEquals(later, record.getUpdatedAt());
        assertEquals("FRAUD", record.getResolutionStatus());
        assertEquals("INV-2", record.getInvestigatorId());
        assertEquals(later, record.getResolvedAt());

        // No-arg constructor
        AuditRecord emptyRecord = new AuditRecord();
        assertNull(emptyRecord.getId());
    }

    @Test
    void testAuditRecord_PrePersistAndPreUpdate() {
        AuditRecord record = new AuditRecord();
        assertNull(record.getId());
        assertNull(record.getCreatedAt());
        assertNull(record.getUpdatedAt());

        record.onCreate();
        assertNotNull(record.getId());
        assertNotNull(record.getCreatedAt());
        assertNotNull(record.getUpdatedAt());

        Instant originalUpdatedAt = record.getUpdatedAt();
        record.onUpdate();
        assertNotNull(record.getUpdatedAt());
    }

    @Test
    void testAuditDocument_GettersSettersAndBuilder() {
        Instant now = Instant.now();
        Map<String, Object> payload = Map.of("key", "value");

        AuditDocument doc = AuditDocument.builder()
                .id("doc-1")
                .transactionId("TX-123")
                .userId("USER-1")
                .decision("ALLOW")
                .riskScore(20)
                .payload(payload)
                .createdAt(now)
                .updatedAt(now)
                .resolutionStatus("SAFE")
                .investigatorId("INV-1")
                .resolvedAt(now)
                .build();

        assertEquals("doc-1", doc.getId());
        assertEquals("TX-123", doc.getTransactionId());
        assertEquals("USER-1", doc.getUserId());
        assertEquals("ALLOW", doc.getDecision());
        assertEquals(20, doc.getRiskScore());
        assertEquals(payload, doc.getPayload());
        assertEquals(now, doc.getCreatedAt());
        assertEquals(now, doc.getUpdatedAt());
        assertEquals("SAFE", doc.getResolutionStatus());
        assertEquals("INV-1", doc.getInvestigatorId());
        assertEquals(now, doc.getResolvedAt());

        // Setter verification
        doc.setId("doc-2");
        doc.setTransactionId("TX-456");
        doc.setUserId("USER-2");
        doc.setDecision("BLOCK");
        doc.setRiskScore(99);
        doc.setPayload(Map.of());
        doc.setCreatedAt(now.plusSeconds(1));
        doc.setUpdatedAt(now.plusSeconds(2));
        doc.setResolutionStatus("FRAUD");
        doc.setInvestigatorId("INV-2");
        doc.setResolvedAt(now.plusSeconds(3));

        assertEquals("doc-2", doc.getId());
        assertEquals("TX-456", doc.getTransactionId());
        assertEquals("USER-2", doc.getUserId());
        assertEquals("BLOCK", doc.getDecision());
        assertEquals(99, doc.getRiskScore());
        assertEquals(Map.of(), doc.getPayload());
        assertEquals(now.plusSeconds(1), doc.getCreatedAt());
        assertEquals(now.plusSeconds(2), doc.getUpdatedAt());
        assertEquals("FRAUD", doc.getResolutionStatus());
        assertEquals("INV-2", doc.getInvestigatorId());
        assertEquals(now.plusSeconds(3), doc.getResolvedAt());

        // No-arg constructor
        AuditDocument emptyDoc = new AuditDocument();
        assertNull(emptyDoc.getId());
    }

    @Test
    void testFeedbackEvent_RecordFields() {
        Instant now = Instant.now();
        FeedbackEvent event = new FeedbackEvent("TX-123", 25, "fraud", "INV-1", now);

        assertEquals("TX-123", event.transactionId());
        assertEquals(25, event.originalScore());
        assertEquals("fraud", event.newLabel());
        assertEquals("INV-1", event.investigatorId());
        assertEquals(now, event.timestamp());

        // Test Record's equals, hashCode, toString
        FeedbackEvent copy = new FeedbackEvent("TX-123", 25, "fraud", "INV-1", now);
        assertEquals(event, copy);
        assertEquals(event.hashCode(), copy.hashCode());
        assertEquals(event.toString(), copy.toString());
        
        FeedbackEvent different = new FeedbackEvent("TX-456", 25, "fraud", "INV-1", now);
        assertNotEquals(event, different);
    }
}
