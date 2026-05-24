package com.vigilant.alert_service.infrastructure.kafka;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vigilant.alert_service.controller.dto.AlertRequestDTO;
import com.vigilant.alert_service.infrastructure.kafka.dto.TransactionScoredEvent;
import com.vigilant.alert_service.service.AlertService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AlertKafkaConsumerTest {

    @Mock
    private AlertService alertService;

    @Mock
    private ObjectMapper objectMapper;

    private AlertKafkaConsumer kafkaConsumer;

    @BeforeEach
    void setUp() {
        kafkaConsumer = new AlertKafkaConsumer(alertService, objectMapper);
    }

    @Test
    void consumeTransactionScored_ReviewResult_CreatesAlert() throws Exception {
        String msg = "{\"transactionId\":\"TX-1\",\"orchestrationResult\":\"REVIEW\"}";
        TransactionScoredEvent event = new TransactionScoredEvent("TX-1", "tenant-1", 85, "REVIEW", "{}");

        when(objectMapper.readValue(msg, TransactionScoredEvent.class)).thenReturn(event);

        kafkaConsumer.consumeTransactionScored(msg);

        verify(alertService).createAlert(any(AlertRequestDTO.class));
    }

    @Test
    void consumeTransactionScored_ChallengeResult_CreatesAlert() throws Exception {
        String msg = "{\"transactionId\":\"TX-1\",\"orchestrationResult\":\"CHALLENGE\"}";
        TransactionScoredEvent event = new TransactionScoredEvent("TX-1", "tenant-1", 90, "CHALLENGE", null);

        when(objectMapper.readValue(msg, TransactionScoredEvent.class)).thenReturn(event);

        kafkaConsumer.consumeTransactionScored(msg);

        verify(alertService).createAlert(any(AlertRequestDTO.class));
    }

    @Test
    void consumeTransactionScored_AllowResult_IgnoresAlert() throws Exception {
        String msg = "{\"transactionId\":\"TX-1\",\"orchestrationResult\":\"ALLOW\"}";
        TransactionScoredEvent event = new TransactionScoredEvent("TX-1", "tenant-1", 10, "ALLOW", "{}");

        when(objectMapper.readValue(msg, TransactionScoredEvent.class)).thenReturn(event);

        kafkaConsumer.consumeTransactionScored(msg);

        verify(alertService, never()).createAlert(any(AlertRequestDTO.class));
    }

    @Test
    void consumeTransactionScored_MalformedJson_HandlesException() throws Exception {
        String msg = "invalid-json";
        when(objectMapper.readValue(msg, TransactionScoredEvent.class)).thenThrow(new JsonProcessingException("Mock error") {});

        kafkaConsumer.consumeTransactionScored(msg);

        verify(alertService, never()).createAlert(any(AlertRequestDTO.class));
    }
}
