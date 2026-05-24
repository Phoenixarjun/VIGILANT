package com.vigilant.alert_service.service.impl;

import com.vigilant.alert_service.controller.dto.AlertRequestDTO;
import com.vigilant.alert_service.controller.dto.AlertResponseDTO;
import com.vigilant.alert_service.domain.model.Alert;
import com.vigilant.alert_service.domain.model.AlertStatus;
import com.vigilant.alert_service.domain.repository.AlertRepository;
import com.vigilant.alert_service.exception.AlertConcurrencyException;
import com.vigilant.alert_service.exception.AlertNotFoundException;
import com.vigilant.alert_service.exception.UnauthorizedAlertAccessException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AlertServiceImplTest {

    @Mock
    private AlertRepository alertRepository;

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @InjectMocks
    private AlertServiceImpl alertService;

    @Test
    void createAlert_Success() {
        AlertRequestDTO request = new AlertRequestDTO("TX-100", "tenant-1", 90, "{}");
        UUID alertId = UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now();

        Alert savedAlert = Alert.builder()
                .id(alertId)
                .transactionId("TX-100")
                .tenantId("tenant-1")
                .riskScore(90)
                .status(AlertStatus.OPEN)
                .rawContext("{}")
                .createdAt(now)
                .updatedAt(now)
                .build();

        when(alertRepository.save(any(Alert.class))).thenReturn(savedAlert);

        AlertResponseDTO response = alertService.createAlert(request);

        assertNotNull(response);
        assertEquals(alertId, response.id());
        assertEquals("TX-100", response.transactionId());
        assertEquals("tenant-1", response.tenantId());
        assertEquals(90, response.riskScore());
        assertEquals(AlertStatus.OPEN, response.status());
        assertNull(response.assignedInvestigatorId());

        verify(alertRepository).save(any(Alert.class));
        verify(messagingTemplate).convertAndSend(eq("/topic/alerts/tenant-1"), eq(response));
    }

    @Test
    void getPendingAlertsByTenant_Success() {
        UUID alertId = UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now();
        Alert openAlert = Alert.builder()
                .id(alertId)
                .transactionId("TX-100")
                .tenantId("tenant-1")
                .riskScore(90)
                .status(AlertStatus.OPEN)
                .createdAt(now)
                .build();

        when(alertRepository.findByTenantIdAndStatus("tenant-1", AlertStatus.OPEN)).thenReturn(List.of(openAlert));

        List<AlertResponseDTO> pending = alertService.getPendingAlertsByTenant("tenant-1");

        assertEquals(1, pending.size());
        assertEquals(alertId, pending.get(0).id());
        assertEquals(AlertStatus.OPEN, pending.get(0).status());
    }

    @Test
    void lockAlert_Success() {
        UUID alertId = UUID.randomUUID();
        Alert openAlert = Alert.builder()
                .id(alertId)
                .transactionId("TX-100")
                .tenantId("tenant-1")
                .riskScore(90)
                .status(AlertStatus.OPEN)
                .build();

        when(alertRepository.findById(alertId)).thenReturn(Optional.of(openAlert));
        when(alertRepository.save(any(Alert.class))).thenAnswer(inv -> inv.getArgument(0));

        AlertResponseDTO result = alertService.lockAlert(alertId, "investigator-1");

        assertNotNull(result);
        assertEquals(AlertStatus.LOCKED, result.status());
        assertEquals("investigator-1", result.assignedInvestigatorId());
    }

    @Test
    void lockAlert_NotFound() {
        UUID alertId = UUID.randomUUID();
        when(alertRepository.findById(alertId)).thenReturn(Optional.empty());

        assertThrows(AlertNotFoundException.class, () -> alertService.lockAlert(alertId, "investigator-1"));
    }

    @Test
    void lockAlert_NotOpen() {
        UUID alertId = UUID.randomUUID();
        Alert lockedAlert = Alert.builder()
                .id(alertId)
                .status(AlertStatus.LOCKED)
                .assignedInvestigatorId("other-investigator")
                .build();

        when(alertRepository.findById(alertId)).thenReturn(Optional.of(lockedAlert));

        assertThrows(AlertConcurrencyException.class, () -> alertService.lockAlert(alertId, "investigator-1"));
    }

    @Test
    void resolveAlert_Success() {
        UUID alertId = UUID.randomUUID();
        Alert lockedAlert = Alert.builder()
                .id(alertId)
                .transactionId("TX-100")
                .tenantId("tenant-1")
                .riskScore(90)
                .status(AlertStatus.LOCKED)
                .assignedInvestigatorId("investigator-1")
                .build();

        when(alertRepository.findById(alertId)).thenReturn(Optional.of(lockedAlert));
        when(alertRepository.save(any(Alert.class))).thenAnswer(inv -> inv.getArgument(0));

        AlertResponseDTO result = alertService.resolveAlert(alertId, "investigator-1", AlertStatus.RESOLVED_SAFE);

        assertNotNull(result);
        assertEquals(AlertStatus.RESOLVED_SAFE, result.status());
        assertEquals("investigator-1", result.assignedInvestigatorId());
    }

    @Test
    void resolveAlert_NotFound() {
        UUID alertId = UUID.randomUUID();
        when(alertRepository.findById(alertId)).thenReturn(Optional.empty());

        assertThrows(AlertNotFoundException.class, () -> alertService.resolveAlert(alertId, "investigator-1", AlertStatus.RESOLVED_SAFE));
    }

    @Test
    void resolveAlert_Unauthorized() {
        UUID alertId = UUID.randomUUID();
        Alert lockedAlert = Alert.builder()
                .id(alertId)
                .status(AlertStatus.LOCKED)
                .assignedInvestigatorId("investigator-1")
                .build();

        when(alertRepository.findById(alertId)).thenReturn(Optional.of(lockedAlert));

        assertThrows(UnauthorizedAlertAccessException.class, () -> alertService.resolveAlert(alertId, "wrong-investigator", AlertStatus.RESOLVED_SAFE));
    }

    @Test
    void resolveAlert_NotLocked() {
        UUID alertId = UUID.randomUUID();
        Alert openAlert = Alert.builder()
                .id(alertId)
                .status(AlertStatus.OPEN)
                .assignedInvestigatorId("investigator-1")
                .build();

        when(alertRepository.findById(alertId)).thenReturn(Optional.of(openAlert));

        assertThrows(AlertConcurrencyException.class, () -> alertService.resolveAlert(alertId, "investigator-1", AlertStatus.RESOLVED_SAFE));
    }
}
