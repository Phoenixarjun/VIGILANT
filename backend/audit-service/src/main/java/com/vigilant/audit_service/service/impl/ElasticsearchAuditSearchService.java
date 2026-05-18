package com.vigilant.audit_service.service.impl;

import co.elastic.clients.elasticsearch._types.FieldValue;
import co.elastic.clients.elasticsearch._types.query_dsl.Query;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.audit_service.controller.dto.AuditResponseDTO;
import com.vigilant.audit_service.controller.dto.InvestigatorStatsDTO;
import com.vigilant.audit_service.controller.dto.PaginatedResult;
import com.vigilant.audit_service.domain.model.AuditDocument;
import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.domain.repository.AuditSearchRepository;
import com.vigilant.audit_service.service.AuditSearchService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.elasticsearch.client.elc.NativeQueryBuilder;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHits;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ElasticsearchAuditSearchService implements AuditSearchService {

    private final AuditSearchRepository searchRepository;
    private final ObjectMapper objectMapper;
    private final ElasticsearchOperations elasticsearchOperations;

    @Override
    public PaginatedResult<AuditResponseDTO> search(AuditSearchCriteria criteria, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "updatedAt"));
        log.debug("Searching audit records with criteria: {}, page={}", criteria, page);
        
        NativeQueryBuilder queryBuilder = new NativeQueryBuilder();
        queryBuilder.withPageable(pageable);
        
        List<Query> mustQueries = new ArrayList<>();
        
        // Transaction ID (Wildcard Search - Case Insensitive)
        if (criteria.getTransactionId() != null && !criteria.getTransactionId().isBlank()) {
            mustQueries.add(Query.of(q -> q.wildcard(w -> w.field("transactionId")
                    .value("*" + criteria.getTransactionId() + "*")
                    .caseInsensitive(true))));
        }
        
        // User ID (Term Match)
        if (criteria.getUserId() != null && !criteria.getUserId().isBlank()) {
            mustQueries.add(Query.of(q -> q.term(t -> t.field("userId").value(criteria.getUserId()))));
        }
        
        // Decisions (Terms Match) - FIX: Use .keyword
        if (criteria.getDecisions() != null && !criteria.getDecisions().isEmpty()) {
            List<FieldValue> decisionValues = criteria.getDecisions().stream()
                    .map(FieldValue::of)
                    .collect(Collectors.toList());
            mustQueries.add(Query.of(q -> q.terms(t -> t.field("decision.keyword").terms(v -> v.value(decisionValues)))));
        }
        
        // Risk Score Range
        if (criteria.getMinRiskScore() != null || criteria.getMaxRiskScore() != null) {
            mustQueries.add(Query.of(q -> q.range(r -> r
                .number(n -> {
                    n.field("riskScore");
                    if (criteria.getMinRiskScore() != null) n.gte(Double.valueOf(criteria.getMinRiskScore()));
                    if (criteria.getMaxRiskScore() != null) n.lte(Double.valueOf(criteria.getMaxRiskScore()));
                    return n;
                }))));
        }
        
        // Date Range
        if (criteria.getFromDate() != null || criteria.getToDate() != null) {
            mustQueries.add(Query.of(q -> q.range(r -> r
                .date(d -> {
                    d.field("createdAt");
                    if (criteria.getFromDate() != null) d.gte(criteria.getFromDate().toString());
                    if (criteria.getToDate() != null) d.lte(criteria.getToDate().toString());
                    return d;
                }))));
        }
        
        if (mustQueries.isEmpty()) {
            queryBuilder.withQuery(Query.of(q -> q.matchAll(m -> m)));
        } else {
            queryBuilder.withQuery(Query.of(q -> q.bool(b -> b.filter(mustQueries))));
        }
        
        try {
            SearchHits<AuditDocument> hits = elasticsearchOperations.search(queryBuilder.build(), AuditDocument.class);
            List<AuditResponseDTO> content = hits.get()
                    .map(hit -> mapToResponseDTO(hit.getContent()))
                    .toList();
            
            return new PaginatedResult<>(
                    content,
                    hits.getTotalHits(),
                    (int) Math.ceil((double) hits.getTotalHits() / size),
                    page,
                    size
            );
        } catch (Exception e) {
            log.error("Failed to search audit records in Elasticsearch: {}", e.getMessage(), e);
            return new PaginatedResult<>(List.of(), 0, 0, page, size);
        }
    }

    @Override
    public PaginatedResult<AuditResponseDTO> getReviewQueue(int page, int size) {
        return search(AuditSearchCriteria.builder()
                .decisions(List.of("REVIEW", "BLOCK"))
                .build(), page, size);
    }

    @Override
    public Optional<AuditResponseDTO> getAuditByTransactionId(String transactionId) {
        return searchRepository.findByTransactionId(transactionId)
                .map(this::mapToResponseDTO);
    }

    @Override
    public InvestigatorStatsDTO getInvestigatorStats() {
        // Query 1: Pending Reviews (decision = REVIEW)
        NativeQueryBuilder pendingBuilder = new NativeQueryBuilder()
                .withQuery(Query.of(q -> q.term(t -> t.field("decision.keyword").value("REVIEW"))));
        long pendingReviews = elasticsearchOperations.count(pendingBuilder.build(), AuditDocument.class);

        // Query 2: Blocks Today (decision = BLOCK AND createdAt >= startOfToday)
        Instant startOfToday = LocalDate.now().atStartOfDay().toInstant(ZoneOffset.UTC);
        
        List<Query> blockFilters = new ArrayList<>();
        blockFilters.add(Query.of(q -> q.term(t -> t.field("decision.keyword").value("BLOCK"))));
        blockFilters.add(Query.of(q -> q.range(r -> r.date(d -> d.field("createdAt").gte(startOfToday.toString())))));
        
        NativeQueryBuilder blocksBuilder = new NativeQueryBuilder()
                .withQuery(Query.of(q -> q.bool(b -> b.filter(blockFilters))));
        long blocksToday = elasticsearchOperations.count(blocksBuilder.build(), AuditDocument.class);

        return new InvestigatorStatsDTO(pendingReviews, blocksToday);
    }

    @Override
    public void indexAuditRecord(AuditRecord record) {
        try {
            AuditDocument document = AuditDocument.builder()
                    .id(record.getId().toString())
                    .transactionId(record.getTransactionId())
                    .userId(record.getUserId())
                    .decision(record.getDecision())
                    .riskScore(record.getRiskScore())
                    .payload(parsePayload(record.getFullPayload()))
                    .createdAt(record.getCreatedAt())
                    .updatedAt(record.getUpdatedAt() != null ? record.getUpdatedAt() : record.getCreatedAt())
                    .resolutionStatus(record.getResolutionStatus())
                    .investigatorId(record.getInvestigatorId())
                    .resolvedAt(record.getResolvedAt())
                    .build();

            searchRepository.save(document);
            log.debug("Successfully indexed audit record for transaction: {}", record.getTransactionId());
        } catch (Exception e) {
            log.error("Failed to index audit record in Elasticsearch for transaction: {}. Error: {}", 
                    record.getTransactionId(), e.getMessage());
        }
    }

    private AuditResponseDTO mapToResponseDTO(AuditDocument doc) {
        String fullPayload;
        try {
            fullPayload = objectMapper.writeValueAsString(doc.getPayload());
        } catch (JsonProcessingException e) {
            log.warn("Failed to serialize payload map back to string for document: {}", doc.getId());
            fullPayload = "{}";
        }
        
        return new AuditResponseDTO(
                doc.getTransactionId(),
                doc.getUserId(),
                doc.getDecision(),
                doc.getRiskScore() != null ? doc.getRiskScore() : 0,
                fullPayload,
                doc.getCreatedAt(),
                doc.getResolutionStatus(),
                doc.getInvestigatorId(),
                doc.getResolvedAt()
        );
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
