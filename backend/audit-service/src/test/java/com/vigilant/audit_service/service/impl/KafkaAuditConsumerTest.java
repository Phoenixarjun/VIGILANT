package com.vigilant.audit_service.service.impl;

import com.vigilant.audit_service.service.AuditService;
import com.vigilant.audit_service.service.parser.OutboxEventParser;
import com.vigilant.audit_service.service.parser.RiskDecisionEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class KafkaAuditConsumerTest {

    @Mock
    private AuditService auditService;

    @Mock
    private OutboxEventParser eventParser;

    private KafkaAuditConsumer kafkaAuditConsumer;

    @BeforeEach
    void setUp() {
        kafkaAuditConsumer = new KafkaAuditConsumer(auditService, eventParser);
    }

    @Test
    void consumeOutboxEvent_ValidEvent_ProcessesEvent() {
        String rawMessage = "{}";
        RiskDecisionEvent event = RiskDecisionEvent.builder()
                .transactionId("TX-1")
                .userId("USER-1")
                .decision("ALLOW")
                .riskScore(20)
                .fullPayload("payload")
                .build();

        when(eventParser.parseRiskEvent(rawMessage)).thenReturn(Optional.of(event));

        kafkaAuditConsumer.consumeOutboxEvent(rawMessage);

        verify(eventParser).parseRiskEvent(rawMessage);
        verify(auditService).processAuditEvent("TX-1", "USER-1", "ALLOW", 20, "payload");
    }

    @Test
    void consumeOutboxEvent_InvalidEvent_DoesNotProcessEvent() {
        String rawMessage = "{}";
        when(eventParser.parseRiskEvent(rawMessage)).thenReturn(Optional.empty());

        kafkaAuditConsumer.consumeOutboxEvent(rawMessage);

        verify(eventParser).parseRiskEvent(rawMessage);
        verify(auditService, never()).processAuditEvent(anyString(), anyString(), anyString(), anyInt(), anyString());
    }
}
