package com.vigilant.audit_service.domain.repository;

import com.vigilant.audit_service.domain.model.AuditRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;
import java.util.List;

@Repository
public interface AuditRecordRepository extends JpaRepository<AuditRecord, UUID> {
    Optional<AuditRecord> findByTransactionId(String transactionId);
    boolean existsByTransactionId(String transactionId);
    List<AuditRecord> findAllByDecisionIn(java.util.List<String> decisions);
}