package com.vigilant.audit_service.domain.repository;

import com.vigilant.audit_service.domain.model.AuditRecord;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
class AuditRecordRepositoryTest {

    @Autowired
    private AuditRecordRepository auditRecordRepository;

    @Test
    void testSaveAndFindOperations() {
        AuditRecord record = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-12345")
                .userId("USER-99")
                .decision("REVIEW")
                .riskScore(82)
                .fullPayload("{\"transactionId\":\"TX-12345\"}")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        AuditRecord saved = auditRecordRepository.save(record);
        assertNotNull(saved.getId());

        Optional<AuditRecord> found = auditRecordRepository.findByTransactionId("TX-12345");
        assertTrue(found.isPresent());
        assertEquals("USER-99", found.get().getUserId());
        assertEquals("REVIEW", found.get().getDecision());
        assertEquals(82, found.get().getRiskScore());

        boolean exists = auditRecordRepository.existsByTransactionId("TX-12345");
        assertTrue(exists);

        boolean notExists = auditRecordRepository.existsByTransactionId("TX-NONEXIST");
        assertFalse(notExists);
    }

    @Test
    void testFindAllByDecisionIn() {
        AuditRecord record1 = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-1")
                .decision("BLOCK")
                .riskScore(95)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        AuditRecord record2 = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-2")
                .decision("REVIEW")
                .riskScore(70)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        AuditRecord record3 = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-3")
                .decision("ALLOW")
                .riskScore(12)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        auditRecordRepository.saveAll(List.of(record1, record2, record3));

        List<AuditRecord> results = auditRecordRepository.findAllByDecisionIn(List.of("BLOCK", "REVIEW"));
        assertEquals(2, results.size());
        assertTrue(results.stream().anyMatch(r -> "TX-1".equals(r.getTransactionId())));
        assertTrue(results.stream().anyMatch(r -> "TX-2".equals(r.getTransactionId())));
        assertFalse(results.stream().anyMatch(r -> "TX-3".equals(r.getTransactionId())));
    }

    @Test
    void testUniqueTransactionIdConstraint() {
        AuditRecord record1 = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-DUP")
                .decision("ALLOW")
                .riskScore(10)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        auditRecordRepository.saveAndFlush(record1);

        AuditRecord record2 = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-DUP")
                .decision("BLOCK")
                .riskScore(90)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        assertThrows(DataIntegrityViolationException.class, () -> {
            auditRecordRepository.saveAndFlush(record2);
        });
    }
}
