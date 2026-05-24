package com.vigilant.feedback_service.infrastructure.kafka;

import com.vigilant.feedback_service.application.service.FeedbackService;
import com.vigilant.feedback_service.domain.model.FeedbackEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FeedbackConsumerTest {

    @Mock
    private FeedbackService feedbackService;

    private FeedbackConsumer feedbackConsumer;

    @BeforeEach
    void setUp() {
        feedbackConsumer = new FeedbackConsumer(feedbackService);
    }

    @Test
    void consume_Success() {
        FeedbackEvent event = new FeedbackEvent("TX-123", "FRAUD", "INV-1", "2026-05-21T00:00:00");

        feedbackConsumer.consume(event);

        verify(feedbackService).processFeedback("TX-123", "FRAUD", "INV-1");
    }

    @Test
    void consume_ExceptionHandled() {
        FeedbackEvent event = new FeedbackEvent("TX-123", "FRAUD", "INV-1", "2026-05-21T00:00:00");
        doThrow(new RuntimeException("Service failure")).when(feedbackService)
                .processFeedback(anyString(), anyString(), anyString());

        feedbackConsumer.consume(event);

        verify(feedbackService).processFeedback("TX-123", "FRAUD", "INV-1");
        // Caught inside consumer
    }
}
