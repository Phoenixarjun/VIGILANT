package com.vigilant.audit_service.domain.repository;

import com.vigilant.audit_service.domain.model.AuditDocument;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.elasticsearch.annotations.Query;
import org.springframework.data.elasticsearch.repository.ElasticsearchRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface AuditSearchRepository extends ElasticsearchRepository<AuditDocument, String> {
    Optional<AuditDocument> findByTransactionId(String transactionId);

    @Query("{\"bool\": {\"must\": [{\"terms\": {\"decision.keyword\": ?0}}]}}")
    Page<AuditDocument> findByDecisionInOrderByCreatedAtDesc(List<String> decisions, Pageable pageable);
}
