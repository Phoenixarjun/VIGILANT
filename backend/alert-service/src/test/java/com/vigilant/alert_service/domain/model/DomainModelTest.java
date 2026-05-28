package com.vigilant.alert_service.domain.model;

import com.vigilant.alert_service.controller.dto.AlertRequestDTO;
import com.vigilant.alert_service.controller.dto.AlertResponseDTO;
import com.vigilant.alert_service.controller.dto.AlertStatusUpdateDTO;
import com.vigilant.alert_service.infrastructure.kafka.dto.TransactionScoredEvent;
import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DomainModelTest {

    @Test
    void testAlert_GettersSettersAndBuilder() {
        UUID id = UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now();

        Alert alert = Alert.builder()
                .id(id)
                .version(1L)
                .transactionId("TX-100")
                .tenantId("tenant-1")
                .riskScore(85)
                .status(AlertStatus.OPEN)
                .assignedInvestigatorId("INV-123")
                .rawContext("{}")
                .createdAt(now)
                .updatedAt(now)
                .build();

        assertEquals(id, alert.getId());
        assertEquals(1L, alert.getVersion());
        assertEquals("TX-100", alert.getTransactionId());
        assertEquals("tenant-1", alert.getTenantId());
        assertEquals(85, alert.getRiskScore());
        assertEquals(AlertStatus.OPEN, alert.getStatus());
        assertEquals("INV-123", alert.getAssignedInvestigatorId());
        assertEquals("{}", alert.getRawContext());
        assertEquals(now, alert.getCreatedAt());
        assertEquals(now, alert.getUpdatedAt());

        // Setter verification
        UUID newId = UUID.randomUUID();
        LocalDateTime later = LocalDateTime.now().plusHours(1);
        alert.setId(newId);
        alert.setVersion(2L);
        alert.setTransactionId("TX-200");
        alert.setTenantId("tenant-2");
        alert.setRiskScore(95);
        alert.setStatus(AlertStatus.LOCKED);
        alert.setAssignedInvestigatorId("INV-456");
        alert.setRawContext("{\"modified\":true}");
        alert.setCreatedAt(later);
        alert.setUpdatedAt(later);

        assertEquals(newId, alert.getId());
        assertEquals(2L, alert.getVersion());
        assertEquals("TX-200", alert.getTransactionId());
        assertEquals("tenant-2", alert.getTenantId());
        assertEquals(95, alert.getRiskScore());
        assertEquals(AlertStatus.LOCKED, alert.getStatus());
        assertEquals("INV-456", alert.getAssignedInvestigatorId());
        assertEquals("{\"modified\":true}", alert.getRawContext());
        assertEquals(later, alert.getCreatedAt());
        assertEquals(later, alert.getUpdatedAt());

        // No-arg constructor
        Alert emptyAlert = new Alert();
        assertNull(emptyAlert.getId());
    }

    @Test
    void testAlert_PrePersistAndPreUpdate() {
        Alert alert = new Alert();
        assertNull(alert.getCreatedAt());
        assertNull(alert.getUpdatedAt());

        alert.onCreate();
        assertNotNull(alert.getCreatedAt());
        assertNotNull(alert.getUpdatedAt());

        LocalDateTime prevUpdated = alert.getUpdatedAt();
        alert.onUpdate();
        assertNotNull(alert.getUpdatedAt());
    }

    @Test
    void testAlertStatus_EnumValues() {
        AlertStatus[] statuses = AlertStatus.values();
        assertEquals(4, statuses.length);
        assertEquals(AlertStatus.OPEN, AlertStatus.valueOf("OPEN"));
        assertEquals(AlertStatus.LOCKED, AlertStatus.valueOf("LOCKED"));
        assertEquals(AlertStatus.RESOLVED_SAFE, AlertStatus.valueOf("RESOLVED_SAFE"));
        assertEquals(AlertStatus.RESOLVED_FRAUD, AlertStatus.valueOf("RESOLVED_FRAUD"));
    }

    @Test
    void testDTOs_AndEvents() {
        // AlertRequestDTO
        AlertRequestDTO request = new AlertRequestDTO("TX-1", "tenant-1", 75, "{}");
        assertEquals("TX-1", request.transactionId());
        assertEquals("tenant-1", request.tenantId());
        assertEquals(75, request.riskScore());
        assertEquals("{}", request.rawContext());

        // AlertResponseDTO
        UUID id = UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now();
        AlertResponseDTO response = new AlertResponseDTO(id, "TX-1", "tenant-1", 75, AlertStatus.OPEN, "INV-1", "{}", now, now);
        assertEquals(id, response.id());
        assertEquals("TX-1", response.transactionId());
        assertEquals("tenant-1", response.tenantId());
        assertEquals(75, response.riskScore());
        assertEquals(AlertStatus.OPEN, response.status());
        assertEquals("INV-1", response.assignedInvestigatorId());
        assertEquals("{}", response.rawContext());
        assertEquals(now, response.createdAt());
        assertEquals(now, response.updatedAt());

        // AlertStatusUpdateDTO
        AlertStatusUpdateDTO update = new AlertStatusUpdateDTO("INV-1", AlertStatus.RESOLVED_SAFE);
        assertEquals("INV-1", update.investigatorId());
        assertEquals(AlertStatus.RESOLVED_SAFE, update.resolution());

        // TransactionScoredEvent
        TransactionScoredEvent event = new TransactionScoredEvent("TX-1", "tenant-1", 90, "REVIEW", "{}");
        assertEquals("TX-1", event.transactionId());
        assertEquals("tenant-1", event.tenantId());
        assertEquals(90, event.riskScore());
        assertEquals("REVIEW", event.orchestrationResult());
        assertEquals("{}", event.rawContext());

        // KafkaTransactionEvent
        com.vigilant.alert_service.controller.dto.KafkaTransactionEvent ktEvent =
                new com.vigilant.alert_service.controller.dto.KafkaTransactionEvent("TX-1", "tenant-1", 90, "{}");
        assertEquals("TX-1", ktEvent.transactionId());
        assertEquals("tenant-1", ktEvent.tenantId());
        assertEquals(90, ktEvent.riskScore());
        assertEquals("{}", ktEvent.rawContext());
    }

    @Test
    void testConfigs() {
        // KafkaConfig
        com.vigilant.alert_service.infrastructure.config.KafkaConfig kafkaConfig =
                new com.vigilant.alert_service.infrastructure.config.KafkaConfig();
        assertNotNull(kafkaConfig);

        // WebSocketConfig
        com.vigilant.alert_service.infrastructure.config.WebSocketConfig wsConfig =
                new com.vigilant.alert_service.infrastructure.config.WebSocketConfig();
        org.springframework.messaging.simp.config.MessageBrokerRegistry brokerRegistry =
                mock(org.springframework.messaging.simp.config.MessageBrokerRegistry.class);
        wsConfig.configureMessageBroker(brokerRegistry);
        verify(brokerRegistry).enableSimpleBroker("/topic");
        verify(brokerRegistry).setApplicationDestinationPrefixes("/app");

        org.springframework.web.socket.config.annotation.StompEndpointRegistry stompRegistry =
                mock(org.springframework.web.socket.config.annotation.StompEndpointRegistry.class);
        org.springframework.web.socket.config.annotation.StompWebSocketEndpointRegistration registration =
                mock(org.springframework.web.socket.config.annotation.StompWebSocketEndpointRegistration.class);
        when(stompRegistry.addEndpoint("/ws-alerts")).thenReturn(registration);
        when(registration.setAllowedOriginPatterns("*")).thenReturn(registration);

        wsConfig.registerStompEndpoints(stompRegistry);
        verify(stompRegistry).addEndpoint("/ws-alerts");
        verify(registration).setAllowedOriginPatterns("*");
        verify(registration).withSockJS();
    }
}
