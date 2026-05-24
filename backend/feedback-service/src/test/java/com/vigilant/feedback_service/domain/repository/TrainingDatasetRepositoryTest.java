package com.vigilant.feedback_service.domain.repository;

import com.vigilant.feedback_service.domain.model.TrainingDataset;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
class TrainingDatasetRepositoryTest {

    @Autowired
    private TrainingDatasetRepository repository;

    @Test
    void testSaveAndFind() {
        TrainingDataset dataset = TrainingDataset.builder()
                .transactionId("TX-123")
                .humanLabel("FRAUD")
                .features("{\"data\": true}")
                .investigatorId("INV-1")
                .build();

        TrainingDataset saved = repository.save(dataset);
        assertNotNull(saved.getId());
        assertNotNull(saved.getCreatedAt());

        Optional<TrainingDataset> found = repository.findById(saved.getId());
        assertTrue(found.isPresent());
        assertEquals("TX-123", found.get().getTransactionId());
        assertEquals("FRAUD", found.get().getHumanLabel());
    }
}
