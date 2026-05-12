package com.vigilant.audit_service.service.impl;

import com.vigilant.audit_service.service.AuditService;
import com.vigilant.audit_service.service.parser.OutboxEventParser;
import com.vigilant.audit_service.service.parser.RiskDecisionEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@RequiredArgsConstructor
@Slf4j
public class KafkaAuditConsumer {

    private final AuditService auditService;
    private final OutboxEventParser eventParser;

    @KafkaListener(
            topics = "vigilant.public.outbox_events",
            groupId = "audit-service-group",
            containerFactory = "kafkaListenerContainerFactory"
    )
    public void consumeOutboxEvent(String message) {
        Optional<RiskDecisionEvent> eventOpt = eventParser.parseRiskEvent(message);

        eventOpt.ifPresent(event -> {
            log.debug("Processing RiskDecision event for transaction: {}", event.getTransactionId());
            auditService.processAuditEvent(
                    event.getTransactionId(),
                    event.getUserId(),
                    event.getDecision(),
                    event.getRiskScore(),
                    event.getFullPayload()
            );
        });
    }
}