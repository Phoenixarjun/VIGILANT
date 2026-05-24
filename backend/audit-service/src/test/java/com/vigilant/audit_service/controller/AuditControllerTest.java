package com.vigilant.audit_service.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.audit_service.controller.dto.AuditResponseDTO;
import com.vigilant.audit_service.controller.dto.FeedbackRequestDTO;
import com.vigilant.audit_service.controller.dto.InvestigatorStatsDTO;
import com.vigilant.audit_service.controller.dto.PaginatedResult;
import com.vigilant.audit_service.service.AuditSearchService;
import com.vigilant.audit_service.service.AuditService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AuditController.class)
class AuditControllerTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper()
            .registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());

    @MockitoBean
    private AuditService auditService;

    @MockitoBean
    private AuditSearchService searchService;

    @Test
    void testGetReviewQueue_Success() throws Exception {
        AuditResponseDTO dto = new AuditResponseDTO(
                "TX-123",
                "USER-1",
                "REVIEW",
                85,
                "{}",
                Instant.now(),
                "PENDING",
                null,
                null
        );

        PaginatedResult<AuditResponseDTO> paginatedResult = new PaginatedResult<>(
                List.of(dto),
                1L,
                1,
                0,
                20
        );

        when(searchService.getReviewQueue(anyInt(), anyInt())).thenReturn(paginatedResult);

        mockMvc.perform(get("/api/v1/audits/queue")
                        .param("page", "0")
                        .param("size", "20")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.content[0].transactionId").value("TX-123"))
                .andExpect(jsonPath("$.content[0].userId").value("USER-1"))
                .andExpect(jsonPath("$.content[0].decision").value("REVIEW"))
                .andExpect(jsonPath("$.content[0].riskScore").value(85));
    }

    @Test
    void testGetStats_Success() throws Exception {
        InvestigatorStatsDTO stats = new InvestigatorStatsDTO(5L, 12L);

        when(searchService.getInvestigatorStats()).thenReturn(stats);

        mockMvc.perform(get("/api/v1/audits/stats")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.pendingReviews").value(5))
                .andExpect(jsonPath("$.blocksToday").value(12));
    }

    @Test
    void testGetAuditById_Found() throws Exception {
        AuditResponseDTO dto = new AuditResponseDTO(
                "TX-456",
                "USER-2",
                "BLOCK",
                98,
                "{}",
                Instant.now(),
                "RESOLVED",
                "INV-1",
                Instant.now()
        );

        when(searchService.getAuditByTransactionId("TX-456")).thenReturn(Optional.of(dto));

        mockMvc.perform(get("/api/v1/audits/TX-456")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.transactionId").value("TX-456"))
                .andExpect(jsonPath("$.decision").value("BLOCK"))
                .andExpect(jsonPath("$.riskScore").value(98));
    }

    @Test
    void testGetAuditById_NotFound() throws Exception {
        when(searchService.getAuditByTransactionId("TX-MISS")).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/v1/audits/TX-MISS"))
                .andExpect(status().isNotFound());
    }

    @Test
    void testSyncElasticsearch_Success() throws Exception {
        doNothing().when(auditService).syncElasticsearch();

        mockMvc.perform(post("/api/v1/audits/sync"))
                .andExpect(status().isOk())
                .andExpect(content().string("Synchronization started in background. Check logs for progress."));

        verify(auditService).syncElasticsearch();
    }

    @Test
    void testSubmitFeedback_Success() throws Exception {
        FeedbackRequestDTO feedback = FeedbackRequestDTO.builder()
                .status("CONFIRM_FRAUD")
                .investigatorId("INV-99")
                .build();

        doNothing().when(auditService).submitFeedback(eq("TX-888"), any(FeedbackRequestDTO.class));

        mockMvc.perform(post("/api/v1/audits/TX-888/feedback")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(feedback)))
                .andExpect(status().isAccepted());

        verify(auditService).submitFeedback(eq("TX-888"), eq(feedback));
    }

    @Test
    void testSubmitFeedback_MalformedJSON_BadRequest() throws Exception {
        mockMvc.perform(post("/api/v1/audits/TX-888/feedback")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json-structure}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void testSubmitFeedback_ServiceException_InternalServerError() {
        FeedbackRequestDTO feedback = FeedbackRequestDTO.builder()
                .status("MARK_SAFE")
                .investigatorId("INV-99")
                .build();

        doThrow(new RuntimeException("Database down")).when(auditService).submitFeedback(eq("TX-888"), any(FeedbackRequestDTO.class));

        org.junit.jupiter.api.Assertions.assertThrows(Exception.class, () -> {
            mockMvc.perform(post("/api/v1/audits/TX-888/feedback")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(feedback)));
        });
    }
}
