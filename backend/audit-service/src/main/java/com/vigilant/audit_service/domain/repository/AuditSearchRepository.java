package com.vigilant.audit_service.domain.repository;

import com.vigilant.audit_service.domain.model.AuditDocument;
import org.springframework.data.elasticsearch.repository.ElasticsearchRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface AuditSearchRepository extends ElasticsearchRepository<AuditDocument, String> {
    Optional<AuditDocument> findByTransactionId(String transactionId);
}
