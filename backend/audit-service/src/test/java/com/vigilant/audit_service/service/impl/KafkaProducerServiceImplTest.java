package com.vigilant.audit_service.service.impl;

import com.vigilant.audit_service.domain.model.FeedbackEvent;
import org.apache.kafka.clients.producer.RecordMetadata;
import org.apache.kafka.common.TopicPartition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;

import java.util.concurrent.CompletableFuture;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class KafkaProducerServiceImplTest {

    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;

    private KafkaProducerServiceImpl kafkaProducerService;

    @BeforeEach
    void setUp() {
        kafkaProducerService = new KafkaProducerServiceImpl(kafkaTemplate);
    }

    @Test
    void publishFeedback_Success() {
        FeedbackEvent event = new FeedbackEvent("TX-111", 85, "fraud", "INV-1", java.time.Instant.now());
        
        SendResult<String, Object> sendResult = mock(SendResult.class);
        RecordMetadata metadata = mock(RecordMetadata.class);
        when(metadata.offset()).thenReturn(0L);
        when(sendResult.getRecordMetadata()).thenReturn(metadata);
        
        CompletableFuture<SendResult<String, Object>> future = CompletableFuture.completedFuture(sendResult);
        when(kafkaTemplate.send(any(String.class), any(String.class), any(FeedbackEvent.class))).thenReturn(future);

        kafkaProducerService.publishFeedback(event);

        verify(kafkaTemplate).send(eq("fraud.feedback"), eq("TX-111"), eq(event));
    }

    @Test
    void publishFeedback_Failure() {
        FeedbackEvent event = new FeedbackEvent("TX-111", 85, "fraud", "INV-1", java.time.Instant.now());
        
        CompletableFuture<SendResult<String, Object>> future = CompletableFuture.failedFuture(new RuntimeException("Kafka down"));
        when(kafkaTemplate.send(any(String.class), any(String.class), any(FeedbackEvent.class))).thenReturn(future);

        kafkaProducerService.publishFeedback(event);

        verify(kafkaTemplate).send(eq("fraud.feedback"), eq("TX-111"), eq(event));
    }
}
