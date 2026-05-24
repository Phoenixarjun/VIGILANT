package com.vigilant.feedback_service.domain.model;

import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class DomainModelTest {

    @Test
    void testFeedbackEvent() {
        FeedbackEvent event = new FeedbackEvent("TX-1", "FRAUD", "INV-1", "2026-05-21T00:00:00");

        assertEquals("TX-1", event.transactionId());
        assertEquals("FRAUD", event.status());
        assertEquals("INV-1", event.investigatorId());
        assertEquals("2026-05-21T00:00:00", event.timestamp());
    }

    @Test
    void testTrainingDataset_GettersSettersAndBuilder() {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();

        TrainingDataset dataset = TrainingDataset.builder()
                .id(id)
                .transactionId("TX-1")
                .humanLabel("FRAUD")
                .features("{}")
                .investigatorId("INV-1")
                .createdAt(now)
                .build();

        assertEquals(id, dataset.getId());
        assertEquals("TX-1", dataset.getTransactionId());
        assertEquals("FRAUD", dataset.getHumanLabel());
        assertEquals("{}", dataset.getFeatures());
        assertEquals("INV-1", dataset.getInvestigatorId());
        assertEquals(now, dataset.getCreatedAt());

        // Setter verification
        UUID newId = UUID.randomUUID();
        Instant later = Instant.now().plusSeconds(3600);
        dataset.setId(newId);
        dataset.setTransactionId("TX-2");
        dataset.setHumanLabel("SAFE");
        dataset.setFeatures("{\"score\":0}");
        dataset.setInvestigatorId("INV-2");
        dataset.setCreatedAt(later);

        assertEquals(newId, dataset.getId());
        assertEquals("TX-2", dataset.getTransactionId());
        assertEquals("SAFE", dataset.getHumanLabel());
        assertEquals("{\"score\":0}", dataset.getFeatures());
        assertEquals("INV-2", dataset.getInvestigatorId());
        assertEquals(later, dataset.getCreatedAt());

        // No-arg constructor
        TrainingDataset empty = new TrainingDataset();
        assertNull(empty.getId());
    }

    @Test
    void testTrainingDataset_PrePersist() {
        TrainingDataset dataset = new TrainingDataset();
        assertNull(dataset.getCreatedAt());

        dataset.onCreate();
        assertNotNull(dataset.getCreatedAt());

        // PrePersist with already set createdAt
        Instant custom = Instant.now().minusSeconds(100);
        TrainingDataset customDataset = new TrainingDataset();
        customDataset.setCreatedAt(custom);
        customDataset.onCreate();
        assertEquals(custom, customDataset.getCreatedAt());
    }
}
