package com.vigilant.alert_service.infrastructure.kafka;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.alert_service.controller.dto.AlertRequestDTO;
import com.vigilant.alert_service.infrastructure.kafka.dto.TransactionScoredEvent;
import com.vigilant.alert_service.service.AlertService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class AlertKafkaConsumer {

    private static final Logger logger = LoggerFactory.getLogger(AlertKafkaConsumer.class);
    private final AlertService alertService;
    private final ObjectMapper objectMapper;

    public AlertKafkaConsumer(AlertService alertService, ObjectMapper objectMapper) {
        this.alertService = alertService;
        this.objectMapper = objectMapper;
    }

    @KafkaListener(topics = "transactions.scored")
    public void consumeTransactionScored(String message) {
        try {
            TransactionScoredEvent event = objectMapper.readValue(message, TransactionScoredEvent.class);
            
            if ("REVIEW".equalsIgnoreCase(event.orchestrationResult()) || "CHALLENGE".equalsIgnoreCase(event.orchestrationResult())) {
                AlertRequestDTO requestDTO = new AlertRequestDTO(
                        event.transactionId(),
                        event.tenantId(),
                        event.riskScore(),
                        event.rawContext() != null ? event.rawContext() : message
                );
                alertService.createAlert(requestDTO);
                logger.info("Alert created for transaction: {}", event.transactionId());
            } else {
                logger.debug("Ignoring transaction {} with result {}", event.transactionId(), event.orchestrationResult());
            }
        } catch (JsonProcessingException e) {
            logger.error("Failed to parse Kafka message: {}", e.getMessage());
        }
    }
}
