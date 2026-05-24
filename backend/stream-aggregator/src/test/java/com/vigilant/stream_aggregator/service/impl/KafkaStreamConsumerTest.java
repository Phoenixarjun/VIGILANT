package com.vigilant.stream_aggregator.service.impl;

import com.vigilant.stream_aggregator.domain.model.RiskDecisionEvent;
import com.vigilant.stream_aggregator.service.FeatureAggregatorService;
import com.vigilant.stream_aggregator.service.parser.OutboxEventParser;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class KafkaStreamConsumerTest {

    @Mock
    private OutboxEventParser eventParser;

    @Mock
    private FeatureAggregatorService aggregatorService;

    @InjectMocks
    private KafkaStreamConsumer kafkaStreamConsumer;

    @Test
    void consumeBatch_NullOrEmpty_DoesNothing() {
        kafkaStreamConsumer.consumeBatch(null);
        kafkaStreamConsumer.consumeBatch(new ArrayList<>());
        verifyNoInteractions(eventParser, aggregatorService);
    }

    @Test
    void consumeBatch_ValidAndInvalidMessages_ProcessesParsedEventsOnly() {
        String msg1 = "valid-msg-1";
        String msg2 = "invalid-msg";
        String msg3 = "valid-msg-3";

        RiskDecisionEvent event1 = RiskDecisionEvent.builder().userId("USER-1").build();
        RiskDecisionEvent event3 = RiskDecisionEvent.builder().userId("USER-3").build();

        when(eventParser.parseRiskEvent(msg1)).thenReturn(Optional.of(event1));
        when(eventParser.parseRiskEvent(msg2)).thenReturn(Optional.empty());
        when(eventParser.parseRiskEvent(msg3)).thenReturn(Optional.of(event3));

        kafkaStreamConsumer.consumeBatch(List.of(msg1, msg2, msg3));

        verify(aggregatorService).processBatch(List.of(event1, event3));
    }

    @Test
    void consumeBatch_LongInvalidMessage_LogsSuccessfully() {
        String longMessage = "a".repeat(250);
        when(eventParser.parseRiskEvent(longMessage)).thenReturn(Optional.empty());

        kafkaStreamConsumer.consumeBatch(List.of(longMessage));

        verify(aggregatorService, never()).processBatch(any());
    }
}
