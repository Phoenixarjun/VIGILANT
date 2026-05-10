package com.vigilant.audit_service.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.audit_service.domain.model.AuditDocument;
import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.domain.repository.AuditSearchRepository;
import com.vigilant.audit_service.service.AuditSearchService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class ElasticsearchAuditSearchService implements AuditSearchService {

    private final AuditSearchRepository searchRepository;
    private final ObjectMapper objectMapper;

    @Override
    public void indexAuditRecord(AuditRecord record) {
        try {
            AuditDocument document = AuditDocument.builder()
                    .id(record.getId().toString())
                    .transactionId(record.getTransactionId())
                    .decision(record.getDecision())
                    .riskScore(record.getRiskScore())
                    .payload(parsePayload(record.getFullPayload()))
                    .createdAt(record.getCreatedAt())
                    .build();

            searchRepository.save(document);
            log.debug("Successfully indexed audit record for transaction: {}", record.getTransactionId());
        } catch (Exception e) {
            // CQRS Constraint: Fail gracefully. The search index is secondary to the SoR (Postgres).
            log.error("Failed to index audit record in Elasticsearch for transaction: {}. Error: {}", 
                    record.getTransactionId(), e.getMessage());
        }
    }

    private Map<String, Object> parsePayload(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            log.warn("Failed to parse full payload for Elasticsearch indexing: {}", e.getMessage());
            return Map.of("raw", json);
        }
    }
}
