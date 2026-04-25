package com.vigilant.stream_aggregator.service.impl;

import com.vigilant.stream_aggregator.domain.model.RiskDecisionEvent;
import com.vigilant.stream_aggregator.service.FeatureAggregatorService;
import com.vigilant.stream_aggregator.service.parser.OutboxEventParser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
@RequiredArgsConstructor
@Slf4j
public class KafkaStreamConsumer {

    private final OutboxEventParser eventParser;
    private final FeatureAggregatorService aggregatorService;

    @KafkaListener(
            topics = "vigilant.public.outbox_events",
            groupId = "stream-aggregator-group",
            containerFactory = "batchKafkaListenerContainerFactory"
    )
    public void consumeBatch(List<String> messages) {
        if (messages == null || messages.isEmpty()) {
            return;
        }

        log.info("Received batch of {} messages", messages.size());

        List<RiskDecisionEvent> events = messages.stream()
                .map(message -> {
                    Optional<RiskDecisionEvent> parsed = eventParser.parseRiskEvent(message);
                    if (parsed.isEmpty()) {
                        log.info("Event could not be parsed, first 200 chars: {}", 
                            message.length() > 200 ? message.substring(0, 200) : message);
                    }
                    return parsed;
                })
                .flatMap(Optional::stream)
                .toList();

        log.info("Parsed {} events from batch", events.size());

        if (!events.isEmpty()) {
            aggregatorService.processBatch(events);
        }
    }
}