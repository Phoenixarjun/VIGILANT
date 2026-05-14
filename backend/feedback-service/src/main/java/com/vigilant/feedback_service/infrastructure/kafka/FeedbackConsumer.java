package com.vigilant.feedback_service.infrastructure.kafka;

import com.vigilant.feedback_service.application.service.FeedbackService;
import com.vigilant.feedback_service.domain.model.FeedbackEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class FeedbackConsumer {

    private final FeedbackService feedbackService;

    @KafkaListener(topics = "fraud.feedback", groupId = "feedback-service-group")
    public void consume(FeedbackEvent event) {
        log.info("Received feedback event: {}", event);
        try {
            feedbackService.processFeedback(
                event.transactionId(),
                event.status(),
                event.investigatorId()
            );
        } catch (Exception e) {
            log.error("Error processing feedback event for transaction {}: {}", event.transactionId(), e.getMessage());
        }
    }
}

