package com.vigilant.feedback_service.infrastructure.persistence;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
@RequiredArgsConstructor
public class JdbcAuditRepository implements AuditRepository {

    private final JdbcTemplate jdbcTemplate;

    @Override
    public Optional<String> findFullPayloadByTransactionId(String transactionId) {
        String sql = "SELECT full_payload FROM audit_records WHERE transaction_id = ?";
        try {
            String payload = jdbcTemplate.queryForObject(sql, String.class, transactionId);
            return Optional.ofNullable(payload);
        } catch (EmptyResultDataAccessException e) {
            return Optional.empty();
        }
    }
}
