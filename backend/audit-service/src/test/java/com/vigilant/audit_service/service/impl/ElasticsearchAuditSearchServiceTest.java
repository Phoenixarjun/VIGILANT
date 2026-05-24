package com.vigilant.audit_service.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.audit_service.controller.dto.AuditResponseDTO;
import com.vigilant.audit_service.controller.dto.InvestigatorStatsDTO;
import com.vigilant.audit_service.controller.dto.PaginatedResult;
import com.vigilant.audit_service.domain.model.AuditDocument;
import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.domain.repository.AuditSearchRepository;
import com.vigilant.audit_service.service.AuditSearchService.AuditSearchCriteria;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHit;
import org.springframework.data.elasticsearch.core.SearchHits;

import java.io.IOException;
import java.time.Instant;
import java.util.*;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ElasticsearchAuditSearchServiceTest {

    @Mock
    private AuditSearchRepository searchRepository;

    @Mock
    private ElasticsearchOperations elasticsearchOperations;

    private ObjectMapper objectMapper;
    private ElasticsearchAuditSearchService searchService;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        searchService = new ElasticsearchAuditSearchService(searchRepository, objectMapper, elasticsearchOperations);
    }

    @Test
    void search_AllFiltersPresent() {
        AuditSearchCriteria criteria = AuditSearchCriteria.builder()
                .transactionId("TX-123")
                .userId("USER-1")
                .decisions(List.of("ALLOW", "BLOCK"))
                .minRiskScore(10)
                .maxRiskScore(90)
                .fromDate(Instant.now().minusSeconds(3600))
                .toDate(Instant.now())
                .build();

        SearchHits<AuditDocument> searchHits = mock(SearchHits.class);
        SearchHit<AuditDocument> searchHit = mock(SearchHit.class);
        
        AuditDocument doc = AuditDocument.builder()
                .id("1")
                .transactionId("TX-123")
                .userId("USER-1")
                .decision("ALLOW")
                .riskScore(20)
                .payload(Map.of("key", "val"))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(searchHit.getContent()).thenReturn(doc);
        when(searchHits.get()).thenReturn(Stream.of(searchHit));
        when(searchHits.getTotalHits()).thenReturn(1L);
        when(elasticsearchOperations.search(any(org.springframework.data.elasticsearch.core.query.Query.class), eq(AuditDocument.class))).thenReturn(searchHits);

        PaginatedResult<AuditResponseDTO> result = searchService.search(criteria, 0, 10);

        assertNotNull(result);
        assertEquals(1, result.content().size());
        assertEquals("TX-123", result.content().get(0).transactionId());
        assertEquals("USER-1", result.content().get(0).userId());
    }

    @Test
    void search_NoFilters_MatchAll() {
        AuditSearchCriteria criteria = AuditSearchCriteria.builder().build();

        SearchHits<AuditDocument> searchHits = mock(SearchHits.class);
        when(searchHits.get()).thenReturn(Stream.empty());
        when(searchHits.getTotalHits()).thenReturn(0L);
        when(elasticsearchOperations.search(any(org.springframework.data.elasticsearch.core.query.Query.class), eq(AuditDocument.class))).thenReturn(searchHits);

        PaginatedResult<AuditResponseDTO> result = searchService.search(criteria, 0, 10);

        assertNotNull(result);
        assertTrue(result.content().isEmpty());
    }

    @Test
    void search_Exception_ReturnsEmptyResult() {
        AuditSearchCriteria criteria = AuditSearchCriteria.builder().build();
        when(elasticsearchOperations.search(any(org.springframework.data.elasticsearch.core.query.Query.class), eq(AuditDocument.class))).thenThrow(new RuntimeException("ES timeout"));

        PaginatedResult<AuditResponseDTO> result = searchService.search(criteria, 0, 10);

        assertNotNull(result);
        assertTrue(result.content().isEmpty());
        assertEquals(0, result.totalElements());
    }

    @Test
    void getReviewQueue_CallsSearch() {
        SearchHits<AuditDocument> searchHits = mock(SearchHits.class);
        when(searchHits.get()).thenReturn(Stream.empty());
        when(searchHits.getTotalHits()).thenReturn(0L);
        when(elasticsearchOperations.search(any(org.springframework.data.elasticsearch.core.query.Query.class), eq(AuditDocument.class))).thenReturn(searchHits);

        PaginatedResult<AuditResponseDTO> result = searchService.getReviewQueue(0, 10);
        assertNotNull(result);
    }

    @Test
    void getAuditByTransactionId_Found() {
        AuditDocument doc = AuditDocument.builder()
                .id("1")
                .transactionId("TX-100")
                .userId("USER-1")
                .decision("ALLOW")
                .riskScore(20)
                .payload(Map.of("foo", "bar"))
                .createdAt(Instant.now())
                .build();

        when(searchRepository.findByTransactionId("TX-100")).thenReturn(Optional.of(doc));

        Optional<AuditResponseDTO> result = searchService.getAuditByTransactionId("TX-100");

        assertTrue(result.isPresent());
        assertEquals("TX-100", result.get().transactionId());
    }

    @Test
    void getAuditByTransactionId_NotFound() {
        when(searchRepository.findByTransactionId("TX-100")).thenReturn(Optional.empty());

        Optional<AuditResponseDTO> result = searchService.getAuditByTransactionId("TX-100");

        assertTrue(result.isEmpty());
    }

    @Test
    void getInvestigatorStats_Success() {
        when(elasticsearchOperations.count(any(org.springframework.data.elasticsearch.core.query.Query.class), eq(AuditDocument.class))).thenReturn(5L).thenReturn(12L);

        InvestigatorStatsDTO stats = searchService.getInvestigatorStats();

        assertNotNull(stats);
        assertEquals(5, stats.pendingReviews());
        assertEquals(12, stats.blocksToday());
    }

    @Test
    void indexAuditRecord_Success() {
        AuditRecord record = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-200")
                .userId("USER-2")
                .decision("ALLOW")
                .riskScore(50)
                .fullPayload("{\"key\":\"value\"}")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .resolutionStatus("SAFE")
                .investigatorId("INV-1")
                .resolvedAt(Instant.now())
                .build();

        searchService.indexAuditRecord(record);

        verify(searchRepository).save(any(AuditDocument.class));
    }

    @Test
    void indexAuditRecord_InvalidPayload_IndexFallback() {
        AuditRecord record = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-200")
                .userId("USER-2")
                .decision("ALLOW")
                .riskScore(50)
                .fullPayload("invalid-payload-json")
                .createdAt(Instant.now())
                .build();

        searchService.indexAuditRecord(record);

        verify(searchRepository).save(any(AuditDocument.class));
    }

    @Test
    void indexAuditRecord_Exception_HandlesError() {
        AuditRecord record = AuditRecord.builder()
                .id(UUID.randomUUID())
                .transactionId("TX-200")
                .userId("USER-2")
                .decision("ALLOW")
                .riskScore(50)
                .fullPayload("{\"key\":\"value\"}")
                .createdAt(Instant.now())
                .build();

        when(searchRepository.save(any(AuditDocument.class))).thenThrow(new RuntimeException("DB offline"));

        searchService.indexAuditRecord(record);

        // Verification of exception swallowing
        verify(searchRepository).save(any(AuditDocument.class));
    }

    @Test
    void mapToResponseDTO_JsonProcessingException_ReturnsEmptyPayloadString() throws Exception {
        // We can force a JSON write exception by mocking ObjectMapper to throw an exception
        ObjectMapper mockMapper = mock(ObjectMapper.class);
        when(mockMapper.writeValueAsString(any())).thenThrow(new JsonProcessingException("Mock serialization error") {});
        
        ElasticsearchAuditSearchService testService = new ElasticsearchAuditSearchService(searchRepository, mockMapper, elasticsearchOperations);

        AuditDocument doc = AuditDocument.builder()
                .id("1")
                .transactionId("TX-100")
                .userId("USER-1")
                .decision("ALLOW")
                .riskScore(20)
                .payload(Map.of())
                .createdAt(Instant.now())
                .build();

        when(searchRepository.findByTransactionId("TX-100")).thenReturn(Optional.of(doc));

        Optional<AuditResponseDTO> result = testService.getAuditByTransactionId("TX-100");

        assertTrue(result.isPresent());
        assertEquals("{}", result.get().fullPayload());
    }
}
