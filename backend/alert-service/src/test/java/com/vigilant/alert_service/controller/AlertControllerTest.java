package com.vigilant.alert_service.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.alert_service.controller.dto.AlertResponseDTO;
import com.vigilant.alert_service.controller.dto.AlertStatusUpdateDTO;
import com.vigilant.alert_service.domain.model.AlertStatus;
import com.vigilant.alert_service.exception.AlertConcurrencyException;
import com.vigilant.alert_service.exception.AlertNotFoundException;
import com.vigilant.alert_service.exception.UnauthorizedAlertAccessException;
import com.vigilant.alert_service.service.AlertService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AlertController.class)
class AlertControllerTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper()
            .registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());

    @MockitoBean
    private AlertService alertService;

    @Test
    void getPendingAlertsByTenant_Success() throws Exception {
        UUID alertId = UUID.randomUUID();
        AlertResponseDTO response = new AlertResponseDTO(
                alertId,
                "TX-1",
                "tenant-1",
                85,
                AlertStatus.OPEN,
                null,
                "{}",
                LocalDateTime.now(),
                LocalDateTime.now()
        );

        when(alertService.getPendingAlertsByTenant("tenant-1")).thenReturn(List.of(response));

        mockMvc.perform(get("/api/v1/alerts/tenant-1/pending"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(alertId.toString()))
                .andExpect(jsonPath("$[0].transactionId").value("TX-1"))
                .andExpect(jsonPath("$[0].riskScore").value(85))
                .andExpect(jsonPath("$[0].status").value("OPEN"));
    }

    @Test
    void lockAlert_Success() throws Exception {
        UUID alertId = UUID.randomUUID();
        AlertResponseDTO response = new AlertResponseDTO(
                alertId,
                "TX-1",
                "tenant-1",
                85,
                AlertStatus.LOCKED,
                "investigator-123",
                "{}",
                LocalDateTime.now(),
                LocalDateTime.now()
        );

        when(alertService.lockAlert(eq(alertId), eq("investigator-123"))).thenReturn(response);

        mockMvc.perform(post("/api/v1/alerts/{alertId}/lock", alertId)
                        .header("X-Investigator-Id", "investigator-123"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(alertId.toString()))
                .andExpect(jsonPath("$.status").value("LOCKED"))
                .andExpect(jsonPath("$.assignedInvestigatorId").value("investigator-123"));
    }

    @Test
    void resolveAlert_Success() throws Exception {
        UUID alertId = UUID.randomUUID();
        AlertStatusUpdateDTO updateDTO = new AlertStatusUpdateDTO("investigator-123", AlertStatus.RESOLVED_SAFE);
        AlertResponseDTO response = new AlertResponseDTO(
                alertId,
                "TX-1",
                "tenant-1",
                85,
                AlertStatus.RESOLVED_SAFE,
                "investigator-123",
                "{}",
                LocalDateTime.now(),
                LocalDateTime.now()
        );

        when(alertService.resolveAlert(eq(alertId), eq("investigator-123"), eq(AlertStatus.RESOLVED_SAFE))).thenReturn(response);

        mockMvc.perform(post("/api/v1/alerts/{alertId}/resolve", alertId)
                        .header("X-Investigator-Id", "investigator-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateDTO)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(alertId.toString()))
                .andExpect(jsonPath("$.status").value("RESOLVED_SAFE"));
    }

    @Test
    void resolveAlert_ValidationFailed_NullResolution() throws Exception {
        UUID alertId = UUID.randomUUID();
        AlertStatusUpdateDTO updateDTO = new AlertStatusUpdateDTO("investigator-123", null);

        mockMvc.perform(post("/api/v1/alerts/{alertId}/resolve", alertId)
                        .header("X-Investigator-Id", "investigator-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateDTO)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void lockAlert_AlertNotFound() throws Exception {
        UUID alertId = UUID.randomUUID();
        when(alertService.lockAlert(eq(alertId), anyString())).thenThrow(new AlertNotFoundException("Alert not found"));

        mockMvc.perform(post("/api/v1/alerts/{alertId}/lock", alertId)
                        .header("X-Investigator-Id", "investigator-123"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Alert not found"));
    }

    @Test
    void lockAlert_ConcurrencyConflict() throws Exception {
        UUID alertId = UUID.randomUUID();
        when(alertService.lockAlert(eq(alertId), anyString())).thenThrow(new AlertConcurrencyException("Alert is locked"));

        mockMvc.perform(post("/api/v1/alerts/{alertId}/lock", alertId)
                        .header("X-Investigator-Id", "investigator-123"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("Alert is locked"));
    }

    @Test
    void resolveAlert_UnauthorizedAccess() throws Exception {
        UUID alertId = UUID.randomUUID();
        AlertStatusUpdateDTO updateDTO = new AlertStatusUpdateDTO("investigator-123", AlertStatus.RESOLVED_SAFE);
        when(alertService.resolveAlert(eq(alertId), anyString(), any(AlertStatus.class)))
                .thenThrow(new UnauthorizedAlertAccessException("Not owner"));

        mockMvc.perform(post("/api/v1/alerts/{alertId}/resolve", alertId)
                        .header("X-Investigator-Id", "investigator-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateDTO)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("Not owner"));
    }
}
