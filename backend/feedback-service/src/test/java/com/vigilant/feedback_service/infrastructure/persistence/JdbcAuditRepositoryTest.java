package com.vigilant.feedback_service.infrastructure.persistence;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
class JdbcAuditRepositoryTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private JdbcAuditRepository jdbcAuditRepository;

    @BeforeEach
    void setUp() {
        jdbcAuditRepository = new JdbcAuditRepository(jdbcTemplate);
        jdbcTemplate.execute("CREATE TABLE IF NOT EXISTS audit_records (transaction_id VARCHAR(100), full_payload CLOB)");
        jdbcTemplate.execute("TRUNCATE TABLE audit_records");
    }

    @Test
    void findFullPayloadByTransactionId_RecordExists() {
        jdbcTemplate.execute("INSERT INTO audit_records VALUES ('TX-123', '{\"amount\":100}')");

        Optional<String> payload = jdbcAuditRepository.findFullPayloadByTransactionId("TX-123");

        assertTrue(payload.isPresent());
        assertEquals("{\"amount\":100}", payload.get());
    }

    @Test
    void findFullPayloadByTransactionId_RecordDoesNotExist() {
        Optional<String> payload = jdbcAuditRepository.findFullPayloadByTransactionId("TX-999");

        assertTrue(payload.isEmpty());
    }
}
