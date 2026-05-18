package com.vigilant.audit_service.service.impl;

import com.vigilant.audit_service.domain.model.FeedbackEvent;
import com.vigilant.audit_service.service.KafkaProducerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;

@Service
@RequiredArgsConstructor
@Slf4j
public class KafkaProducerServiceImpl implements KafkaProducerService {

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private static final String TOPIC = "fraud.feedback";

    @Override
    public void publishFeedback(FeedbackEvent event) {
        log.info("Publishing feedback event for transaction: {}", event.transactionId());
        
        CompletableFuture<SendResult<String, Object>> future = kafkaTemplate.send(TOPIC, event.transactionId(), event);
        
        future.whenComplete((result, ex) -> {
            if (ex == null) {
                log.info("Successfully published feedback for transaction: {} [Offset: {}]", 
                        event.transactionId(), result.getRecordMetadata().offset());
            } else {
                log.error("Failed to publish feedback for transaction: {}", event.transactionId(), ex);
            }
        });
    }
}
